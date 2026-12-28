import { FieldValue } from 'firebase-admin/firestore'
import { ApiError, openProject, projectRoute, requireAccess, requireLive, requireVersion } from '../../../../../../lib/projectApi'
import { recordActivity } from '../../../../../../modules/history/record'
import { emailAlert, notify, notifyGrouped } from '../../../../../../modules/alerts/server'
import { planQuestions } from '../../../../../../modules/questions/server'
import { planHandover } from '../../../../../../modules/tasks/server'
import { AREAS, ROLES, can, memberChangeError, normalizePerms, outranks, rolePerms } from '../../../../../../modules/people/permissions'

async function openMember(tx, ctx, uid) {
  if (!/^[\w-]{1,128}$/.test(uid || '')) throw new ApiError(404, 'That person is not in this project.')
  const ref = ctx.ref.collection('members').doc(uid)
  const data = (await tx.get(ref)).data()
  if (data?.status !== 'active') throw new ApiError(404, 'That person is not in this project.')
  return { ref, target: { uid, ...data } }
}

/** Change role and access: { version, role, perms? }. */
export const PATCH = projectRoute(async ({ params, body, caller, db }) => {
  const role = String(body.role || '')
  const perms = body.perms ? normalizePerms(body.perms) : rolePerms(role)
  const alert = await db.runTransaction(async (tx) => {
    const ctx = await openProject(tx, db, params.id, caller)
    const { ref, target } = await openMember(tx, ctx, params.uid)
    const denied = memberChangeError({ actor: ctx.actor, isSuper: ctx.isSuper, target, role, perms })
    if (denied) throw new ApiError(403, denied)
    requireLive(ctx.project)
    requireVersion(target, body.version)
    const before = normalizePerms(target.perms)
    const areas = Object.keys(AREAS).filter((a) => JSON.stringify(before[a]) !== JSON.stringify(perms[a])).map((a) => AREAS[a])
    const changes = [
      ...(target.role !== role ? [{ field: 'role', before: ROLES[target.role].label, after: ROLES[role].label }] : []),
      ...(areas.length ? [{ field: 'perms', before: '', after: areas.join(', ') }] : []),
    ]
    if (!changes.length) return null
    // Someone who can't open tasks any more can't keep them either.
    const handOver = perms.tasks.read ? null : await planHandover(tx, ctx.ref, ctx.project.ownerId, target.uid)
    const free = perms.questions.read ? null : await planQuestions(tx, ctx.ref, target.uid)
    const left = handOver?.()
    if (left) changes.push({ field: 'tasks', before: '', after: `${left} left without this person` })
    const asked = free?.()
    if (asked) changes.push({ field: 'questions', before: '', after: `${asked} now wait for nobody` })
    tx.update(ref, { role, perms, version: target.version + 1 })
    recordActivity(tx, ctx.ref, { caller, area: 'members', action: 'changed access for', itemType: 'member', itemId: target.uid, itemName: target.name, changes })
    const news = { title: `${caller.name} changed your access in ${ctx.project.name}`, body: `You are now ${ROLES[role].label}.`, url: `/dashboard/projects/${params.id}` }
    notify(tx, db, [target.uid], news)
    return news
  })
  if (alert) await emailAlert(db, caller.uid, [params.uid], alert)
  return {}
})

/** Remove someone, or leave: { toUid? }, who gets their open tasks. Access ends at once; the name stays in the history. */
export const DELETE = projectRoute(async ({ params, body, caller, db }) => {
  const toUid = String(body.toUid || '')
  const { told, alert } = await db.runTransaction(async (tx) => {
    const ctx = await openProject(tx, db, params.id, caller)
    const { ref, target } = await openMember(tx, ctx, params.uid)
    const leaving = target.uid === caller.uid
    if (target.role === 'owner') throw new ApiError(403, 'The owner can’t leave. Transfer the project first.')
    if (!leaving) {
      requireAccess(ctx, 'members', 'delete')
      if (outranks({ actor: ctx.actor, isSuper: ctx.isSuper, other: target })) throw new ApiError(403, 'This person has more access than you, so you can’t remove them.')
    }
    let heir = null
    if (toUid) {
      requireAccess(ctx, 'tasks', 'edit')
      if (!ctx.isSuper && ctx.actor.perms.tasks.scope !== 'all') throw new ApiError(403, 'You can only change your own tasks, so you can’t hand these over.')
      heir = toUid === target.uid ? null : (await openMember(tx, ctx, toUid)).target
      if (!can(heir, 'tasks')) throw new ApiError(400, 'That person can’t open tasks. Choose someone else.')
    }
    // As on the task itself: only an admin or the owner names a new reviewer.
    const boss = ctx.isSuper || ['owner', 'admin'].includes(ctx.actor.role)
    const giveTasks = await planHandover(tx, ctx.ref, ctx.project.ownerId, target.uid, toUid, boss ? toUid : '')
    const giveQuestions = await planQuestions(tx, ctx.ref, target.uid)
    const moved = giveTasks()
    const asked = giveQuestions()
    tx.update(ref, { status: 'removed', perms: {}, email: '', version: target.version + 1, removedAt: new Date().toISOString() })
    tx.update(ctx.ref, { memberIds: FieldValue.arrayRemove(target.uid) })
    recordActivity(tx, ctx.ref, { caller, area: 'members', action: leaving ? 'left the project' : 'removed', itemType: 'member', itemId: target.uid, itemName: leaving ? '' : target.name, changes: [
      ...(moved ? [{ field: 'tasks', before: '', after: heir ? `${moved} given to ${heir.name}` : `${moved} left without this person` }] : []),
      ...(asked ? [{ field: 'questions', before: '', after: `${asked} now wait for nobody` }] : []),
    ] })
    if (moved && heir) notifyGrouped(tx, db, [toUid], { group: `handover:${params.id}`, actorId: caller.uid, title: `${caller.name} gave you ${moved} ${moved === 1 ? 'task' : 'tasks'} from ${target.name} in ${ctx.project.name}`, many: `${caller.name} gave you other people’s tasks in ${ctx.project.name}`, url: `/dashboard/projects/${params.id}?tab=tasks`, manyUrl: `/dashboard/projects/${params.id}?tab=tasks` })
    const news = leaving
      ? { title: `${target.name} left ${ctx.project.name}`, url: `/dashboard/projects/${params.id}` }
      : { title: `${caller.name} removed you from ${ctx.project.name}`, url: '/dashboard/projects' }
    const uid = leaving ? ctx.project.ownerId : target.uid
    notify(tx, db, [uid], news)
    return { told: [uid], alert: news }
  })
  await emailAlert(db, caller.uid, told, alert)
  return {}
})
