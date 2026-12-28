/** Shared by the form and the API. */
export const TEAM_ENABLED = process.env.NEXT_PUBLIC_TEAM_PROJECTS === '1'

export const TEAM_STATUS = {
  planned: { label: 'Planned', color: 'var(--text-2)' },
  active: { label: 'Active', color: 'var(--accent)' },
  hold: { label: 'On hold', color: 'var(--warning)' },
  done: { label: 'Completed', color: 'var(--success)' },
}
/** Team project ids start with this, so /dashboard/projects/[id] knows which kind it is. */
export const TEAM_ID = /^tp_[a-f0-9]{24}$/

/** Days a deleted project can still be restored. */
export const TRASH_DAYS = 30
export const eraseDate = (deletedAt) => new Date(Date.parse(deletedAt) + TRASH_DAYS * 86400000).toISOString().slice(0, 10)

export const FIELD_LABELS = { name: 'Name', description: 'Description', status: 'Status', currency: 'Currency', startDate: 'Start date', dueDate: 'Deadline', role: 'Role', perms: 'Access', owner: 'Owner', tasks: 'Open tasks', questions: 'Open questions', stage: 'Stage', priority: 'Priority', update: 'Latest update' }
/** Suggestions only: a stage is free text, because every project has its own. */
export const STAGES = ['Planning', 'Design', 'Building', 'Testing', 'Client feedback', 'Live, improving']
export const PROJECT_PRIORITY = { high: { label: 'High', color: 'var(--warning)' }, normal: { label: 'Medium', color: 'var(--text-2)' }, low: { label: 'Low', color: 'var(--text-3)' } }

export const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v
const CHECKS = {
  name: (v) => (v.trim() && v.trim().length <= 160 ? null : 'Enter a project name of up to 160 letters.'),
  description: (v) => (v.length <= 2000 ? null : 'Keep the description under 2,000 letters.'),
  status: (v) => (TEAM_STATUS[v] ? null : 'Choose a status.'),
  currency: (v) => (/^[A-Z]{3}$/.test(v) ? null : 'Choose a currency.'),
  stage: (v) => (v.length <= 40 ? null : 'Keep the stage under 40 letters.'),
  priority: (v) => (Object.hasOwn(PROJECT_PRIORITY, v) ? null : 'Choose a priority.'),
  update: (v) => (v.length <= 500 ? null : 'Keep the update under 500 letters.'),
  startDate: (v) => (v === '' || isDate(v) ? null : 'The start date is wrong.'),
  dueDate: (v) => (v === '' || isDate(v) ? null : 'The deadline is wrong.'),
}

/** Returns { value } or { error }. Unknown fields are refused, not ignored. */
export function checkProjectFields(raw) {
  const value = {}
  for (const [key, v] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    if (!Object.hasOwn(CHECKS, key) || typeof v !== 'string') return { error: 'The request has a field Livio doesn’t know.' }
    const error = CHECKS[key](v)
    if (error) return { error }
    value[key] = v.trim()
  }
  return { value }
}
export const datesError = (p) => (p.startDate && p.dueDate && p.dueDate < p.startDate ? 'The deadline is before the start date.' : null)
