import { createHash } from 'crypto'
import { FieldValue } from 'firebase-admin/firestore'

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
