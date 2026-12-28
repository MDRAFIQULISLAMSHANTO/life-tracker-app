import { ApiError, openProject, projectRoute, requireAccess, requireLive, requireOwner, requireVersion } from '../../../../lib/projectApi'
import { diff, recordActivity } from '../../../../modules/history/record'
import { checkProjectFields, datesError } from '../../../../modules/project/fields'

/** Edit details: { version, fields }. Restore from the trash: { version, restore: true }. */
export const PATCH = projectRoute(async ({ params, body, caller, db }) => {
  const { value, error } = checkProjectFields(body.fields)
  if (error) throw new ApiError(400, error)
  return db.runTransaction(async (tx) => {
    const ctx = await openProject(tx, db, params.id, caller)
    const { ref, project } = ctx
    const stamp = { version: project.version + 1, updatedAt: new Date().toISOString() }
    const item = { caller, area: 'project', itemType: 'project', itemId: params.id, itemName: project.name }
    if (body.restore === true) {
      requireOwner(ctx, 'Only the owner can restore a project.')
      requireVersion(project, body.version)
      if (!project.trashed) return { version: project.version }
      tx.update(ref, { trashed: false, deletedAt: null, ...stamp })
      recordActivity(tx, ref, { ...item, action: 'restored' })
      return { version: stamp.version }
    }
    requireAccess(ctx, 'project', 'edit')
    requireLive(project)
    requireVersion(project, body.version)
    if (datesError({ ...project, ...value })) throw new ApiError(400, datesError({ ...project, ...value }))
    const changes = diff(project, value)
    if (!changes.length) return { version: project.version }
    tx.update(ref, { ...value, ...stamp })
    recordActivity(tx, ref, { ...item, action: 'changed', changes })
    return { version: stamp.version }
  })
})

/** Move to the trash. Nothing is erased. */
export const DELETE = projectRoute(async ({ params, body, caller, db }) => db.runTransaction(async (tx) => {
  const ctx = await openProject(tx, db, params.id, caller)
  requireOwner(ctx, 'Only the owner can delete a project.')
  requireLive(ctx.project)
  requireVersion(ctx.project, body.version)
  const now = new Date().toISOString()
  tx.update(ctx.ref, { trashed: true, deletedAt: now, updatedAt: now, version: ctx.project.version + 1 })
  recordActivity(tx, ctx.ref, { caller, area: 'project', action: 'deleted', itemType: 'project', itemId: params.id, itemName: ctx.project.name })
  return {}
}))
