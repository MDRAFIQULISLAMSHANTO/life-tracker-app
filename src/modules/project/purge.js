import { TRASH_DAYS } from './fields.js'

/**
 * Erases team projects that have been in the trash for 30 days, with
 * everything inside them and their invites. Safe to run twice, and a run that
 * stops halfway is finished by the next one: the project itself goes last.
 */
export async function purgeTrash(db, now = Date.now()) {
  const cutoff = new Date(now - TRASH_DAYS * 86400000).toISOString()
  const old = (p) => p?.trashed === true && typeof p.deletedAt === 'string' && p.deletedAt < cutoff
  const trashed = await db.collection('projects').where('trashed', '==', true).get()
  const result = { erased: 0, failed: 0 }
  for (const { ref } of trashed.docs.filter((d) => old(d.data()))) {
    try {
      // Checked and marked in one step, so a project being restored right now is never erased.
      const mine = await db.runTransaction(async (tx) => {
        if (!old((await tx.get(ref)).data())) return false
        tx.update(ref, { purging: true })
        return true
      })
      if (!mine) continue
      const invites = await db.collection('invites').where('projectId', '==', ref.id).get()
      for (const i of invites.docs) await i.ref.delete()
      await db.recursiveDelete(ref)
      result.erased += 1
    } catch (e) {
      result.failed += 1
      console.error('[purge] could not erase', ref.id, e?.message || e)
    }
  }
  return result
}
