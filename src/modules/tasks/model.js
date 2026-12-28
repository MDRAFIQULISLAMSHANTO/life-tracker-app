/**
 * What a team task is and who may do what with it. Pure, and shared by the API
 * and the screens. Hiding a button is not security: the API checks all of this
 * again, and firestore.rules checks reads.
 */
import { can } from '../people/permissions.js'
import { isDate } from '../project/fields.js'

/** `pct` is the progress of a task without parts. `needs` asks for a reason when the status is chosen. */
export const STATUS = {
  todo: { label: 'To do', color: 'var(--text-2)', pct: 0 },
  doing: { label: 'Doing', color: 'var(--accent)', pct: 50 },
  review: { label: 'In review', color: 'var(--warning)', pct: 90 },
  changes: { label: 'Changes needed', color: 'var(--danger)', pct: 50, needs: 'What needs to change?' },
  blocked: { label: 'Blocked', color: 'var(--danger)', pct: 50, needs: 'What is blocking it?' },
  confirm: { label: 'To confirm', color: 'var(--text-2)', pct: 0 },
  done: { label: 'Done', color: 'var(--success)', pct: 100 },
  cancelled: { label: 'Cancelled', color: 'var(--text-3)', pct: 0, needs: 'Why is it no longer needed?' },
}
export const isOpen = (status) => !['done', 'cancelled'].includes(status)
export const PRIORITY = {
  urgent: { label: 'Urgent', color: 'var(--danger)' }, high: { label: 'High', color: 'var(--warning)' },
  normal: { label: 'Normal', color: 'var(--text-2)' }, low: { label: 'Low', color: 'var(--text-3)' },
}
export const TASK_ID = /^t_[a-f0-9]{24}$/
export const MAX_DEPTH = 2
export const TASK_LABELS = {
  title: 'Title', description: 'Description', status: 'Status', reason: 'Reason', priority: 'Priority', leadId: 'Responsible', assigneeIds: 'Helpers', reviewerId: 'Reviewer',
  startDate: 'Start', dueDate: 'Deadline', dueTime: 'Time', estimateMin: 'Estimate', tags: 'Tags', parts: 'With its parts', links: 'Links', checklist: 'Checklist', manualProgress: 'Progress set by hand', comment: 'Comment', dateRequest: 'New date asked',
}

// ── Fields ─────────────────────────────────────────────────────────────────

const isText = (v, max) => typeof v === 'string' && v.length <= max
const isUid = (v) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v)
const only = (o, keys) => o && typeof o === 'object' && Object.keys(o).every((k) => keys.includes(k))
const CHECKS = {
  title: (v) => (isText(v, 200) && v.trim() ? null : 'Enter a title of up to 200 letters.'),
  description: (v) => (isText(v, 5000) ? null : 'Keep the description under 5,000 letters.'),
  priority: (v) => (Object.hasOwn(PRIORITY, v) ? null : 'Choose a priority.'),
  leadId: (v) => (v === '' || isUid(v) ? null : 'Choose a person.'),
  reviewerId: (v) => (v === '' || isUid(v) ? null : 'Choose a person.'),
  assigneeIds: (v) => (Array.isArray(v) && v.length <= 10 && v.every(isUid) && new Set(v).size === v.length ? null : 'Choose up to 10 helpers.'),
  startDate: (v) => (v === '' || (typeof v === 'string' && isDate(v)) ? null : 'The start date is wrong.'),
  dueDate: (v) => (v === '' || (typeof v === 'string' && isDate(v)) ? null : 'The deadline is wrong.'),
  dueTime: (v) => (v === '' || (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)) ? null : 'The time is wrong.'),
  estimateMin: (v) => (Number.isInteger(v) && v >= 0 && v <= 60000 ? null : 'The estimate is wrong.'),
  tags: (v) => (Array.isArray(v) && v.length <= 10 && v.every((t) => isText(t, 30) && t.trim()) ? null : 'Use up to 10 short tags.'),
  links: (v) => (Array.isArray(v) && v.length <= 20 && v.every((l) => only(l, ['title', 'url']) && isText(l.title, 100) && isText(l.url, 1000) && /^https?:\/\/\S+$/i.test(l.url)) ? null : 'Links must start with https:// (up to 20).'),
  checklist: (v) => (Array.isArray(v) && v.length <= 50 && v.every((c) => only(c, ['id', 'text', 'done']) && isUid(c.id) && isText(c.text, 200) && c.text.trim() && typeof c.done === 'boolean') && new Set(v.map((c) => c.id)).size === v.length ? null : 'A checklist can have up to 50 short steps.'),
  manualProgress: (v) => (v === null || (Number.isInteger(v) && v >= 0 && v <= 100) ? null : 'Progress is a number from 0 to 100.'),
}
export const EMPTY_TASK = { title: '', description: '', priority: 'normal', leadId: '', reviewerId: '', assigneeIds: [], startDate: '', dueDate: '', dueTime: '', estimateMin: 0, tags: [], links: [], checklist: [], manualProgress: null }

/** Returns { value } or { error }. Unknown fields are refused, not ignored. */
export function checkTaskFields(raw) {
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

/** Everyone whose own task this is. Rules and queries for "own only" people use this list. */
export const visibleTo = (t) => [...new Set([t.leadId, ...t.assigneeIds, t.reviewerId, t.createdBy].filter(Boolean))]

// ── Who may do what ────────────────────────────────────────────────────────

/** @param who {{ uid: string, me: object|null, isSuper: boolean }} */
export function abilities({ uid, me, isSuper }, t) {
  const involved = t.visibleTo.includes(uid) && (isSuper || me?.status === 'active')
  const all = me?.perms?.tasks?.scope === 'all'
  const see = isSuper || (can(me, 'tasks') && (all || involved))
  const manage = isSuper || (see && all && can(me, 'tasks', 'edit'))
  const mine = see && (t.leadId === uid || t.assigneeIds.includes(uid))
  const reviewer = see && t.reviewerId === uid
  const creator = see && t.createdBy === uid
  const boss = isSuper || ['owner', 'admin'].includes(me?.role)
  const content = manage || mine || creator || (see && can(me, 'tasks', 'edit'))
  // With a reviewer, only that person or an admin decides that the work is done.
  const finish = t.reviewerId ? reviewer || boss : manage || mine
  const next = {
    todo: manage || mine, doing: manage || mine, review: manage || mine, blocked: manage || mine,
    changes: manage || reviewer, confirm: manage, done: finish, cancelled: manage,
  }
  const locked = (t.status === 'done' && !finish) || (t.status === 'cancelled' && !manage)
  return {
    see, manage, content,
    // Once someone checks the work, a manager can't take that check away.
    reviewer: manage && (!t.reviewerId || reviewer || boss),
    statuses: locked ? [] : Object.keys(next).filter((s) => next[s] && s !== t.status),
    priority: manage || creator,
    // A deadline someone else set isn't moved quietly: ask for a new one.
    dates: manage || (content && (!t.dueDate || t.dueBy === uid)),
    askDate: mine && !manage && !!t.dueDate && t.dueBy !== uid && isOpen(t.status),
    take: see && !t.leadId && isOpen(t.status) && can(me, 'tasks', 'create'),
    comment: see && (isSuper || involved || can(me, 'tasks', 'create') || can(me, 'tasks', 'edit')),
    remove: see && (isSuper || can(me, 'tasks', 'delete')),
  }
}
const NEEDS = { leadId: 'manage', assigneeIds: 'manage', reviewerId: 'reviewer', manualProgress: 'content', priority: 'priority', startDate: 'dates', dueDate: 'dates', dueTime: 'dates' }
/** The first field this person may not change, or null. */
export const refusedField = (a, keys) => keys.find((k) => !a[NEEDS[k] || 'content']) || null

/** Can this member open this task? Used for people who are picked or mentioned. */
export const memberSees = (m, uid, t) => can(m, 'tasks') && (m.perms.tasks.scope === 'all' || t.visibleTo.includes(uid))

// ── Progress ───────────────────────────────────────────────────────────────

/** Percent done. Counted from parts when there are any, and never full before the task is Done. */
export function progressOf(t) {
  if (t.status === 'done') return 100
  if (t.manualProgress !== null && t.manualProgress !== undefined) return Math.min(95, t.manualProgress)
  const total = (t.subtaskCount || 0) + t.checklist.length
  if (!total) return STATUS[t.status].pct
  return Math.min(95, Math.round((((t.subtaskDone || 0) + t.checklist.filter((c) => c.done).length) / total) * 100))
}

/** What one main task adds to the project's counters. Cancelled and deleted tasks add nothing. */
export function statsOf(t) {
  const zero = { n: 0, done: 0, blocked: 0, points: 0, estimated: 0, minutes: 0, minutePoints: 0 }
  if (!t || t.trashed || t.status === 'cancelled') return zero
  const p = progressOf(t)
  const est = t.estimateMin || 0
  return { n: 1, done: t.status === 'done' ? 1 : 0, blocked: t.status === 'blocked' ? 1 : 0, points: p, estimated: est ? 1 : 0, minutes: est, minutePoints: est * p }
}
/** If every task has an estimate, bigger tasks count more. If not, all count the same. */
export function projectProgress(s) {
  if (!s?.n) return 0
  return Math.round(s.estimated === s.n && s.minutes ? s.minutePoints / s.minutes : s.points / s.n)
}
export function projectHealth(p, today) {
  if (p.status === 'done') return null
  if (p.dueDate && p.dueDate < today) return { label: 'Late', color: 'var(--danger)', why: 'The deadline has passed.' }
  if (p.taskStats?.blocked) return { label: 'At risk', color: 'var(--warning)', why: `${p.taskStats.blocked} blocked ${p.taskStats.blocked === 1 ? 'task' : 'tasks'}.` }
  if (p.taskStats?.n && p.startDate && p.dueDate > p.startDate) {
    const used = ((Date.parse(today) - Date.parse(p.startDate)) / (Date.parse(p.dueDate) - Date.parse(p.startDate))) * 100
    if (projectProgress(p.taskStats) < used - 15) return { label: 'At risk', color: 'var(--warning)', why: 'Work is behind the time used.' }
  }
  return p.taskStats?.n ? { label: 'On track', color: 'var(--success)', why: 'Work keeps up with time.' } : null
}

// ── Lists ──────────────────────────────────────────────────────────────────

const RANK = Object.keys(PRIORITY)
/** Earliest deadline first, then the most important. */
export const byUrgency = (a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9') || (a.dueTime || '99').localeCompare(b.dueTime || '99') || RANK.indexOf(a.priority) - RANK.indexOf(b.priority) || a.number - b.number

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'
/** Where a task stands before anyone moves it: in the order the tasks were made. Never ends in 0, see `rankBetween`. */
export const firstRank = (number) => `${number.toString(36).padStart(6, '0')}i`
export const rankOf = (t) => t.rank || firstRank(t.number)
export const isRank = (v) => typeof v === 'string' && /^[0-9a-z]{0,99}[1-9a-z]$/.test(v)
/** The order people made by hand. */
export const byHand = (a, b) => { const [x, y] = [rankOf(a), rankOf(b)]; return x < y ? -1 : x > y ? 1 : a.number - b.number }
/** A text that sorts after `low` ('' = the start) and before `high` (null = the end), so no other task has to change. */
export function rankBetween(low, high) {
  let out = ''
  for (let i = 0; ; i += 1) {
    const x = i < low.length ? DIGITS.indexOf(low[i]) : 0
    const y = high === null ? 36 : DIGITS.indexOf(high[i])
    if (y - x > 1) return out + DIGITS[(x + y) >> 1]
    out += DIGITS[x]
    if (y > x) high = null // Already below `high`: only `low` counts from here.
  }
}
/** The rank that puts a task at place `to` among `others` (sorted by hand, without the task itself). `next` is the number of the next new task. */
export function rankAt(others, to, next) {
  const low = to > 0 ? rankOf(others[to - 1]) : ''
  const high = others.slice(to).map(rankOf).find((r) => r > low) || (firstRank(next) > low ? firstRank(next) : null)
  return rankBetween(low, high)
}

/** Short code from the project's name: "Rishanto Site" gives RS. */
export const prefixOf = (name) => (name.toUpperCase().match(/\b[A-Z]/g) || ['T']).slice(0, 3).join('')
export const formatEstimate = (min) => (!min ? '' : min % 60 === 0 ? `${min / 60} h` : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`)
