/**
 * Every person in team projects has one number in the whole system, such as
 * LV-0007. It follows the account, so it stays the same in every project and
 * is never given to anyone else.
 */
export const codeText = (n) => `LV-${String(n).padStart(4, '0')}`

/** Reads now, and returns a function that writes and gives the code. */
export async function planCode(tx, db, uid) {
  const ref = db.doc(`people/${uid}`)
  const known = (await tx.get(ref)).data()?.code
  if (known) return () => known
  const counter = db.doc('counters/people')
  const n = ((await tx.get(counter)).data()?.last || 0) + 1
  return () => {
    tx.set(counter, { last: n })
    tx.create(ref, { code: codeText(n), createdAt: new Date().toISOString() })
    return codeText(n)
  }
}
