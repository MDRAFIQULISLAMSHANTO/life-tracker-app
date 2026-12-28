import { randomBytes } from 'crypto'

/**
 * History ids count down, so the default id order is newest first. That lets
 * the page filter by area without a composite index.
 */
const nextId = () => `${String(9999999999999 - Date.now()).padStart(13, '0')}_${randomBytes(4).toString('hex')}`

/** Adds one history entry to the transaction that makes the change: no history, no change. */
export function recordActivity(tx, projectRef, { caller, area, action, itemType, itemId, itemName, changes = [], reason = '' }) {
  tx.create(projectRef.collection('activity').doc(nextId()), {
    area, action, itemType, itemId, itemName, changes, reason,
    actorId: caller.uid, actorName: caller.name, at: new Date().toISOString(),
  })
}

/** Only the fields that really changed. */
export function diff(before, after) {
  return Object.keys(after).filter((k) => JSON.stringify(before[k] ?? '') !== JSON.stringify(after[k] ?? ''))
    .map((field) => ({ field, before: before[field] ?? '', after: after[field] ?? '' }))
}
