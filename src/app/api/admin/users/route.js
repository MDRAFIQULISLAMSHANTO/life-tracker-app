/**
 * Superusers can open every team project. They never get into `users/{uid}`,
 * so personal money and notes stay private.
 *
 * A server-only record, not a sign-in claim: a claim keeps working for up to
 * an hour after it is taken away.
 */
import { ApiError, isSuperuser, projectRoute } from '../../../../lib/projectApi'
import { adminAuth, verifiedEmail } from '../../../../lib/firebaseAdmin'
import { OWNER_EMAILS } from '../../../../lib/owner'

/** With no superuser yet, the site owner's verified address may name the first one. */
async function requireSuper(tx, db, caller, email) {
  if (await isSuperuser(tx, db, caller.uid)) return
  const none = (await tx.get(db.collection('superusers').limit(1))).empty
  if (!none || !OWNER_EMAILS.includes(email)) throw new ApiError(403, 'Only a superuser can do that.')
}

export const GET = projectRoute(async ({ req, caller, db }) => {
  const email = await verifiedEmail(caller.uid)
  const supers = await db.runTransaction(async (tx) => {
    await requireSuper(tx, db, caller, email)
    return new Set((await tx.get(db.collection('superusers'))).docs.map((d) => d.id))
  })
  const page = await adminAuth().listUsers(200, new URL(req.url).searchParams.get('page') || undefined)
  return {
    users: page.users.map((u) => ({ uid: u.uid, name: u.displayName || '', email: u.email || u.phoneNumber || '', superuser: supers.has(u.uid) })),
    nextPage: page.pageToken || null,
  }
})

export const POST = projectRoute(async ({ body, caller, db }) => {
  const { uid, superuser } = body
  if (!/^[\w-]{1,128}$/.test(uid || '') || typeof superuser !== 'boolean') throw new ApiError(400, 'Invalid request.')
  const email = await verifiedEmail(caller.uid)
  if (superuser) await adminAuth().getUser(uid).catch(() => { throw new ApiError(404, 'User not found.') })
  await db.runTransaction(async (tx) => {
    await requireSuper(tx, db, caller, email)
    const supers = await tx.get(db.collection('superusers').limit(2))
    if (!superuser && supers.size < 2) throw new ApiError(409, 'Livio needs at least one superuser.')
    const ref = db.doc(`superusers/${uid}`)
    if (superuser) tx.set(ref, { addedBy: caller.uid, at: new Date().toISOString() })
    else tx.delete(ref)
    tx.create(db.collection('superuserLog').doc(), { uid, superuser, by: caller.uid, byName: caller.name, at: new Date().toISOString() })
  })
  return {}
})
