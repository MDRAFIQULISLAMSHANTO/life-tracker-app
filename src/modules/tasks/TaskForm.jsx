'use client'

import { useState } from 'react'
import { Button, Field, Input, Select, Sheet, Textarea } from '../../components/ui'
import { can } from '../people/permissions'
import { teamApi } from '../project/client'
import { PRIORITY, TASK_LABELS, refusedField } from './model'

const KEYS = ['title', 'description', 'priority', 'leadId', 'reviewerId', 'assigneeIds', 'startDate', 'dueDate', 'dueTime', 'estimateMin', 'tags', 'links', 'manualProgress']
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
// The form edits text; these turn it into what the API expects and back.
const toForm = (t) => ({
  ...Object.fromEntries(KEYS.map((k) => [k, t[k]])),
  estimateMin: t.estimateMin ? String(Math.round((t.estimateMin / 60) * 100) / 100) : '', tags: t.tags.join(', '),
  links: t.links.map((l) => (l.title ? `${l.title} ${l.url}` : l.url)).join('\n'), manualProgress: t.manualProgress === null ? '' : String(t.manualProgress),
})
const TO_API = {
  estimateMin: (v) => (v.trim() ? Math.round(Number(v.replace(',', '.')) * 60) : 0),
  tags: (v) => [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))],
  links: (v) => v.split('\n').map((x) => x.trim()).filter(Boolean).map((line) => { const url = line.split(/\s+/).pop(); return { title: line.slice(0, line.length - url.length).trim(), url } }),
  manualProgress: (v) => (v.trim() ? Math.round(Number(v)) : null),
}
const toApi = (k, v) => (TO_API[k] ? TO_API[k](v) : v)

/** Sends only what this person changed, so two people can edit different fields. */
export default function TaskForm({ projectId, task, may, people, nameOf, onClose }) {
  const [form, setForm] = useState(() => toForm(task))
  const [base, setBase] = useState(() => ({ version: task.version, form: toForm(task) }))
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState([])
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const locked = (k) => !!refusedField(may, [k])
  const changed = KEYS.filter((k) => !same(form[k], base.form[k]))
  const pickable = people.filter((m) => can(m, 'tasks'))
  const options = (value) => (
    <>
      <option value="">Nobody</option>
      {value && !pickable.some((m) => m.id === value) && <option value={value}>{nameOf(value)}</option>}
      {pickable.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
    </>
  )

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError(''); setConflict([])
    try {
      await teamApi('PATCH', `/projects/${projectId}/tasks/${task.id}`, { version: base.version, fields: Object.fromEntries(changed.map((k) => [k, toApi(k, form[k])])) })
      onClose()
    } catch (err) {
      setError(err.message)
      if (err.status === 409 && err.current) {
        const theirs = toForm(err.current)
        setConflict(KEYS.filter((k) => !same(theirs[k], base.form[k])))
        setForm((f) => ({ ...theirs, ...Object.fromEntries(changed.map((k) => [k, f[k]])) }))
        setBase({ version: err.current.version, form: theirs })
      }
      setBusy(false)
    }
  }
  const checksOwnWork = form.reviewerId && (form.reviewerId === form.leadId || form.assigneeIds.includes(form.reviewerId))

  return (
    <Sheet open onClose={onClose} title="Edit task">
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Field label="Title" htmlFor="tk-title"><Input id="tk-title" value={form.title} onChange={set('title')} maxLength={200} required disabled={locked('title')} /></Field>
        <Field label="Description" htmlFor="tk-desc" hint="Don’t put prices or passwords here."><Textarea id="tk-desc" value={form.description} onChange={set('description')} maxLength={5000} rows={4} disabled={locked('description')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Responsible" htmlFor="tk-lead"><Select id="tk-lead" value={form.leadId} onChange={set('leadId')} disabled={locked('leadId')}>{options(form.leadId)}</Select></Field>
          <Field label="Reviewer" htmlFor="tk-rev"><Select id="tk-rev" value={form.reviewerId} onChange={set('reviewerId')} disabled={locked('reviewerId')}>{options(form.reviewerId)}</Select></Field>
          <Field label="Priority" htmlFor="tk-prio"><Select id="tk-prio" value={form.priority} onChange={set('priority')} disabled={locked('priority')}>{Object.entries(PRIORITY).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</Select></Field>
          <Field label="Estimate, hours" htmlFor="tk-est"><Input id="tk-est" inputMode="decimal" value={form.estimateMin} onChange={set('estimateMin')} disabled={locked('estimateMin')} /></Field>
          <Field label="Start" htmlFor="tk-start"><Input id="tk-start" type="date" value={form.startDate} onChange={set('startDate')} disabled={locked('startDate')} /></Field>
          <Field label="Deadline" htmlFor="tk-due"><Input id="tk-due" type="date" value={form.dueDate} onChange={set('dueDate')} disabled={locked('dueDate')} /></Field>
          <Field label="Time" htmlFor="tk-time"><Input id="tk-time" type="time" value={form.dueTime} onChange={set('dueTime')} disabled={locked('dueTime') || !form.dueDate} /></Field>
          <Field label="Progress by hand, %" htmlFor="tk-pct" hint="Empty: counted for you"><Input id="tk-pct" inputMode="numeric" value={form.manualProgress} onChange={set('manualProgress')} disabled={locked('manualProgress')} /></Field>
        </div>
        {checksOwnWork && <p className="text-sm font-semibold" style={{ color: 'var(--warning)' }}>The reviewer also does this work. Someone else usually sees more.</p>}
        {!locked('assigneeIds') && pickable.length > 1 && (
          <fieldset>
            <legend className="mb-1 text-xs font-bold" style={{ color: 'var(--text-2)' }}>Helpers</legend>
            <div className="flex flex-wrap gap-x-4">
              {pickable.filter((m) => m.id !== form.leadId).map((m) => (
                <label key={m.id} className="flex min-h-[40px] items-center gap-2 text-sm" style={{ color: 'var(--text-1)' }}>
                  <input type="checkbox" className="h-5 w-5" checked={form.assigneeIds.includes(m.id)} onChange={() => setForm((f) => ({ ...f, assigneeIds: f.assigneeIds.includes(m.id) ? f.assigneeIds.filter((u) => u !== m.id) : [...f.assigneeIds, m.id] }))} /> {m.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <Field label="Tags" htmlFor="tk-tags" hint="Separate with commas."><Input id="tk-tags" value={form.tags} onChange={set('tags')} disabled={locked('tags')} /></Field>
        <Field label="Links" htmlFor="tk-links" hint="One per line. You can write a name before the address."><Textarea id="tk-links" value={form.links} onChange={set('links')} rows={2} placeholder="Design https://…" disabled={locked('links')} /></Field>
        {error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>}
        {conflict.length > 0 && <p className="text-sm" style={{ color: 'var(--text-1)' }}>They changed: {conflict.map((k) => `${TASK_LABELS[k]}${changed.includes(k) ? ' (yours is still in the form)' : ''}`).join(', ')}.</p>}
        <Button type="submit" size="lg" full disabled={busy || !changed.length}>{busy ? 'Saving…' : 'Save task'}</Button>
      </form>
    </Sheet>
  )
}
