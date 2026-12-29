'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { collection, doc, limit, query, where } from 'firebase/firestore'
import { ArrowLeft, ExternalLink, ListChecks, Pencil, Trash2, X } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { db } from '../../lib/firebase'
import { formatInvoiceDate } from '../../lib/invoice'
import { Badge, Button, Card, CardSkeleton, EmptyState, Field, Input, ProgressBar, Sheet, Textarea } from '../../components/ui'
import { ActivityList } from '../history/HistoryTab'
import { can } from '../people/permissions'
import { teamApi, useLive } from '../project/client'
import { useTeamProject } from '../project/useTeamProject'
import Comments from './Comments'
import { DueLabel, TaskSummary } from './TaskBits'
import TaskForm from './TaskForm'
import WaitingFor from '../questions/WaitingFor'
import { MAX_DEPTH, PRIORITY, STATUS, TASK_ID, abilities, byUrgency, formatEstimate, isOpen, progressOf } from './model'
import { StatusSelect, useSetStatus } from './useSetStatus'

const heading = 'text-lg font-extrabold'
const Fact = ({ label, children }) => <div className="min-w-0"><dt className="text-xs font-bold" style={{ color: 'var(--text-2)' }}>{label}</dt><dd className="break-words text-sm font-semibold" style={{ color: 'var(--text-1)' }}>{children}</dd></div>

function AskDate({ task, onSend, onClose }) {
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  return (
    <Sheet open onClose={onClose} title="Ask for a new date">
      <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); onSend({ to, reason }) }}>
        <p className="text-sm" style={{ color: 'var(--text-2)' }}>The deadline is {formatInvoiceDate(task.dueDate)}. It only changes when it is accepted.</p>
        <Field label="New date" htmlFor="ad-to"><Input id="ad-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} required /></Field>
        <Field label="Why" htmlFor="ad-why"><Textarea id="ad-why" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} required /></Field>
        <Button type="submit" size="lg" full disabled={!to || !reason.trim()}>Send</Button>
      </form>
    </Sheet>
  )
}

function Checklist({ items, editable, busy, onSave }) {
  const [text, setText] = useState('')
  const add = async (e) => {
    e.preventDefault()
    if (text.trim() && await onSave([...items, { id: crypto.randomUUID(), text: text.trim(), done: false }])) setText('')
  }
  if (!editable && !items.length) return null
  return (
    <Card as="section" className="flex flex-col gap-2">
      <h2 className={heading} style={{ color: 'var(--text-1)' }}>Checklist</h2>
      {items.map((c) => (
        <div key={c.id} className="flex items-center gap-2">
          <label className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-sm" style={{ color: c.done ? 'var(--text-2)' : 'var(--text-1)' }}>
            <input type="checkbox" className="h-5 w-5 shrink-0" checked={c.done} disabled={!editable || busy} onChange={() => onSave(items.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)))} />
            <span className={`min-w-0 break-words ${c.done ? 'line-through' : ''}`}>{c.text}</span>
          </label>
          {editable && <Button size="sm" variant="ghost" disabled={busy} aria-label={`Remove ${c.text}`} onClick={() => onSave(items.filter((x) => x.id !== c.id))}><X className="h-4 w-4" /></Button>}
        </div>
      ))}
      {editable && items.length < 50 && (
        <form onSubmit={add} className="flex gap-2"><Input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Add a small step" aria-label="New step" /><Button type="submit" variant="secondary" disabled={busy || !text.trim()}>Add</Button></form>
      )}
    </Card>
  )
}

function Parts({ project, task, who, all, nameOf, mayAdd, status }) {
  const { show } = useToast()
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const keyRef = useRef(null)
  const live = useLive(`parts:${project.id}:${task.id}:${who.uid}:${all}`, () => query(collection(db, 'projects', project.id, 'tasks'), ...(all ? [] : [where('visibleTo', 'array-contains', who.uid)]), where('trashed', '==', false), where('parentId', '==', task.id), limit(100)))
  const items = [...(live.data || [])].sort((a, b) => Number(b.open) - Number(a.open) || byUrgency(a, b))
  const add = async (e) => {
    e.preventDefault()
    setBusy(true)
    keyRef.current ||= crypto.randomUUID()
    try {
      await teamApi('POST', `/projects/${project.id}/tasks`, { fields: { title: title.trim() }, parentId: task.id }, { 'Idempotency-Key': keyRef.current })
      keyRef.current = null
      setTitle('')
    } catch (err) { show(err.message) }
    setBusy(false)
  }
  if (!mayAdd && !items.length) return null
  return (
    <Card as="section" className="flex flex-col gap-2">
      <h2 className={heading} style={{ color: 'var(--text-1)' }}>Parts</h2>
      {live.error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Parts could not be loaded.</p>}
      {items.length < task.subtaskCount && !live.loading && !live.error && <p className="text-sm" style={{ color: 'var(--text-2)' }}>Some parts belong to other people, so you don’t see them.</p>}
      {items.map((t) => {
        const allowed = project.trashed ? [] : abilities(who, t).statuses
        return (
          <div key={t.id} className="flex min-h-[56px] flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2" style={{ background: 'var(--input-bg)' }}>
            <TaskSummary projectId={project.id} prefix={project.taskPrefix} task={t} person={t.leadId ? nameOf(t.leadId) : ''} />
            {allowed.length ? <StatusSelect task={t} status={status.statusOf(t)} allowed={allowed} onChange={status.setStatus} style={{ width: 'auto', maxWidth: 'min(9.5rem, 34vw)', backgroundColor: 'var(--card-bg)' }} /> : <Badge color={STATUS[t.status].color}>{STATUS[t.status].label}</Badge>}
          </div>
        )
      })}
      {mayAdd && <form onSubmit={add} className="flex gap-2"><Input value={title} onChange={(e) => { setTitle(e.target.value); keyRef.current = null }} maxLength={200} placeholder="Add a part" aria-label="New part" readOnly={busy} /><Button type="submit" variant="secondary" disabled={busy || !title.trim()}>Add</Button></form>}
    </Card>
  )
}

function TaskHistory({ projectId, taskId, uid, own }) {
  const [open, setOpen] = useState(false)
  const live = useLive(open && `taskhistory:${projectId}:${taskId}:${uid}:${own}`, () => query(collection(db, 'projects', projectId, 'activity'), where('area', '==', 'tasks'), where('itemId', '==', taskId), ...(own ? [where('actorId', '==', uid)] : []), limit(50)))
  return (
    <Card as="section" className="flex flex-col gap-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`${heading} min-h-[44px] text-left`} style={{ color: 'var(--text-1)' }}>History {open ? '▴' : '▾'}</button>
      {open && own && <p className="text-sm" style={{ color: 'var(--text-2)' }}>You see the changes you made.</p>}
      {live.error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>History could not be loaded.</p>}
      {open && <ActivityList rows={live.data || []} hideName />}
    </Card>
  )
}

export default function TaskPage({ projectId, taskId }) {
  const router = useRouter()
  const { show } = useToast()
  const { project, me, uid, isSuper, people, nameOf, loading, failed } = useTeamProject(projectId)
  const live = useLive(project && TASK_ID.test(taskId) && `task:${projectId}:${taskId}:${uid}`, () => doc(db, 'projects', projectId, 'tasks', taskId))
  const [sheet, setSheet] = useState(null)
  const [sent, setSent] = useState(null)
  const status = useSetStatus(projectId)
  const back = `/dashboard/projects/${projectId}?tab=tasks`

  if (loading || (project && live.loading)) return <CardSkeleton />
  const task = live.data
  const who = { uid, me, isSuper }
  if (!project || !task || !abilities(who, task).see) {
    const broken = failed || live.error === 'failed'
    return <EmptyState icon={ListChecks} title={broken ? 'Could not load this task' : 'You can’t open this task'} description={broken ? 'Check your connection and try again.' : 'It was deleted, or it is not shared with you.'} action={<Link href={project ? back : '/dashboard/projects'}><Button>{project ? 'All tasks' : 'All projects'}</Button></Link>} />
  }
  const frozen = project.trashed || task.trashed
  const may = frozen ? { ...abilities(who, task), manage: false, content: false, statuses: [], priority: false, dates: false, askDate: false, take: false, comment: false } : abilities(who, task)
  // After a save, wait for the new version to arrive before the next one.
  const busy = sent === task.version
  const send = async (body, done) => {
    if (busy) return false
    setSent(task.version)
    try {
      const { same } = await teamApi('PATCH', `/projects/${projectId}/tasks/${taskId}`, { version: task.version, ...body })
      if (same) setSent(null)
      if (done) show(done)
      return true
    } catch (e) { setSent(null); show(e.message); return false }
  }
  const follow = async () => {
    try { await teamApi('PATCH', `/projects/${projectId}/tasks/${taskId}`, { follow: !task.followerIds.includes(uid) }) } catch (e) { show(e.message) }
  }
  const remove = async () => {
    if (!window.confirm(`Delete “${task.title}”${task.subtaskCount ? ' and its parts' : ''}? You can restore it from the trash for 30 days.`)) return
    try { await teamApi('DELETE', `/projects/${projectId}/tasks/${taskId}`, { version: task.version }); show('Task moved to the trash'); router.replace(back) } catch (e) { show(e.message) }
  }
  const canEdit = may.content || may.dates || may.priority
  const progress = progressOf(task)
  const shown = status.statusOf(task)
  const url = task.parentId ? `/dashboard/projects/${projectId}/tasks/${task.parentId}` : back

  return (
    <div className="space-y-5 pb-24">
      <Link href={url} className="inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold hover:underline" style={{ color: 'var(--text-2)' }}><ArrowLeft className="h-4 w-4" /> {task.parentId ? 'The task it is part of' : project.name}</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold tabular-nums" style={{ color: 'var(--text-2)' }}>{project.taskPrefix}-{task.number}</p>
          <h1 className="break-words text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-1)' }}>{task.title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {may.take && <Button disabled={busy} onClick={() => send({ take: true }, 'This task is yours')}>Take this task</Button>}
          {canEdit && <Button variant="secondary" onClick={() => setSheet('edit')}><Pencil className="h-4 w-4" /> Edit</Button>}
          {!frozen && <Button variant="ghost" onClick={follow}>{task.followerIds.includes(uid) ? 'Unfollow' : 'Follow'}</Button>}
          {may.remove && !frozen && <Button variant="ghost" onClick={remove} aria-label="Delete task"><Trash2 className="h-4 w-4" /></Button>}
          {may.remove && task.trashed && !project.trashed && <Button disabled={busy} onClick={() => send({ restore: true }, 'Task restored')}>Restore task</Button>}
        </div>
      </div>
      {task.trashed && <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>This task is in the trash.</p>}

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-4">
          {may.statuses.length ? <StatusSelect task={task} status={shown} allowed={may.statuses} onChange={status.setStatus} style={{ width: 'auto', minHeight: 44 }} /> : <Badge color={STATUS[shown].color}>{STATUS[shown].label}</Badge>}
          <div className="min-w-[140px] flex-1"><ProgressBar value={progress} /><p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--text-2)' }}>{progress}%{task.manualProgress !== null && isOpen(task.status) && ' · set by hand'}</p></div>
        </div>
        {task.reason && <p className="break-words text-sm" style={{ color: 'var(--text-1)' }}><strong style={{ color: STATUS[task.status].color }}>{STATUS[task.status].label}:</strong> {task.reason}</p>}
        {task.open && (isSuper || can(me, 'questions')) && <WaitingFor projectId={projectId} taskId={taskId} uid={uid} all={isSuper || me?.perms?.questions?.scope === 'all'} />}
        {task.dateRequest && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl p-3 text-sm" style={{ background: 'var(--input-bg)', color: 'var(--text-1)' }}>
            <p className="min-w-0 flex-1 break-words"><strong>{task.dateRequest.name}</strong> asks to move the deadline to <strong>{formatInvoiceDate(task.dateRequest.to)}</strong>: {task.dateRequest.reason}</p>
            {may.manage ? <><Button size="sm" disabled={busy} onClick={() => send({ answerDate: true })}>Accept</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => send({ answerDate: false })}>Refuse</Button></> : <Badge color="var(--warning)">Waiting for an answer</Badge>}
          </div>
        )}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Fact label="Responsible">{task.leadId ? nameOf(task.leadId) : 'Nobody'}</Fact>
          <Fact label="Reviewer">{task.reviewerId ? nameOf(task.reviewerId) : 'None'}</Fact>
          <Fact label="Deadline">{task.dueDate ? <DueLabel task={task} /> : 'Not set'}</Fact>
          <Fact label="Priority"><span style={{ color: PRIORITY[task.priority].color }}>{PRIORITY[task.priority].label}</span></Fact>
          {task.assigneeIds.length > 0 && <Fact label="Helpers">{task.assigneeIds.map(nameOf).join(', ')}</Fact>}
          {task.startDate && <Fact label="Start">{formatInvoiceDate(task.startDate)}</Fact>}
          {task.firstDueDate && task.firstDueDate !== task.dueDate && <Fact label="First deadline">{formatInvoiceDate(task.firstDueDate)}</Fact>}
          {task.estimateMin > 0 && <Fact label="Estimate">{formatEstimate(task.estimateMin)}</Fact>}
          <Fact label="Created by">{nameOf(task.createdBy)}</Fact>
          {task.completedAt && <Fact label="Finished">{formatInvoiceDate(task.completedAt.slice(0, 10))}</Fact>}
        </dl>
        {may.askDate && !task.dateRequest && <Button size="sm" variant="secondary" className="self-start" onClick={() => setSheet('date')}>Ask for a new date</Button>}
        {task.tags.length > 0 && <p className="flex flex-wrap gap-1">{task.tags.map((t) => <Badge key={t} color="var(--text-2)">{t}</Badge>)}</p>}
        {task.description && <p className="max-w-prose whitespace-pre-line break-words text-sm" style={{ color: 'var(--text-1)' }}>{task.description}</p>}
        {task.links.map((l, i) => <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center gap-2 break-all text-sm font-bold" style={{ color: 'var(--accent)' }}><ExternalLink className="h-4 w-4 shrink-0" aria-hidden /> {l.title || l.url}</a>)}
      </Card>

      <Parts project={project} task={task} who={who} all={isSuper || me?.perms?.tasks?.scope === 'all'} nameOf={nameOf} status={status}
        mayAdd={!frozen && task.open && task.ancestors.length < MAX_DEPTH && (isSuper || can(me, 'tasks', 'create'))} />
      <Checklist items={task.checklist} editable={may.content} busy={busy} onSave={(checklist) => send({ fields: { checklist } })} />
      <Comments projectId={projectId} task={task} uid={uid} may={may} people={people} />
      {(isSuper || can(me, 'history')) && <TaskHistory projectId={projectId} taskId={taskId} uid={uid} own={!isSuper && (me.perms.history.scope !== 'all' || me.perms.tasks.scope !== 'all')} />}

      {sheet === 'edit' && <TaskForm projectId={projectId} task={task} may={may} people={people} nameOf={nameOf} onClose={() => setSheet(null)} />}
      {sheet === 'date' && <AskDate task={task} onClose={() => setSheet(null)} onSend={async (askDate) => { if (await send({ askDate }, 'Sent')) setSheet(null) }} />}
      {status.sheet}
    </div>
  )
}
