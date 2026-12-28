/**
 * Alerts about what other people did in a team project: stored in the person's
 * own notifications, and emailed when they allow it.
 *
 * Email choices live in emailPrefs/{uid}, which no browser can read or write.
 */
import { createHash, randomBytes } from 'crypto'
import { verifiedEmail } from '../../lib/firebaseAdmin'
import { emailReady, sendEmail } from '../../lib/email'
import { dateIn } from './dueItems'

export const DAILY_LIMIT = 30
export const RECIPIENT_LIMIT = 20
export const prefsRef = (db, uid) => db.doc(`emailPrefs/${uid}`)

/** Adds an in-app alert to the transaction that makes the change. Ids count down: newest first. */
export function notify(tx, db, uids, alert) {
  const id = `${String(9999999999999 - Date.now()).padStart(13, '0')}_${randomBytes(4).toString('hex')}`
  uids.forEach((uid) => tx.create(db.doc(`users/${uid}/notifications/${id}`), { ...alert, at: new Date().toISOString(), read: false }))
}

/**
 * Counts mail per day, by who causes it and by who gets it, so nobody can use
 * Livio to flood an inbox. Kept apart from the account: deleting that must not
 * reset the count. Addresses are stored only as a hash. Old days are erased by
 * the morning job.
 */
export async function takeEmailSlot(db, callerUid, to) {
  const day = dateIn('UTC')
  const ref = (kind, v) => db.doc(`emailLimits/${createHash('sha256').update(`${kind}:${v}`).digest('hex')}`)
  const limits = [[ref('from', callerUid), DAILY_LIMIT], [ref('to', to.toLowerCase()), RECIPIENT_LIMIT]]
  return db.runTransaction(async (tx) => {
    const counts = (await tx.getAll(...limits.map(([r]) => r))).map((s) => (s.data()?.day === day ? s.data().count : 0))
    if (counts.some((c, n) => c >= limits[n][1])) return false
    limits.forEach(([r], n) => tx.set(r, { day, count: counts[n] + 1 }))
    return true
  })
}
export async function forgetOldLimits(db) {
  const old = await db.collection('emailLimits').where('day', '<', dateIn('UTC')).limit(400).get()
  await Promise.all(old.docs.map((d) => d.ref.delete()))
}

/** A name someone typed, for use in email. One that contains a web address is replaced, so it can't carry a link. */
export const safeName = (name, instead) => (/:\/\/|[^\s.]\.[a-z]{2,}/i.test(name) ? instead : name)

/** Emails the same alert, after the change is saved. A mail problem never undoes the change. */
export async function emailAlert(db, callerUid, uids, { title, body, url }) {
  if (!emailReady()) return
  await Promise.all(uids.map(async (uid) => {
    try {
      if ((await prefsRef(db, uid).get()).data()?.team === false) return
      const to = await verifiedEmail(uid)
      if (to && await takeEmailSlot(db, callerUid, to)) await sendEmail({ to, subject: title, intro: body ? `${title}. ${body}` : `${title}.`, action: { label: 'Open Livio', path: url } })
    } catch (e) { console.error('[alerts] email skipped:', e?.message || e) }
  }))
}
