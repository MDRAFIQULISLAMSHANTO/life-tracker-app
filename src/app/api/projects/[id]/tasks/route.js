import { createHash } from 'crypto'
import { ApiError, openProject, projectRoute, requireAccess, requireLive } from '../../../../../lib/projectApi'
import { notifyGrouped } from '../../../../../modules/alerts/server'
import { recordActivity } from '../../../../../modules/history/record'
import { datesError } from '../../../../../modules/project/fields'
import { EMPTY_TASK, MAX_DEPTH, TASK_ID, abilities, checkTaskFields, isOpen, prefixOf, visibleTo } from '../../../../../modules/tasks/model'
import { readParents, readPeople, requirePeople, taskName, updateTotals } from '../../../../../modules/tasks/server'

/** New task: { fields, parentId? }. Only a title is needed. */
export const POST = projectRoute(async ({ req, params, body, caller, db }) => {
  const key = req.headers.get('idempotency-key') || ''
  if (!/^[\w-]{8,100}$/.test(key)) throw new ApiError(400, 'Invalid request.')
  const { value, error } = checkTaskFields(body.fields)
  if (error || !value.title) throw new ApiError(400, error || 'Enter a title.')
  if (value.manualProgress != null) throw new ApiError(400, 'Invalid request.')
  if (datesError(value)) throw new ApiError(400, datesError(value))
  const parentId = body.parentId || ''
  if (parentId && !TASK_ID.test(parentId)) throw new ApiError(404, 'Task not found.')
  // Same person + same key = same id, so a double tap never makes two tasks.
  const id = `t_${createHash('sha256').update(`${params.id}:${caller.uid}:${key}`).digest('hex').slice(0, 24)}`

  return db.runTransaction(async (tx) => {
    const ctx = await openProject(tx, db, params.id, caller)
    requireAccess(ctx, 'tasks', 'create')
    requireLive(ctx.project)
    const ref = ctx.ref.collection('tasks').doc(id)
    if ((await tx.get(ref)).exists) return { id }

    let ancestors = []
    if (parentId) {
      const parent = (await tx.get(ctx.ref.collection('tasks').doc(parentId))).data()
      if (!parent || parent.trashed || !abilities({ uid: caller.uid, me: ctx.actor, isSuper: ctx.isSuper }, parent).see) throw new ApiError(404, 'Task not found.')
      if (!isOpen(parent.status)) throw new ApiError(409, 'This task is finished. Open it again before adding parts.')
      ancestors = [parentId, ...parent.ancestors]
      if (ancestors.length > MAX_DEPTH) throw new ApiError(400, 'Parts can only go two levels deep.')
      if (parent.subtaskCount >= 100) throw new ApiError(409, 'A task can have up to 100 parts.')
    }
    const parents = await readParents(tx, ctx.ref, ancestors)
    const now = new Date().toISOString()
    const number = (ctx.project.taskCounter || 0) + 1
    const task = {
      ...EMPTY_TASK, ...value, number, parentId, ancestors, status: 'todo', open: true, reason: '', followerIds: [], createdBy: caller.uid,
      dueBy: value.dueDate ? caller.uid : '', firstDueDate: value.dueDate || '', completedAt: null, dateRequest: null, progress: 0,
      subtaskCount: 0, subtaskDone: 0, commentCount: 0, trashed: false, deletedAt: null, version: 1, createdAt: now, updatedAt: now,
    }
    // Someone who can't hand out work may still take it themselves.
    if (!ctx.isSuper && !(ctx.actor.perms.tasks.edit && ctx.actor.perms.tasks.scope === 'all') && ((task.leadId && task.leadId !== caller.uid) || task.assigneeIds.length)) {
      throw new ApiError(403, 'You can only give a new task to yourself.')
    }
    task.visibleTo = visibleTo(task)
    const picked = [task.leadId, task.reviewerId, ...task.assigneeIds]
    const people = await readPeople(tx, ctx.ref, picked)
    requirePeople(people, picked, task)

    const project = { ...ctx.project, taskPrefix: ctx.project.taskPrefix || prefixOf(ctx.project.name) }
    tx.create(ref, task)
    updateTotals(tx, ctx.ref, null, task, parents, { taskCounter: number, taskPrefix: project.taskPrefix })
    recordActivity(tx, ctx.ref, { caller, area: 'tasks', action: 'added', itemType: 'task', itemId: id, itemName: taskName(project, task) })
    notifyGrouped(tx, db, picked, { group: `assign:${params.id}`, actorId: caller.uid, title: `${caller.name} gave you “${task.title}”`, many: `${caller.name} gave you tasks in ${project.name}`, url: `/dashboard/projects/${params.id}/tasks/${id}`, manyUrl: `/dashboard/projects/${params.id}?tab=tasks` })
    return { id }
  })
})
