/** Questions a project is waiting on. Pure, and shared by the API and the screens. */
import { can } from '../people/permissions.js'
import { isDate } from '../project/fields.js'

export const Q_STATUS = {
  open: { label: 'Open', color: 'var(--warning)' },
  answered: { label: 'Answered', color: 'var(--success)' },
  closed: { label: 'Closed', color: 'var(--text-3)' },
}
export const QUESTION_ID = /^q_[a-f0-9]{24}$/
export const QUESTION_LABELS = { text: 'Question', why: 'Why it matters', answerFrom: 'Who must answer', dueDate: 'Answer by', taskIds: 'Linked tasks', status: 'Status', answer: 'Answer' }
export const EMPTY_QUESTION = { text: '', why: '', answerFrom: '', dueDate: '', taskIds: [] }

const isText = (v, max) => typeof v === 'string' && v.length <= max
const CHECKS = {
  text: (v) => (isText(v, 500) && v.trim() ? null : 'Enter a question of up to 500 letters.'),
  why: (v) => (isText(v, 1000) ? null : 'Keep the reason under 1,000 letters.'),
  answerFrom: (v) => (v === '' || (typeof v === 'string' && /^[\w-]{1,128}$/.test(v)) ? null : 'Choose a person.'),
  dueDate: (v) => (v === '' || (typeof v === 'string' && isDate(v)) ? null : 'The date is wrong.'),
  taskIds: (v) => (Array.isArray(v) && v.length <= 10 && v.every((t) => typeof t === 'string' && /^t_[a-f0-9]{24}$/.test(t)) && new Set(v).size === v.length ? null : 'Link up to 10 tasks.'),
}
/** Returns { value } or { error }. Unknown fields are refused, not ignored. */
export function checkQuestionFields(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Invalid request.' }
  const value = {}
  for (const [key, v] of Object.entries(raw)) {
    if (!Object.hasOwn(CHECKS, key)) return { error: 'The request has a field Livio doesn’t know.' }
    const error = CHECKS[key](v)
    if (error) return { error }
    value[key] = typeof v === 'string' ? v.trim() : v
  }
  return { value }
}
export const answerError = (v) => (isText(v, 3000) && v.trim() ? null : 'Write an answer of up to 3,000 letters.')

/** Everyone whose own question this is. Rules and queries for "own only" people use this list. */
export const questionVisibleTo = (q) => [...new Set([q.askedBy, q.answerFrom].filter(Boolean))]
/** Can this member open this question? */
export const memberSeesQuestion = (m, uid, q) => can(m, 'questions') && (m.perms.questions.scope === 'all' || questionVisibleTo(q).includes(uid))

/** @param who {{ uid: string, me: object|null, isSuper: boolean }} */
export function questionAbilities({ uid, me, isSuper }, q) {
  const see = isSuper || memberSeesQuestion(me, uid, q)
  const edit = see && (isSuper || can(me, 'questions', 'edit') || (q.askedBy === uid && can(me, 'questions', 'create')))
  const answer = see && (isSuper || can(me, 'questions', 'edit') || q.answerFrom === uid)
  return { see, edit, answer, close: edit || answer, remove: see && (isSuper || can(me, 'questions', 'delete')) }
}

/**
 * Being chosen to answer gives the right to answer, so people who can't edit
 * questions can't choose themselves, or change who answered.
 */
export const mayChoose = ({ uid, me, isSuper }, answerFrom, q) => isSuper || can(me, 'questions', 'edit') || (answerFrom !== uid && (!q || q.status === 'open'))

export const isLateQuestion = (q, today) => q.status === 'open' && !!q.dueDate && q.dueDate < today
/** Open ones first, by date; then the newest answers. */
export const byNeed = (a, b) => Number(b.status === 'open') - Number(a.status === 'open')
  || (a.status === 'open' ? (a.dueDate || '9').localeCompare(b.dueDate || '9') || a.createdAt.localeCompare(b.createdAt) : (b.answeredAt || b.updatedAt).localeCompare(a.answeredAt || a.updatedAt))
