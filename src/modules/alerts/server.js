/**
 * Alerts about what other people did in a team project: stored in the person's
 * own notifications, and emailed when they allow it.
 *
 * Email choices live in emailPrefs/{uid}, which no browser can read or write.
 */
import { createHash, randomBytes } from 'crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { verifiedEmail } from '../../lib/firebaseAdmin'
import { emailReady, sendEmail } from '../../lib/email'
import { dateIn } from './dueItems'

/** Per day: what one person causes, what one address gets of a kind, and what one person sends one address. */
const FROM_LIMIT = 30
const TO_LIMIT = 20
const PAIR_LIMIT = { invite: 3, alert: 10, test: 5 }
export const prefsRef = (db, uid) => db.doc(`emailPrefs/${uid}`)

/** Adds an in-app alert to the transaction that makes the change. Ids count down: newest first. */
export function notify(tx, db, uids, alert) {
  const id = `${String(9999999999999 - Date.now()).padStart(13, '0')}_${randomBytes(4).toString('hex')}`
  uids.forEach((uid) => tx.create(db.doc(`users/${uid}/notifications/${id}`), { ...alert, at: new Date().toISOString(), read: false }))
}

/**
 * Like `notify`, but the same kind of news from the same person within five
 * minutes becomes one alert with a count: giving out 20 tasks is one line.
 * `many` is the text used once there is more than one, and `manyUrl` its link.
 */
export function notifyGrouped(tx, db, uids, { group, actorId, ...alert }) {
  const start = Math.floor(Date.now() / 300000) * 300000
  const id = `${String(9999999999999 - start).padStart(13, '0')}_${createHash('sha256').update(`${group}:${actorId}`).digest('hex').slice(0, 16)}`
  new Set(uids.filter((u) => u && u !== actorId)).forEach((uid) =>
    tx.set(db.doc(`users/${uid}/notifications/${id}`), { ...alert, count: FieldValue.increment(1), at: new Date().toISOString(), read: false }, { merge: true }))
}

/**
 * Counts mail per day, by who causes it and by who gets it, so nobody can use
 * Livio to flood an inbox, and invites can't use up the room for alerts. Kept apart from the account: deleting that must not
 * reset the count. Addresses are stored only as a hash. Old days are erased by
 * the morning job.
 */
export async function takeEmailSlot(db, callerUid, to, kind) {
  const day = dateIn('UTC')
  const ref = (type, v) => db.doc(`emailLimits/${createHash('sha256').update(`${type}:${v}`).digest('hex')}`)
  const address = to.toLowerCase()
  const limits = [[ref('from', callerUid), FROM_LIMIT], [ref(`to-${kind}`, address), TO_LIMIT], [ref(`pair-${kind}`, `${callerUid}:${address}`), PAIR_LIMIT[kind]]]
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

/** Emails the same alert, after the change is saved. A mail problem never undoes the change. */
export async function emailAlert(db, callerUid, uids, { title, body, url }) {
  if (!emailReady()) return
  await Promise.all(uids.map(async (uid) => {
    try {
      if ((await prefsRef(db, uid).get()).data()?.team === false) return
      const to = await verifiedEmail(uid)
      if (to && await takeEmailSlot(db, callerUid, to, 'alert')) await sendEmail({ to, subject: title, intro: body ? `${title}. ${body}` : `${title}.`, action: { label: 'Open Livio', path: url } })
    } catch (e) { console.error('[alerts] email skipped:', e?.message || e) }
  }))
}
