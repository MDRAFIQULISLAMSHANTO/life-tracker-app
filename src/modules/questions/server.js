/** Reading and writing questions inside a transaction. Reads always come before writes. */
import { FieldValue } from 'firebase-admin/firestore'
import { ApiError, openProject, requireLive } from '../../lib/projectApi'
import { recordActivity } from '../history/record'
import { readPeople } from '../tasks/server'
import { QUESTION_ID, memberSeesQuestion, questionAbilities, questionVisibleTo } from './model'

const counts = (q) => (q && !q.trashed && q.status === 'open' ? 1 : 0)
/** Keeps the project's number of open questions right. */
export function countOpen(tx, projectRef, before, after) {
  const change = counts(after) - counts(before)
  if (change) tx.update(projectRef, { openQuestions: FieldValue.increment(change) })
}
export const shortText = (q) => (q.text.length > 120 ? `${q.text.slice(0, 117)}…` : q.text)

/** The chosen person must be able to open the question, and every linked task must exist. */
export async function requireLinks(tx, projectRef, q, { person = true, tasks = true } = {}) {
  const people = await readPeople(tx, projectRef, [q.answerFrom, q.askedBy])
  if (person && q.answerFrom && !memberSeesQuestion(people.get(q.answerFrom), q.answerFrom, q)) throw new ApiError(400, 'That person is not in this project or can’t open questions.')
  if (tasks && q.taskIds.length) {
    const found = await tx.getAll(...q.taskIds.map((t) => projectRef.collection('tasks').doc(t)))
    if (found.some((s) => !s.exists || s.data().trashed)) throw new ApiError(400, 'One of the linked tasks no longer exists.')
  }
  return people
}

/** Hidden questions look like missing ones. */
export async function openQuestion(tx, db, params, caller) {
  const ctx = await openProject(tx, db, params.id, caller)
  if (!QUESTION_ID.test(params.questionId || '')) throw new ApiError(404, 'Question not found.')
  const qRef = ctx.ref.collection('questions').doc(params.questionId)
  const question = (await tx.get(qRef)).data()
  const may = question && !question.purging ? questionAbilities({ uid: caller.uid, me: ctx.actor, isSuper: ctx.isSuper }, question) : null
  if (!may?.see || (question.trashed && !may.remove)) throw new ApiError(404, 'Question not found.')
  requireLive(ctx.project)
  return { ...ctx, qRef, question, may }
}

/** Saves the question, the project's count and its one history entry together. */
export function saveQuestion(tx, ctx, caller, patch, action, changes = [], extra = null) {
  const after = { ...ctx.question, ...patch }
  tx.update(ctx.qRef, { ...patch, visibleTo: questionVisibleTo(after), version: ctx.question.version + 1, updatedAt: new Date().toISOString() })
  countOpen(tx, ctx.ref, ctx.question, after)
  if (extra) tx.update(ctx.ref, extra)
  recordActivity(tx, ctx.ref, { caller, area: 'questions', action, itemType: 'question', itemId: ctx.qRef.id, itemName: shortText(after), changes })
  return after
}

/** Someone is leaving: open questions waiting for them stay open with nobody chosen. Reads now, returns a function that writes. */
export async function planQuestions(tx, projectRef, uid) {
  const snap = await tx.get(projectRef.collection('questions').where('answerFrom', '==', uid))
  const rows = snap.docs.map((d) => ({ ref: d.ref, q: d.data() })).filter(({ q }) => q.status === 'open' && !q.purging)
  return () => {
    rows.forEach(({ ref, q }) => tx.update(ref, { answerFrom: '', visibleTo: questionVisibleTo({ ...q, answerFrom: '' }), version: q.version + 1 }))
    return rows.filter(({ q }) => !q.trashed).length
  }
}
