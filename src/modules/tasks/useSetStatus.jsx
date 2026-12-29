'use client'

import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { Button, Field, Select, Sheet, Textarea } from '../../components/ui'
import { teamApi } from '../project/client'
import { STATUS, isOpen } from './model'

/**
 * Changing a status, from a menu or by dragging. Shows the new status at once
 * and goes back, with a message, when the server refuses. Without a project,
 * every task must carry its own `projectId`.
 */
export function useSetStatus(projectId) {
  const { show } = useToast()
  const [pending, setPending] = useState({})
  const [asking, setAsking] = useState(null)
  const [reason, setReason] = useState('')

  // Pending counts only until the task itself has moved on to a new version.
  const statusOf = (t) => (pending[t.id]?.version === t.version ? pending[t.id].status : t.status)
  const send = async (t, status, why) => {
    setPending((p) => ({ ...p, [t.id]: { status, version: t.version } }))
    try {
      await teamApi('PATCH', `/projects/${t.projectId || projectId}/tasks/${t.id}`, { version: t.version, status, ...(why ? { reason: why } : {}) })
      return true
    } catch (e) {
      setPending(({ [t.id]: gone, ...rest }) => rest)
      show(e.message)
      return false
    }
  }
  const setStatus = (t, status) => {
    if (status === statusOf(t)) return
    const left = (t.subtaskCount || 0) - (t.subtaskDone || 0)
    if (!isOpen(status) && left > 0 && !window.confirm(`${left} ${left === 1 ? 'part is' : 'parts are'} still open. Set “${t.title}” to ${STATUS[status].label} anyway?`)) return
    if (STATUS[status].needs) { setReason(''); setAsking({ t, status }) } else send(t, status)
  }
  const sheet = asking && (
    <Sheet open onClose={() => setAsking(null)} title={STATUS[asking.status].label}>
      <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); send(asking.t, asking.status, reason.trim()); setAsking(null) }}>
        <Field label={STATUS[asking.status].needs} htmlFor="ts-reason" hint="Everyone who can see this task can read it."><Textarea id="ts-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={3} required autoFocus /></Field>
        <Button type="submit" size="lg" full disabled={!reason.trim()}>Set to {STATUS[asking.status].label}</Button>
      </form>
    </Sheet>
  )
  return { statusOf, setStatus, sheet }
}

/** The current status, and the ones this person may choose. */
export function StatusSelect({ task, status, allowed, onChange, style }) {
  return (
    <Select aria-label={`Status of ${task.title}`} value={status} disabled={!allowed.length} onChange={(e) => onChange(task, e.target.value)} style={{ ...(allowed.length ? { appearance: 'auto', WebkitAppearance: 'auto' } : {}), minHeight: 40, fontWeight: 700, color: STATUS[status].color, ...style }}>
      {[status, ...allowed.filter((s) => s !== status)].map((s) => <option key={s} value={s} style={{ color: 'var(--text-1)' }}>{STATUS[s].label}</option>)}
    </Select>
  )
}
