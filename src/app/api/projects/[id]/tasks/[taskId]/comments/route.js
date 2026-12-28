import { ApiError, projectRoute } from '../../../../../../../lib/projectApi'
import { notifyGrouped } from '../../../../../../../modules/alerts/server'
import { hearers, logTask, newComment, openTask, readPeople, requirePeople } from '../../../../../../../modules/tasks/server'

const ID = /^[\w-]{1,60}$/
const UID = /^[\w-]{1,128}$/
function checkText(v) {
  const text = typeof v === 'string' ? v.trim() : ''
  if (!text || text.length > 4000) throw new ApiError(400, 'Write a comment of up to 4,000 letters.')
  return text
}

/** { text, mentionIds?, parentId?, key }. The key is the comment's id, so a double tap sends it once. */
export const POST = projectRoute(async ({ params, body, caller, db }) => {
  const text = checkText(body.text)
  const mentionIds = [...new Set(Array.isArray(body.mentionIds) ? body.mentionIds : [])]
  const parentId = body.parentId || ''
  if (mentionIds.length > 20 || !mentionIds.every((u) => typeof u === 'string' && UID.test(u)) || (parentId && !ID.test(parentId)) || !/^[\w-]{20,60}$/.test(body.key || '')) throw new ApiError(400, 'Invalid request.')
  return db.runTransaction(async (tx) => {
    const ctx = await openTask(tx, db, params, caller)
    if (!ctx.may.comment) throw new ApiError(403, 'You can’t comment on this task.')
    const comments = ctx.taskRef.collection('comments')
    const ref = comments.doc(body.key)
    if ((await tx.get(ref)).exists) return {}
    const parent = parentId ? (await tx.get(comments.doc(parentId))).data() : null
    if (parentId && (!parent || parent.parentId)) throw new ApiError(400, 'That comment is gone.')
    const others = await readPeople(tx, ctx.ref, [...mentionIds, parent?.authorId])
    requirePeople(others, mentionIds, ctx.task)
    others.forEach((m, u) => ctx.people.set(u, m))
    tx.create(ref, newComment({ caller, text, mentionIds, parentId }))
    tx.update(ctx.taskRef, { commentCount: ctx.task.commentCount + 1 })
    logTask(tx, ctx, caller, { action: 'commented on' })
    const url = `/dashboard/projects/${params.id}/tasks/${params.taskId}`
    const send = (kind, uids, title, many) => notifyGrouped(tx, db, hearers(ctx, uids), { group: `${kind}:${params.taskId}`, actorId: caller.uid, title, many, url, manyUrl: url })
    send('mention', mentionIds, `${caller.name} mentioned you in “${ctx.task.title}”`, `${caller.name} mentioned you in “${ctx.task.title}”`)
    send('comment', [ctx.task.leadId, ...ctx.task.assigneeIds, ...ctx.task.followerIds, parent?.authorId].filter((u) => !mentionIds.includes(u)), `${caller.name} commented on “${ctx.task.title}”`, `${caller.name} commented on “${ctx.task.title}”`)
    return {}
  })
})

async function openComment(tx, db, params, caller, id) {
  const ctx = await openTask(tx, db, params, caller)
  if (!ID.test(id || '')) throw new ApiError(404, 'That comment is gone.')
  const ref = ctx.taskRef.collection('comments').doc(id)
  const comment = (await tx.get(ref)).data()
  if (!comment || comment.deletedAt) throw new ApiError(404, 'That comment is gone.')
  return { ctx, ref, comment }
}

/** { id, text }. Only your own. History keeps the old text. */
export const PATCH = projectRoute(async ({ params, body, caller, db }) => {
  const text = checkText(body.text)
  return db.runTransaction(async (tx) => {
    const { ctx, ref, comment } = await openComment(tx, db, params, caller, body.id)
    if (comment.authorId !== caller.uid) throw new ApiError(403, 'You can only change your own comments.')
    if (text === comment.text) return {}
    tx.update(ref, { text, editedAt: new Date().toISOString() })
    logTask(tx, ctx, caller, { action: 'edited a comment on', changes: [{ field: 'comment', before: comment.text.slice(0, 2000), after: text.slice(0, 2000) }] })
    return {}
  })
})

/** { id }. Your own, or anyone's when you may delete tasks. */
export const DELETE = projectRoute(async ({ params, body, caller, db }) => db.runTransaction(async (tx) => {
  const { ctx, ref, comment } = await openComment(tx, db, params, caller, body.id)
  if (comment.authorId !== caller.uid && !ctx.may.remove) throw new ApiError(403, 'You can only delete your own comments.')
  tx.update(ref, { text: '', mentionIds: [], deletedAt: new Date().toISOString() })
  tx.update(ctx.taskRef, { commentCount: Math.max(0, ctx.task.commentCount - 1) })
  logTask(tx, ctx, caller, { action: 'deleted a comment on', changes: [{ field: 'comment', before: comment.text.slice(0, 2000), after: '' }] })
  return {}
}))
