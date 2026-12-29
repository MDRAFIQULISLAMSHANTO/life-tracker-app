'use client'

import { useRef, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { Button, Field, Input, Select, Sheet } from '../../components/ui'
import { can } from '../people/permissions'
import { teamApi } from '../project/client'
import { PRIORITY } from '../tasks/model'

const LAST = 'livio:lastTaskProject'
const lastProject = () => { try { return localStorage.getItem(LAST) || '' } catch { return '' } }

/** Add a task from anywhere. Stays on the project used last. */
export default function NewTask({ projects, membersOf, isSuper, start = '', onClose }) {
  const { show } = useToast()
  const options = projects.filter((p) => isSuper || can(p.me, 'tasks', 'create'))
  const [projectId, setProjectId] = useState(() => [start, lastProject(), options[0]?.id].find((id) => options.some((p) => p.id === id)) || '')
  const [form, setForm] = useState({ title: '', leadId: '', priority: 'normal', dueDate: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const keyRef = useRef(null)
  const project = options.find((p) => p.id === projectId)
  // Giving work to someone is for people who manage tasks; the server says the same.
  const manage = isSuper || (can(project?.me, 'tasks', 'edit') && project.me.perms.tasks.scope === 'all')
  const set = (k) => (e) => { keyRef.current = null; setForm((f) => ({ ...f, [k]: e.target.value })) }
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    keyRef.current ||= crypto.randomUUID()
    const fields = { title: form.title.trim(), priority: form.priority, ...(form.dueDate ? { dueDate: form.dueDate } : {}), ...(manage && form.leadId ? { leadId: form.leadId } : {}) }
    try {
      await teamApi('POST', `/projects/${projectId}/tasks`, { fields }, { 'Idempotency-Key': keyRef.current })
      try { localStorage.setItem(LAST, projectId) } catch { /* only remembered for now */ }
      show(`Added to ${project.name}`)
      onClose()
    } catch (err) { setError(err.message); setBusy(false) }
  }
  return (
    <Sheet open onClose={onClose} title="New task">
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Field label="Task" htmlFor="nt-title"><Input id="nt-title" value={form.title} onChange={set('title')} maxLength={200} required autoFocus placeholder="What needs to be done?" /></Field>
        <Field label="Project" htmlFor="nt-project"><Select id="nt-project" value={projectId} onChange={(e) => { keyRef.current = null; setProjectId(e.target.value); setForm((f) => ({ ...f, leadId: '' })) }}>{options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Deadline" htmlFor="nt-due"><Input id="nt-due" type="date" value={form.dueDate} onChange={set('dueDate')} /></Field>
          <Field label="Priority" htmlFor="nt-prio"><Select id="nt-prio" value={form.priority} onChange={set('priority')}>{Object.entries(PRIORITY).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</Select></Field>
        </div>
        {manage && <Field label="Person" htmlFor="nt-lead"><Select id="nt-lead" value={form.leadId} onChange={set('leadId')}><option value="">Nobody yet</option>{membersOf(projectId).filter((m) => can(m, 'tasks')).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>}
        {error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>}
        <Button type="submit" size="lg" full disabled={busy || !projectId || !form.title.trim()}>{busy ? 'Adding…' : 'Add task'}</Button>
      </form>
    </Sheet>
  )
}
