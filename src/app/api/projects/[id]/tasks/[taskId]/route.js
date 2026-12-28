import { FieldValue } from 'firebase-admin/firestore'
import { ApiError, projectRoute, requireVersion } from '../../../../../../lib/projectApi'
import { notifyGrouped } from '../../../../../../modules/alerts/server'
import { datesError, isDate } from '../../../../../../modules/project/fields'
import { STATUS, TASK_LABELS, abilities, checkTaskFields, isOpen, isRank, refusedField, visibleTo } from '../../../../../../modules/tasks/model'
import { hearers, logTask, newComment, openTask, readPeople, readable, requirePeople, saveTask } from '../../../../../../modules/tasks/server'

const ACTIONS = ['fields', 'status', 'take', 'follow', 'askDate', 'answerDate', 'move', 'restore']
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const text = (v, max = 1000) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** One action at a time: { version, <action>: … }. See ACTIONS. `same` in the answer means nothing had to change. */
export const PATCH = projectRoute(async ({ params, body, caller, db }) => {
  const [action, ...others] = ACTIONS.filter((a) => body[a] !== undefined)
  if (!action || others.length) throw new ApiError(400, 'Invalid request.')
  return db.runTransaction(async (tx) => {
    const ctx = await openTask(tx, db, params, caller, { trashed: action === 'restore' })
    // Following changes nothing for anyone else, so it can't clash.
    if (action !== 'follow') requireVersion(ctx.task, body.version)
    return HANDLERS[action]({ tx, db, ctx, body, caller, params })
  })
})

const link = (params) => `/dashboard/projects/${params.id}/tasks/${params.taskId}`
const tell = ({ tx, db, ctx, caller, params }, kind, uids, title, many, task) =>
  notifyGrouped(tx, db, hearers(ctx, uids, task), { group: `${kind}:${params.id}`, actorId: caller.uid, title, many: `${many} in ${ctx.project.name}`, url: link(params), manyUrl: `/dashboard/projects/${params.id}?tab=tasks` })

const HANDLERS = {
  async fields(args) {
    const { tx, ctx, body, caller } = args
    const { value, error } = checkTaskFields(body.fields)
    if (error) throw new ApiError(400, error)
    const keys = Object.keys(value).filter((k) => !same(value[k], ctx.task[k]))
    if (!keys.length) return { same: true }
    const refused = refusedField(ctx.may, keys)
    if (refused) throw new ApiError(403, `You can’t change “${TASK_LABELS[refused]}” on this task.`)
    const patch = Object.fromEntries(keys.map((k) => [k, value[k]]))
    const after = { ...ctx.task, ...patch }
    if (datesError(after)) throw new ApiError(400, datesError(after))
    after.visibleTo = visibleTo(after)
    const were = [ctx.task.leadId, ctx.task.reviewerId, ...ctx.task.assigneeIds]
    const are = [after.leadId, after.reviewerId, ...after.assigneeIds]
    const added = are.filter((u) => u && !were.includes(u))
    const people = keys.some((k) => ['leadId', 'reviewerId', 'assigneeIds'].includes(k)) ? await readPeople(tx, ctx.ref, [...were, ...are]) : new Map()
    requirePeople(people, added, after)
    people.forEach((m, u) => ctx.people.set(u, m))
    if ('dueDate' in patch) {
      patch.dueBy = patch.dueDate ? caller.uid : ''
      patch.firstDueDate = ctx.task.firstDueDate || patch.dueDate
      patch.dateRequest = null
      if (!patch.dueDate) patch.dueTime = ''
    }
    saveTask(tx, ctx, caller, patch, { action: 'changed', changes: keys.map((k) => ({ field: k, before: readable(k, ctx.task[k], people), after: readable(k, value[k], people) })) })
    tell(args, 'assign', added, `${caller.name} gave you “${after.title}”`, `${caller.name} gave you tasks`, after)
    if ('dueDate' in patch) tell(args, 'due', [after.leadId, ...after.assigneeIds].filter((u) => !added.includes(u)), `${caller.name} ${patch.dueDate ? 'moved the deadline of' : 'removed the deadline of'} “${after.title}”`, `${caller.name} moved deadlines`, after)
    return {}
  },

  async status(args) {
    const { tx, ctx, body, caller } = args
    const next = body.status
    const { task, may } = ctx
    if (!Object.hasOwn(STATUS, next)) throw new ApiError(400, 'Choose a status.')
    if (next === task.status) return { same: true }
    if (!may.statuses.includes(next)) throw new ApiError(403, next === 'done' && task.reviewerId ? 'Only the reviewer or an admin can mark this task as done.' : `You can’t set this task to “${STATUS[next].label}”.`)
    const reason = STATUS[next].needs ? text(body.reason) : ''
    if (STATUS[next].needs && !reason) throw new ApiError(400, 'Write a reason first.')
    const patch = { status: next, open: isOpen(next), reason, completedAt: next === 'done' ? new Date().toISOString() : null }
    if (!patch.open) patch.dateRequest = null
    // The reason is part of the conversation too.
    if (reason) {
      tx.create(ctx.taskRef.collection('comments').doc(), newComment({ caller, text: `${STATUS[next].label}: ${reason}` }))
      patch.commentCount = task.commentCount + 1
    }
    saveTask(tx, ctx, caller, patch, {
      action: 'changed',
      changes: [{ field: 'status', before: STATUS[task.status].label, after: STATUS[next].label }, ...(reason ? [{ field: 'reason', before: '', after: reason }] : [])],
    })
    const doers = [task.leadId, ...task.assigneeIds]
    const told = { review: [task.reviewerId], changes: [...doers, ...task.followerIds], done: [...doers, ...task.followerIds, task.createdBy], cancelled: [...doers, task.reviewerId, ...task.followerIds], blocked: [task.reviewerId, task.createdBy, ctx.project.ownerId] }[next] || []
    const words = { review: ['asks you to review', 'asks you to review tasks'], changes: ['wants changes in', 'wants changes'], done: ['finished', 'finished tasks'], cancelled: ['cancelled', 'cancelled tasks'], blocked: ['is blocked on', 'is blocked on tasks'] }[next]
    if (words) tell(args, next, told, `${caller.name} ${words[0]} “${task.title}”`, `${caller.name} ${words[1]}`)
    return {}
  },

  async take({ tx, ctx, caller }) {
    if (!ctx.may.take) throw new ApiError(409, 'Someone already has this task.')
    saveTask(tx, ctx, caller, { leadId: caller.uid, assigneeIds: ctx.task.assigneeIds.filter((u) => u !== caller.uid) }, { action: 'took' })
    return {}
  },

  async follow({ tx, ctx, body, caller }) {
    const on = body.follow === true
    if (on === ctx.task.followerIds.includes(caller.uid)) return {}
    if (on && ctx.task.followerIds.length >= 50) throw new ApiError(409, 'Too many people follow this task.')
    tx.update(ctx.taskRef, { followerIds: on ? FieldValue.arrayUnion(caller.uid) : FieldValue.arrayRemove(caller.uid) })
    logTask(tx, ctx, caller, { action: on ? 'follows' : 'stopped following' })
    return {}
  },

  async askDate(args) {
    const { tx, ctx, body, caller } = args
    if (!ctx.may.askDate) throw new ApiError(403, 'You can’t ask for a new date on this task.')
    const to = String(body.askDate?.to || '')
    const reason = text(body.askDate?.reason, 500)
    if (!isDate(to) || to === ctx.task.dueDate) throw new ApiError(400, 'Choose a new date.')
    if (!reason) throw new ApiError(400, 'Write a reason first.')
    saveTask(tx, ctx, caller, { dateRequest: { by: caller.uid, name: caller.name, to, reason, at: new Date().toISOString() } }, { action: 'asked for a new date for', changes: [{ field: 'dueDate', before: ctx.task.dueDate, after: to }, { field: 'reason', before: '', after: reason }] })
    tell(args, 'askdate', [ctx.task.dueBy, ctx.project.ownerId], `${caller.name} asks for a new date for “${ctx.task.title}”`, `${caller.name} asks for new dates`)
    return {}
  },

  async answerDate(args) {
    const { tx, ctx, body, caller } = args
    if (!ctx.may.manage) throw new ApiError(403, 'You can’t answer this request.')
    const asked = ctx.task.dateRequest
    if (!asked) throw new ApiError(409, 'This request was already answered.')
    const yes = body.answerDate === true
    if (yes && datesError({ ...ctx.task, dueDate: asked.to })) throw new ApiError(400, datesError({ ...ctx.task, dueDate: asked.to }))
    saveTask(tx, ctx, caller, { dateRequest: null, ...(yes ? { dueDate: asked.to, dueBy: caller.uid } : {}) }, { action: yes ? 'accepted the new date for' : 'refused the new date for', changes: yes ? [{ field: 'dueDate', before: ctx.task.dueDate, after: asked.to }] : [] })
    tell(args, 'answerdate', [asked.by], `${caller.name} ${yes ? 'accepted' : 'refused'} your new date for “${ctx.task.title}”`, `${caller.name} answered your date requests`)
    return {}
  },

  /** A new place in the order made by hand, which is the same for everyone. */
  async move({ tx, ctx, body, caller }) {
    if (!ctx.may.manage) throw new ApiError(403, 'You can’t change the order of tasks.')
    if (!isRank(body.move)) throw new ApiError(400, 'This task can’t be moved there.')
    if (body.move === ctx.task.rank) return { same: true }
    saveTask(tx, ctx, caller, { rank: body.move }, { action: 'changed the order of' })
    return {}
  },

  async restore({ tx, ctx, caller }) {
    if (!ctx.task.trashed) return { same: true }
    if (ctx.parents.some((p) => p.trashed)) throw new ApiError(409, 'Restore the task it belongs to first.')
    const parts = await withParts(tx, ctx, ctx.task.deletedAt)
    parts.forEach((d) => tx.update(d.ref, { trashed: false, deletedAt: null }))
    saveTask(tx, ctx, caller, { trashed: false, deletedAt: null }, { action: 'restored', changes: partsChange(parts) })
    return {}
  },
}

/** Parts that are in the trash since `deletedAt`, or not in the trash when it is null. */
async function withParts(tx, ctx, deletedAt) {
  const snap = await tx.get(ctx.ref.collection('tasks').where('ancestors', 'array-contains', ctx.taskRef.id))
  const parts = snap.docs.filter((d) => d.data().deletedAt === deletedAt && !d.data().purging)
  if (parts.some((d) => !abilities(ctx.who, d.data()).remove)) throw new ApiError(403, 'Some parts of this task belong to other people, so you can’t do this. Ask an admin.')
  return parts
}
const partsChange = (parts) => (parts.length ? [{ field: 'parts', before: '', after: String(parts.length) }] : [])

/** Move to the trash, with its parts. */
export const DELETE = projectRoute(async ({ params, body, caller, db }) => db.runTransaction(async (tx) => {
  const ctx = await openTask(tx, db, params, caller)
  if (!ctx.may.remove) throw new ApiError(403, 'You can’t delete this task.')
  requireVersion(ctx.task, body.version)
  const now = new Date().toISOString()
  const parts = await withParts(tx, ctx, null)
  parts.forEach((d) => tx.update(d.ref, { trashed: true, deletedAt: now }))
  saveTask(tx, ctx, caller, { trashed: true, deletedAt: now }, { action: 'deleted', changes: partsChange(parts), extra: { hasTaskTrash: true } })
  return {}
}))
