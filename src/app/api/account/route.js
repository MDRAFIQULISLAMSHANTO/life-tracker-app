/**
 * Account deletion.
 *
 * Done server-side with the Admin SDK rather than the client's deleteUser(),
 * which refuses with `auth/requires-recent-login` unless the user signed in
 * minutes ago — a confusing wall to hit at the end of a deliberate, typed
 * confirmation. The Admin SDK has no such requirement.
 *
 * Order matters: Firestore documents go first, the auth user last. If the run
 * fails midway the account still exists and the user can retry; deleting the
 * auth user first would strand any remaining documents with no owner.
 */
import { FieldValue } from 'firebase-admin/firestore'
import { adminDb, isAdminConfigured, verifiedEmail, verifyBearer } from '../../../lib/firebaseAdmin'
import { recordActivity } from '../../../modules/history/record'
import { planQuestions } from '../../../modules/questions/server'
import { planHandover } from '../../../modules/tasks/server'
import { getAuth } from 'firebase-admin/auth'
import { getApps, getApp } from 'firebase-admin/app'

export async function DELETE(req) {
  if (!isAdminConfigured()) {
    return Response.json(
      { error: 'Account deletion is unavailable: the server is missing its credentials.' },
      { status: 500 }
    )
  }

  const caller = await verifyBearer(req)
  if (!caller) return Response.json({ error: 'Sign in first.' }, { status: 401 })

  const { uid } = caller
  const db = adminDb()
  const deleted = { docs: 0, trackers: 0, entries: 0, invoiceLinks: 0 }

  try {
    // Other people's work lives in a shared project, so its owner can't just vanish.
    const owned = await db.collection('projects').where('ownerId', '==', uid).get()
    if (owned.docs.some((d) => !d.data().trashed)) {
      return Response.json({ error: 'You own team projects. Transfer them to someone else, or delete them, then try again.' }, { status: 409 })
    }
    for (const d of owned.docs) await db.recursiveDelete(d.ref)

    // Leave other people's projects. The name stays in their history; the email goes.
    const joined = await db.collection('projects').where('memberIds', 'array-contains', uid).get()
    for (const d of joined.docs) {
      await db.runTransaction(async (tx) => {
        const ref = d.ref.collection('members').doc(uid)
        if ((await tx.get(ref)).data()?.status !== 'active') return
        const handOver = await planHandover(tx, d.ref, d.data().ownerId, uid)
        const freeQuestions = await planQuestions(tx, d.ref, uid)
        handOver()
        freeQuestions()
        tx.update(ref, { status: 'removed', perms: {}, email: '', version: FieldValue.increment(1), removedAt: new Date().toISOString() })
        tx.update(d.ref, { memberIds: FieldValue.arrayRemove(uid) })
        recordActivity(tx, d.ref, { caller, area: 'members', action: 'left the project', itemType: 'member', itemId: uid, itemName: '' })
      })
    }
    // Confirmed addresses only: anyone can sign up with someone else's email,
    // and must not be able to wipe the invites waiting for the real person.
    const email = await verifiedEmail(uid)
    if (email) {
      const invites = await db.collection('invites').where('email', '==', email).get()
      for (const d of invites.docs) await d.ref.delete()
    }
    await db.doc(`superusers/${uid}`).delete()
    await db.doc(`emailPrefs/${uid}`).delete()
    await db.doc(`people/${uid}`).delete()

    // Everything the app writes for a user lives under users/{uid}.
    await db.recursiveDelete(db.doc(`users/${uid}`))
    deleted.docs = 1

    // Client invoice links and the legacy tracker collections live outside it.
    for (const [name, key] of [
      ['trackers', 'trackers'],
      ['tracker_entries', 'entries'],
      ['public_invoices', 'invoiceLinks'],
    ]) {
      const snap = await db.collection(name).where('userId', '==', uid).get()
      if (!snap.empty) {
        const batch = db.batch()
        snap.docs.forEach((d) => batch.delete(d.ref))
        await batch.commit()
        deleted[key] = snap.size
      }
    }

    // Auth user last, so a failure above leaves an account that can retry.
    const app = getApps().find((a) => a.name === 'livio-admin') || getApp('livio-admin')
    await getAuth(app).deleteUser(uid)

    console.info('[account] deleted', uid, deleted)
    return Response.json({ ok: true, deleted })
  } catch (e) {
    console.error('[account] deletion failed for', uid, e?.message || e)
    return Response.json(
      { error: 'Could not finish deleting the account. Nothing else was removed — please try again.' },
      { status: 500 }
    )
  }
}
