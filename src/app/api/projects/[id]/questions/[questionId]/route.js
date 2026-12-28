import { ApiError, projectRoute, requireVersion } from '../../../../../../lib/projectApi'
import { notifyGrouped } from '../../../../../../modules/alerts/server'
import { diff } from '../../../../../../modules/history/record'
import { Q_STATUS, answerError, checkQuestionFields, mayChoose, memberSeesQuestion } from '../../../../../../modules/questions/model'
import { openQuestion, requireLinks, saveQuestion, shortText } from '../../../../../../modules/questions/server'

const deny = () => { throw new ApiError(403, 'You don’t have access to do that.') }

/**
 * One change at a time, with { version }:
 * { fields } | { answer } | { status: 'open' | 'closed' } | { restore: true }
 */
export const PATCH = projectRoute(async ({ params, body, caller, db }) => {
  const picked = ['fields', 'answer', 'status', 'restore'].filter((k) => k in body)
  if (picked.length !== 1) throw new ApiError(400, 'Invalid request.')
  const { value, error } = body.fields !== undefined ? checkQuestionFields(body.fields) : {}
  if (error) throw new ApiError(400, error)
  if ('answer' in body && answerError(body.answer)) throw new ApiError(400, answerError(body.answer))
  if ('status' in body && !['open', 'closed'].includes(body.status)) throw new ApiError(400, 'Invalid request.')
  if ('restore' in body && body.restore !== true) throw new ApiError(400, 'Invalid request.')

  return db.runTransaction(async (tx) => {
    const ctx = await openQuestion(tx, db, params, caller)
    const { question: q, may } = ctx
    requireVersion(q, body.version)
    const url = `/dashboard/projects/${params.id}?tab=questions`
    if (body.restore) {
      if (!may.remove) deny()
      if (q.trashed) saveQuestion(tx, ctx, caller, { trashed: false, deletedAt: null }, 'restored')
      return {}
    }
    if (q.trashed) throw new ApiError(409, 'This question is in the trash. Restore it first.')

    if (value) {
      if (!may.edit) deny()
      const changed = diff(q, value)
      if (!changed.length) return { same: true }
      const next = { ...q, ...value }
      const touched = (k) => changed.some((c) => c.field === k)
      if (touched('answerFrom') && !mayChoose({ uid: caller.uid, me: ctx.actor, isSuper: ctx.isSuper }, next.answerFrom, q)) throw new ApiError(403, 'You can’t choose who answers this question.')
      const people = await requireLinks(tx, ctx.ref, next, { person: touched('answerFrom'), tasks: touched('taskIds') })
      const before = touched('answerFrom') && q.answerFrom ? (await tx.get(ctx.ref.collection('members').doc(q.answerFrom))).data()?.name : ''
      const words = changed.map((c) => {
        if (c.field === 'answerFrom') return { field: c.field, before: before || '', after: people.get(next.answerFrom)?.name || '' }
        if (c.field === 'taskIds') return { field: c.field, before: q.taskIds.length ? `${q.taskIds.length}` : '', after: `${next.taskIds.length}` }
        return c
      })
      saveQuestion(tx, ctx, caller, value, 'changed the question', words)
      if (touched('answerFrom') && next.status === 'open') notifyGrouped(tx, db, [next.answerFrom].filter(Boolean), { group: `ask:${params.id}`, actorId: caller.uid, title: `${caller.name} asks: “${shortText(next)}”`, many: `${caller.name} asked you questions in ${ctx.project.name}`, url, manyUrl: url })
      return {}
    }

    if ('answer' in body) {
      if (!may.answer) deny()
      const answer = body.answer.trim()
      if (q.status === 'answered' && q.answer === answer) return { same: true }
      const asker = (await tx.get(ctx.ref.collection('members').doc(q.askedBy))).data()
      saveQuestion(tx, ctx, caller, { answer, status: 'answered', answeredBy: caller.uid, answeredAt: new Date().toISOString() }, q.status === 'answered' ? 'changed the answer to' : 'answered', [{ field: 'answer', before: q.answer, after: answer }])
      if (memberSeesQuestion(asker, q.askedBy, q)) notifyGrouped(tx, db, [q.askedBy], { group: `answer:${params.id}`, actorId: caller.uid, title: `${caller.name} answered “${shortText(q)}”`, many: `${caller.name} answered your questions in ${ctx.project.name}`, url, manyUrl: url })
      return {}
    }

    if (!may.close) deny()
    if (q.status === body.status) return { same: true }
    saveQuestion(tx, ctx, caller, { status: body.status }, body.status === 'open' ? 'opened again' : 'closed', [{ field: 'status', before: Q_STATUS[q.status].label, after: Q_STATUS[body.status].label }])
    return {}
  })
})

/** Move to the trash: { version }. */
export const DELETE = projectRoute(async ({ params, body, caller, db }) => db.runTransaction(async (tx) => {
  const ctx = await openQuestion(tx, db, params, caller)
  if (!ctx.may.remove) deny()
  requireVersion(ctx.question, body.version)
  if (!ctx.question.trashed) saveQuestion(tx, ctx, caller, { trashed: true, deletedAt: new Date().toISOString() }, 'deleted', [], { hasQuestionTrash: true })
  return {}
}))
