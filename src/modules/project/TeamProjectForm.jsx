'use client'

import { useRef, useState } from 'react'
import { useFinance } from '../../context/FinanceContext'
import { todayKey } from '../../lib/growthMath'
import { CURRENCY_OPTIONS } from '../../utils/currencyOptions'
import { Button, Field, Input, Select, Sheet, Textarea } from '../../components/ui'
import { teamApi } from './client'
import { FIELD_LABELS, PROJECT_PRIORITY, STAGES, TEAM_STATUS } from './fields'

const KEYS = ['name', 'description', 'status', 'currency', 'startDate', 'dueDate', 'stage', 'priority', 'update']
const pick = (p) => Object.fromEntries(KEYS.map((k) => [k, p[k] ?? (k === 'priority' ? 'normal' : '')]))

export default function TeamProjectForm({ project, onClose, onSaved }) {
  const { currency } = useFinance()
  const [form, setForm] = useState(() => pick(project || { status: 'active', currency, startDate: todayKey() }))
  // What the form started from: only my own changes are sent, on top of this version.
  const [base, setBase] = useState(() => ({ version: project?.version, fields: form }))
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(null)
  const [busy, setBusy] = useState(false)
  const keyRef = useRef(null)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const changed = KEYS.filter((k) => form[k] !== base.fields[k])

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError(''); setConflict(null)
    try {
      if (project) {
        await teamApi('PATCH', `/projects/${project.id}`, { version: base.version, fields: Object.fromEntries(changed.map((k) => [k, form[k]])) })
        onClose()
      } else {
        keyRef.current ||= crypto.randomUUID()
        const { id } = await teamApi('POST', '/projects', form, { 'Idempotency-Key': keyRef.current })
        onSaved?.(id)
      }
    } catch (err) {
      setError(err.message)
      if (err.status === 409 && err.current) {
        const theirs = pick(err.current)
        setConflict(KEYS.filter((k) => theirs[k] !== base.fields[k]).map((k) => ({ k, theirs: theirs[k], mine: changed.includes(k) ? form[k] : null })))
        setForm((f) => ({ ...theirs, ...Object.fromEntries(changed.map((k) => [k, f[k]])) }))
        setBase({ version: err.current.version, fields: theirs })
      }
      setBusy(false)
    }
  }
  const show = (k, v) => (k === 'status' ? TEAM_STATUS[v]?.label : k === 'priority' ? PROJECT_PRIORITY[v]?.label : v) || 'empty'

  return (
    <Sheet open onClose={onClose} title={project ? 'Edit project' : 'New team project'}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        {!project && <p className="text-sm" style={{ color: 'var(--text-2)' }}>Only the name is needed. You invite people in the next step.</p>}
        <Field label="Project name" htmlFor="tp-name"><Input id="tp-name" value={form.name} onChange={set('name')} maxLength={160} required placeholder="Website redesign" /></Field>
        <Field label="Description" htmlFor="tp-desc" hint="Everyone in the project can read this. Don’t put prices or passwords here."><Textarea id="tp-desc" value={form.description} onChange={set('description')} maxLength={2000} rows={3} /></Field>
        <Field label="Latest update" htmlFor="tp-update" hint="One or two lines: where the project is now."><Textarea id="tp-update" value={form.update} onChange={set('update')} maxLength={500} rows={2} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Stage" htmlFor="tp-stage"><Input id="tp-stage" list="tp-stages" value={form.stage} onChange={set('stage')} maxLength={40} placeholder="Building" /><datalist id="tp-stages">{STAGES.map((s) => <option key={s} value={s} />)}</datalist></Field>
          <Field label="Priority" htmlFor="tp-prio"><Select id="tp-prio" value={form.priority} onChange={set('priority')}>{Object.entries(PROJECT_PRIORITY).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</Select></Field>
          <Field label="Start" htmlFor="tp-start"><Input id="tp-start" type="date" value={form.startDate} onChange={set('startDate')} /></Field>
          <Field label="Deadline" htmlFor="tp-due"><Input id="tp-due" type="date" value={form.dueDate} onChange={set('dueDate')} /></Field>
          <Field label="Status" htmlFor="tp-status"><Select id="tp-status" value={form.status} onChange={set('status')}>{Object.entries(TEAM_STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</Select></Field>
          <Field label="Currency" htmlFor="tp-cur"><Select id="tp-cur" value={form.currency} onChange={set('currency')}>{CURRENCY_OPTIONS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</Select></Field>
        </div>
        {error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>}
        {conflict?.length > 0 && (
          <ul className="flex flex-col gap-1 rounded-xl p-3 text-sm" style={{ background: 'var(--input-bg)', color: 'var(--text-1)' }}>
            {conflict.map((c) => <li key={c.k} className="break-words"><strong>{FIELD_LABELS[c.k]}:</strong> now “{show(c.k, c.theirs)}”{c.mine !== null && `, yours is “${show(c.k, c.mine)}”`}</li>)}
          </ul>
        )}
        <Button type="submit" size="lg" full disabled={busy || (project && !changed.length)}>{busy ? 'Saving…' : project ? 'Save project' : 'Create project'}</Button>
      </form>
    </Sheet>
  )
}
