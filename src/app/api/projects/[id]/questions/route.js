import { createHash } from 'crypto'
import { ApiError, openProject, projectRoute, requireAccess, requireLive } from '../../../../../lib/projectApi'
import { notifyGrouped } from '../../../../../modules/alerts/server'
import { recordActivity } from '../../../../../modules/history/record'
import { EMPTY_QUESTION, checkQuestionFields, mayChoose, questionVisibleTo } from '../../../../../modules/questions/model'
import { countOpen, requireLinks, shortText } from '../../../../../modules/questions/server'

/** Ask a question: { fields }. Only the text is needed. */
export const POST = projectRoute(async ({ req, params, body, caller, db }) => {
  const key = req.headers.get('idempotency-key') || ''
  if (!/^[\w-]{8,100}$/.test(key)) throw new ApiError(400, 'Invalid request.')
  const { value, error } = checkQuestionFields(body.fields)
  if (error || !value.text) throw new ApiError(400, error || 'Enter a question.')
  const id = `q_${createHash('sha256').update(`${params.id}:${caller.uid}:${key}`).digest('hex').slice(0, 24)}`
  return db.runTransaction(async (tx) => {
    const ctx = await openProject(tx, db, params.id, caller)
    requireAccess(ctx, 'questions', 'create')
    requireLive(ctx.project)
    if (value.answerFrom && !mayChoose({ uid: caller.uid, me: ctx.actor, isSuper: ctx.isSuper }, value.answerFrom)) throw new ApiError(403, 'You can’t choose yourself to answer.')
    const ref = ctx.ref.collection('questions').doc(id)
    if ((await tx.get(ref)).exists) return { id }
    const now = new Date().toISOString()
    const question = {
      ...EMPTY_QUESTION, ...value, askedBy: caller.uid, status: 'open', answer: '', answeredBy: '', answeredAt: null,
      trashed: false, deletedAt: null, version: 1, createdAt: now, updatedAt: now,
    }
    question.visibleTo = questionVisibleTo(question)
    await requireLinks(tx, ctx.ref, question)
    tx.create(ref, question)
    countOpen(tx, ctx.ref, null, question)
    recordActivity(tx, ctx.ref, { caller, area: 'questions', action: 'asked', itemType: 'question', itemId: id, itemName: shortText(question) })
    const url = `/dashboard/projects/${params.id}?tab=questions`
    notifyGrouped(tx, db, [question.answerFrom].filter(Boolean), { group: `ask:${params.id}`, actorId: caller.uid, title: `${caller.name} asks: “${shortText(question)}”`, many: `${caller.name} asked you questions in ${ctx.project.name}`, url, manyUrl: url })
    return { id }
  })
})
