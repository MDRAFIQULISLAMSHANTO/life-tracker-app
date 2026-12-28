/** Reading and writing team tasks inside a transaction. Reads always come before writes. */
import { FieldValue } from 'firebase-admin/firestore'
import { ApiError, openProject, requireLive } from '../../lib/projectApi'
import { recordActivity } from '../history/record'
import { PRIORITY, STATUS, TASK_ID, abilities, memberSees, progressOf, statsOf, visibleTo } from './model'

/** Opens a task the caller may see, with the tasks it is part of (nearest first). Hidden tasks look like missing ones. */
export async function openTask(tx, db, params, caller, { trashed = false } = {}) {
  const ctx = await openProject(tx, db, params.id, caller)
  requireLive(ctx.project)
  if (!TASK_ID.test(params.taskId || '')) throw new ApiError(404, 'Task not found.')
  const taskRef = ctx.ref.collection('tasks').doc(params.taskId)
  const task = (await tx.get(taskRef)).data()
  const who = { uid: caller.uid, me: ctx.actor, isSuper: ctx.isSuper }
  const may = task && !task.purging ? abilities(who, task) : null
  if (!may?.see || (task.trashed && !may.remove)) throw new ApiError(404, 'Task not found.')
  if (task.trashed && !trashed) throw new ApiError(409, 'This task is in the trash. Restore it first.')
  // Read now, because alerts go out after the first write. See `hearers`.
  const people = await readPeople(tx, ctx.ref, [...task.visibleTo, ...task.followerIds, task.dueBy, task.dateRequest?.by, ctx.project.ownerId])
  return { ...ctx, taskRef, task, may, who, people, parents: await readParents(tx, ctx.ref, task.ancestors) }
}
export async function readParents(tx, ref, ancestors) {
  if (!ancestors.length) return []
  const snaps = await tx.getAll(...ancestors.map((id) => ref.collection('tasks').doc(id)))
  return snaps.map((s) => ({ ref: s.ref, ...s.data() }))
}

const counts = (t) => (t && !t.trashed && t.status !== 'cancelled' ? 1 : 0)
const finished = (t) => (counts(t) && t.status === 'done' ? 1 : 0)

/** Carries a change of one task (null = not there) up to its parents and the project's counters. */
export function updateTotals(tx, projectRef, before, after, parents, extra = {}) {
  let [b, a] = [before, after]
  for (const p of parents) {
    const { ref, ...old } = p
    const now = { ...old, subtaskCount: old.subtaskCount + counts(a) - counts(b), subtaskDone: old.subtaskDone + finished(a) - finished(b) }
    now.progress = progressOf(now)
    // The version stays: someone editing the parent has not been overtaken.
    if (now.subtaskCount !== old.subtaskCount || now.subtaskDone !== old.subtaskDone || now.progress !== old.progress) tx.update(ref, { subtaskCount: now.subtaskCount, subtaskDone: now.subtaskDone, progress: now.progress })
    b = old; a = now
  }
  const [from, to] = [statsOf(b), statsOf(a)]
  const change = Object.fromEntries(Object.keys(to).filter((k) => to[k] !== from[k]).map((k) => [`taskStats.${k}`, FieldValue.increment(to[k] - from[k])]))
  if (Object.keys(change).length || Object.keys(extra).length) tx.update(projectRef, { ...change, ...extra })
}

/** Everyone in `uids` must be an active member who can open tasks. Returns them by uid. */
export async function readPeople(tx, projectRef, uids) {
  const wanted = [...new Set(uids.filter(Boolean))]
  if (!wanted.length) return new Map()
  const snaps = await tx.getAll(...wanted.map((u) => projectRef.collection('members').doc(u)))
  return new Map(snaps.map((s) => [s.id, s.data()]))
}
/** `task` already includes the new people, so "own only" members count as seeing it. */
export function requirePeople(people, uids, task) {
  if (uids.filter(Boolean).some((u) => !memberSees(people.get(u), u, task))) throw new ApiError(400, 'That person is not in this project or can’t open tasks.')
}

/** Alerts carry the task's title, so they only go to people who can open the task right now. */
export const hearers = (ctx, uids, task = ctx.task) => uids.filter((u) => u && memberSees(ctx.people.get(u), u, task))

const cut = (v) => String(v).slice(0, 2000)
/** History shows words, never ids. */
export function readable(key, v, people) {
  const name = (u) => people.get(u)?.name || 'someone'
  if (key === 'leadId' || key === 'reviewerId') return v ? name(v) : ''
  if (key === 'assigneeIds') return v.map(name).join(', ')
  if (key === 'status') return STATUS[v].label
  if (key === 'priority') return PRIORITY[v].label
  if (key === 'checklist') return v.length ? cut(v.map((c) => `${c.done ? '☑' : '☐'} ${c.text}`).join('\n')) : ''
  if (key === 'links') return cut(v.map((l) => l.url).join('\n'))
  if (key === 'tags') return v.join(', ')
  if (key === 'estimateMin') return v ? `${v} min` : ''
  if (key === 'manualProgress') return v === null ? '' : `${v}%`
  return cut(v)
}

/** Saves the task, its totals and its one history entry together. */
export function saveTask(tx, ctx, caller, patch, { action, changes = [], extra }) {
  const after = { ...ctx.task, ...patch }
  after.visibleTo = visibleTo(after)
  after.progress = progressOf(after)
  const now = new Date().toISOString()
  tx.update(ctx.taskRef, { ...patch, visibleTo: after.visibleTo, progress: after.progress, version: ctx.task.version + 1, updatedAt: now })
  updateTotals(tx, ctx.ref, ctx.task, after, ctx.parents, extra)
  logTask(tx, ctx, caller, { action, changes })
  return after
}
export const taskName = (project, t) => `${project.taskPrefix}-${t.number} ${t.title}`
export function logTask(tx, ctx, caller, { action, changes = [] }) {
  recordActivity(tx, ctx.ref, { caller, area: 'tasks', action, itemType: 'task', itemId: ctx.taskRef.id, itemName: taskName(ctx.project, ctx.task), changes })
}

export const newComment = ({ caller, text, mentionIds = [], parentId = '' }) => ({ text, mentionIds, parentId, authorId: caller.uid, authorName: caller.name, createdAt: new Date().toISOString(), editedAt: null, deletedAt: null })

/**
 * Someone is leaving: their open tasks go to `toUid`, or stay without a
 * responsible person. Reviews never just disappear, because then anyone could
 * mark the work done: they go to `reviewToUid`, or else to the owner.
 * Reads now, and returns a function that writes.
 */
export async function planHandover(tx, projectRef, ownerId, uid, toUid = '', reviewToUid = '') {
  // One filter only, so removing someone never depends on a custom index.
  const snap = await tx.get(projectRef.collection('tasks').where('visibleTo', 'array-contains', uid))
  const rows = snap.docs.map((d) => ({ ref: d.ref, t: d.data() })).filter(({ t }) => t.open && !t.purging).filter(({ t }) => t.leadId === uid || t.assigneeIds.includes(uid) || t.reviewerId === uid)
  return () => {
    rows.forEach(({ ref, t }) => {
      const next = {
        leadId: t.leadId === uid ? toUid : t.leadId,
        assigneeIds: t.assigneeIds.filter((u) => u !== uid && !(t.leadId === uid && u === toUid)),
        reviewerId: t.reviewerId === uid ? reviewToUid || ownerId : t.reviewerId,
      }
      tx.update(ref, { ...next, visibleTo: visibleTo({ ...t, ...next }), version: t.version + 1 })
    })
    return rows.filter(({ t }) => !t.trashed).length
  }
}
