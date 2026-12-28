/**
 * Alerts about what other people did in a team project: stored in the person's
 * own notifications, and emailed when they allow it.
 *
 * Email choices live in emailPrefs/{uid}, which no browser can read or write.
 */
import { randomBytes } from 'crypto'
import { verifiedEmail } from '../../lib/firebaseAdmin'
import { emailReady, sendEmail } from '../../lib/email'
import { dateIn } from './dueItems'

export const DAILY_LIMIT = 30
export const prefsRef = (db, uid) => db.doc(`emailPrefs/${uid}`)

/** Adds an in-app alert to the transaction that makes the change. Ids count down: newest first. */
export function notify(tx, db, uids, alert) {
  const id = `${String(9999999999999 - Date.now()).padStart(13, '0')}_${randomBytes(4).toString('hex')}`
  uids.forEach((uid) => tx.create(db.doc(`users/${uid}/notifications/${id}`), { ...alert, at: new Date().toISOString(), read: false }))
}

/** Counts mail one person causes in a day, so nobody can use Livio to flood an inbox. */
export async function takeEmailSlot(db, uid) {
  const day = dateIn('UTC')
  return db.runTransaction(async (tx) => {
    const p = (await tx.get(prefsRef(db, uid))).data()
    const count = p?.sentDay === day ? p.sentCount : 0
    if (count >= DAILY_LIMIT) return false
    tx.set(prefsRef(db, uid), { sentDay: day, sentCount: count + 1 }, { merge: true })
    return true
  })
}

/** Emails the same alert, after the change is saved. A mail problem never undoes the change. */
export async function emailAlert(db, callerUid, uids, { title, body, url }) {
  if (!emailReady()) return
  await Promise.all(uids.map(async (uid) => {
    try {
      if ((await prefsRef(db, uid).get()).data()?.team === false) return
      const to = await verifiedEmail(uid)
      if (to && await takeEmailSlot(db, callerUid)) await sendEmail({ to, subject: title, intro: body ? `${title}. ${body}` : `${title}.`, action: { label: 'Open Livio', path: url } })
    } catch (e) { console.error('[alerts] email skipped:', e?.message || e) }
  }))
}
