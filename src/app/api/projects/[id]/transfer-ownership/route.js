import { ApiError, openProject, projectRoute, requireLive, requireOwner, requireVersion } from '../../../../../lib/projectApi'
import { recordActivity } from '../../../../../modules/history/record'
import { emailAlert, notify } from '../../../../../modules/alerts/server'
import { rolePerms } from '../../../../../modules/people/permissions'

/** { toUid, version }. The old owner stays on as an admin. */
export const POST = projectRoute(async ({ params, body, caller, db }) => {
  const { told, alert } = await db.runTransaction(async (tx) => {
    const ctx = await openProject(tx, db, params.id, caller)
    requireOwner(ctx, 'Only the owner can transfer a project.')
    requireLive(ctx.project)
    requireVersion(ctx.project, body.version)
    const toUid = String(body.toUid || '')
    if (!/^[\w-]{1,128}$/.test(toUid) || toUid === ctx.project.ownerId) throw new ApiError(400, 'Choose another person.')
    const members = ctx.ref.collection('members')
    const [oldRef, newRef] = [members.doc(ctx.project.ownerId), members.doc(toUid)]
    const [oldSnap, newSnap] = await tx.getAll(oldRef, newRef)
    if (newSnap.data()?.status !== 'active') throw new ApiError(400, 'The new owner must already be in the project.')
    tx.update(newRef, { role: 'owner', perms: rolePerms('owner'), version: newSnap.data().version + 1 })
    tx.update(oldRef, { role: 'admin', perms: rolePerms('admin'), version: oldSnap.data().version + 1 })
    tx.update(ctx.ref, { ownerId: toUid, version: ctx.project.version + 1, updatedAt: new Date().toISOString() })
    recordActivity(tx, ctx.ref, { caller, area: 'members', action: 'transferred', itemType: 'project', itemId: params.id, itemName: ctx.project.name, changes: [{ field: 'owner', before: oldSnap.data().name, after: newSnap.data().name }] })
    const people = [toUid, ctx.project.ownerId].filter((u) => u !== caller.uid)
    const news = { title: `${newSnap.data().name} now owns ${ctx.project.name}`, url: `/dashboard/projects/${params.id}` }
    notify(tx, db, people, news)
    return { told: people, alert: news }
  })
  await emailAlert(db, caller.uid, told, alert)
  return {}
})
