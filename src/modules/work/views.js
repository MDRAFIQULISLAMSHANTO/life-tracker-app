/** Filters, groups and the file export of the all-projects page. Pure, so they can be tested. */
import { PRIORITY, STATUS, isOpen } from '../tasks/model.js'

const isMine = (t, uid) => t.leadId === uid || t.assigneeIds.includes(uid) || t.reviewerId === uid
const isHigh = (t) => ['urgent', 'high'].includes(t.priority)
export const isLateTask = (t, today) => isOpen(t.status) && !!t.dueDate && t.dueDate < today

/** The quick views. `test` gets the task, me and today. */
export const VIEWS = {
  all: { label: 'All open', test: () => true },
  mine: { label: 'Mine', test: (t, uid) => isMine(t, uid) },
  late: { label: 'Late', test: (t, uid, today) => isLateTask(t, today) },
  review: { label: 'In review', test: (t) => t.status === 'review' },
  confirm: { label: 'To confirm', test: (t) => t.status === 'confirm' },
  high: { label: 'High priority', test: (t) => isHigh(t) },
  undated: { label: 'High, no date', test: (t) => isHigh(t) && isOpen(t.status) && !t.dueDate },
}

export function filterTasks(tasks, { view = 'all', project = '', person = '', search = '', uid, today }) {
  const words = search.trim().toLowerCase()
  return tasks.filter((t) => VIEWS[view].test(t, uid, today)
    && (!project || t.projectId === project)
    && (!person || (person === 'nobody' ? !t.leadId : isMine(t, person)))
    && (!words || `${t.prefix}-${t.number} ${t.title} ${t.tags.join(' ')} ${t.projectName}`.toLowerCase().includes(words)))
}

const addDays = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)
export const GROUPS = { project: 'By project', status: 'By status', person: 'By person', priority: 'By priority', date: 'By date' }
export function groupTasks(tasks, by, { nameOf, today }) {
  const keyOf = {
    project: (t) => [t.projectName, t.projectName],
    status: (t) => [String(Object.keys(STATUS).indexOf(t.status)), STATUS[t.status].label],
    person: (t) => (t.leadId ? [nameOf(t.leadId), nameOf(t.leadId)] : ['~', 'No person']),
    priority: (t) => [String(Object.keys(PRIORITY).indexOf(t.priority)), PRIORITY[t.priority].label],
    date: (t) => (!t.dueDate ? ['5', 'No date'] : isLateTask(t, today) ? ['0', 'Late'] : t.dueDate <= today ? ['1', 'Today'] : t.dueDate <= addDays(today, 7) ? ['2', 'Next 7 days'] : ['3', 'Later']),
  }[by]
  const groups = new Map()
  tasks.forEach((t) => {
    const [key, label] = keyOf(t)
    if (!groups.has(key)) groups.set(key, { key, label, projectId: by === 'project' ? t.projectId : null, items: [] })
    groups.get(key).items.push(t)
  })
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }))
}

/** Whole weeks, Monday first, from the week of `today` or of the earliest late task, at most 4 weeks back. */
export function timeline(tasks, today, weeks = 10) {
  const monday = (day) => addDays(day, -((new Date(day).getUTCDay() + 6) % 7))
  const dated = tasks.filter((t) => t.dueDate || t.startDate).map((t) => {
    const end = t.dueDate || t.startDate
    return { task: t, from: t.startDate && t.startDate < end ? t.startDate : end, to: end }
  })
  const earliest = dated.reduce((min, r) => (r.from < min ? r.from : min), today)
  const back = addDays(monday(today), -28)
  const start = monday(earliest) > back ? monday(earliest) : back
  const days = weeks * 7
  const at = (day) => Math.round((Date.parse(day) - Date.parse(start)) / 86400000)
  const rows = dated.filter((r) => at(r.to) >= 0 && at(r.from) < days).map((r) => {
    const a = Math.max(0, at(r.from))
    const b = Math.min(days - 1, at(r.to))
    return { ...r, left: (a / days) * 100, width: ((b - a + 1) / days) * 100 }
  }).sort((x, y) => x.from.localeCompare(y.from) || x.to.localeCompare(y.to))
  return { rows, outside: dated.length - rows.length, now: ((at(today) + 0.5) / days) * 100, weeks: Array.from({ length: weeks }, (_, i) => addDays(start, i * 7)) }
}

/** A cell that starts like a formula would run in Excel, so it gets a quote in front. */
const cell = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` }
export function tasksCsv(tasks, nameOf) {
  const head = ['Project', 'ID', 'Task', 'Status', 'Priority', 'Person', 'Reviewer', 'Start', 'Deadline', 'Tags']
  const rows = tasks.map((t) => [t.projectName, `${t.prefix}-${t.number}`, t.title, STATUS[t.status].label, PRIORITY[t.priority].label, t.leadId ? nameOf(t.leadId) : '', t.reviewerId ? nameOf(t.reviewerId) : '', t.startDate, t.dueDate, t.tags.join(', ')])
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
}
