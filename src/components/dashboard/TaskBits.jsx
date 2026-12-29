'use client'

/**
 * Task primitives shared by the dashboard card and the full tasks page, so the
 * two can never drift on validation, styling or what a "task" is.
 */

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, ExternalLink, FolderKanban, Pencil, Trash2 } from 'lucide-react'
import { TASK_PRIORITIES, useDashboardToday } from '../../context/DashboardTodayContext'
import { useGrowth } from '../../context/GrowthContext'
import { useWork } from '../../context/WorkContext'
import { todayKey, tomorrowKey } from '../../lib/growthMath'
import { Button, Field, Input, Select, Sheet, Textarea } from '../ui'

export const PRIORITY_META = {
  high: { label: 'High', color: '#ef4444' },
  normal: { label: 'Normal', color: 'var(--accent)' },
  low: { label: 'Low', color: '#64748b' },
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

export function isValidHttpUrl(str) {
  if (!str) return false
  try {
    const u = new URL(str)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

/** Human deadline label + urgency, used for colour and sorting hints. */
export function dueMeta(task) {
  if (!task.dueDate) return { label: 'No date', tone: 'muted' }
  const today = todayISO()
  if (task.completed) return { label: task.dueDate, tone: 'muted' }
  if (task.dueDate < today) {
    const days = Math.round((new Date(today) - new Date(task.dueDate)) / 86400000)
    return { label: days === 1 ? 'Overdue by 1 day' : `Overdue by ${days} days`, tone: 'overdue' }
  }
  if (task.dueDate === today) return { label: 'Due today', tone: 'today' }
  const days = Math.round((new Date(task.dueDate) - new Date(today)) / 86400000)
  if (days === 1) return { label: 'Due tomorrow', tone: 'soon' }
  if (days <= 7) return { label: `Due in ${days} days`, tone: 'soon' }
  return { label: task.dueDate, tone: 'muted' }
}

const TONE_COLOR = {
  overdue: '#ef4444',
  today: '#f59e0b',
  soon: 'var(--text-2)',
  muted: 'var(--text-3)',
}

/** Incomplete first, then by deadline, then by priority. */
export function sortTasks(tasks) {
  const rank = { high: 0, normal: 1, low: 2 }
  return [...tasks].sort((a, b) => {
    if (!!a.completed !== !!b.completed) return a.completed ? 1 : -1
    const ad = a.dueDate || '9999-12-31'
    const bd = b.dueDate || '9999-12-31'
    if (ad !== bd) return ad < bd ? -1 : 1
    return (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1)
  })
}

export function TaskRow({ task, onEdit, compact = false }) {
  const { toggleTask, deleteTask } = useDashboardToday()
  const { goals } = useGrowth()
  const { projects: workProjects } = useWork()
  const work = task.projectId ? workProjects.find((p) => p.id === task.projectId) : null
  const goal = task.projectId && !work ? goals.find((g) => g.id === task.projectId) : null
  const project = work
    ? { title: work.name, href: `/dashboard/projects/${work.id}` }
    : goal && { title: goal.title, href: `/dashboard/growth/projects/${goal.id}` }
  const due = dueMeta(task)
  const priority = PRIORITY_META[task.priority] || PRIORITY_META.normal

  return (
    <div className="item-row group flex items-start gap-2.5">
      <button
        type="button"
        onClick={() => toggleTask(task.id)}
        aria-label={task.completed ? `Mark ${task.title} not done` : `Mark ${task.title} done`}
        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded transition-all"
        style={{
          border: task.completed ? 'none' : '1.5px solid var(--input-border)',
          background: task.completed ? '#22c55e' : 'transparent',
        }}
      >
        {task.completed && <Check className="h-2.5 w-2.5 text-white" />}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {task.priority === 'high' && !task.completed && (
            <span
              aria-hidden
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: priority.color }}
            />
          )}
          <p
            className="truncate text-xs font-semibold"
            style={{
              color: 'var(--text-1)',
              textDecoration: task.completed ? 'line-through' : 'none',
              opacity: task.completed ? 0.5 : 1,
            }}
          >
            {task.title}
          </p>
        </div>
        {project && !compact && (
          <Link href={project.href} className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold hover:underline" style={{ color: 'var(--accent)' }}>
            <FolderKanban className="h-3 w-3" /> {project.title}
          </Link>
        )}

        <p
          className="mt-0.5 text-[10px] font-medium"
          style={{ color: TONE_COLOR[due.tone] }}
        >
          {due.label}
          {task.time ? ` · ${task.time}` : ''}
          {!compact && task.priority !== 'normal' ? ` · ${priority.label}` : ''}
        </p>

        {!compact && task.notes && (
          <p className="mt-1 text-[11px] leading-snug" style={{ color: 'var(--text-2)' }}>
            {task.notes}
          </p>
        )}

        {task.link && isValidHttpUrl(task.link) && (
          <a
            href={task.link}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium hover:underline"
            style={{ color: 'var(--accent)' }}
          >
            <ExternalLink className="h-2.5 w-2.5" /> Link
          </a>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <button
          type="button"
          onClick={() => onEdit(task)}
          aria-label={`Edit ${task.title}`}
          className="rounded-lg p-1"
          style={{ color: 'var(--text-2)' }}
        >
          <Pencil className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => deleteTask(task.id)}
          aria-label={`Delete ${task.title}`}
          className="rounded-lg p-1"
          style={{ color: '#ef4444' }}
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    </div>
  )
}

/**
 * Put a task into a day's Top 3.
 *
 * The plan entry stores the task id rather than a copy of its title, so the two
 * can't drift: renaming or ticking the task shows through in the plan, and the
 * plan is never left holding a task that was deleted.
 */
export function useAddTaskToPlan() {
  const { dailyPlan, setDailyPlan } = useGrowth()

  return (taskId, dateKey) => {
    const plan = dailyPlan[dateKey] || {}
    const current = [0, 1, 2].map((i) => {
      const raw = (plan.top3 || [])[i]
      return typeof raw === 'string' ? { text: raw, done: false } : raw || { text: '', done: false }
    })
    if (current.some((slot) => slot.taskId === taskId)) return { ok: true, already: true }
    const free = current.findIndex((slot) => !slot.taskId && !String(slot.text || '').trim())
    if (free === -1) return { ok: false, error: 'That day already has three priorities.' }
    current[free] = { text: '', done: false, taskId }
    setDailyPlan(dateKey, { top3: current })
    return { ok: true }
  }
}

/** Create/edit sheet. Pass `task` to edit, omit it to create. */
export function TaskFormSheet({ open, onClose, task, defaultDate, defaultProjectId }) {
  const { addTask, updateTask, deleteTask } = useDashboardToday()
  const { goals } = useGrowth()
  const { projects: allWork } = useWork()
  const projects = useMemo(() => goals.filter((g) => g.status !== 'done'), [goals])
  // Finished projects drop out of the list, except the one this task is already in.
  const workProjects = allWork.filter((p) => p.status !== 'done' || p.id === (task?.projectId || defaultProjectId))
  const [projectId, setProjectId] = useState('')
  const addToPlan = useAddTaskToPlan()
  const [planWhen, setPlanWhen] = useState('none')
  const editing = !!task

  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [time, setTime] = useState('')
  const [priority, setPriority] = useState('normal')
  const [notes, setNotes] = useState('')
  const [link, setLink] = useState('')
  const [error, setError] = useState('')

  // Refill whenever the sheet opens, so editing one task then another doesn't
  // show the previous task's values.
  useEffect(() => {
    if (!open) return
    setTitle(task?.title || '')
    setDueDate(task?.dueDate || defaultDate || todayISO())
    setTime(task?.time || '')
    setPriority(task?.priority || 'normal')
    setNotes(task?.notes || '')
    setLink(task?.link || '')
    setProjectId(task?.projectId || defaultProjectId || '')
    setPlanWhen('none')
    setError('')
  }, [open, task, defaultDate, defaultProjectId])

  const submit = (e) => {
    e.preventDefault()
    const payload = { title, dueDate, time, priority, notes, link, projectId: projectId || null }
    const res = editing ? updateTask(task.id, payload) : addTask(payload)
    if (!res.ok) {
      setError(res.error || 'Could not save.')
      return
    }
    if (planWhen !== 'none') {
      const id = editing ? task.id : res.task?.id
      const planned = id && addToPlan(id, planWhen === 'today' ? todayKey() : tomorrowKey())
      if (planned && !planned.ok) {
        setError(planned.error)
        return
      }
    }
    onClose()
  }

  const remove = () => {
    deleteTask(task.id)
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={editing ? 'Edit task' : 'New task'}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Field label="Task">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Send the invoice"
            required
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Deadline">
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {[
                { label: 'Today', value: todayISO() },
                { label: 'Tomorrow', value: tomorrowKey() },
                {
                  label: 'Next week',
                  value: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
                },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setDueDate(chip.value)}
                  className="rounded-lg px-2 py-1 text-[11px] font-bold"
                  style={{
                    background: dueDate === chip.value ? 'rgba(var(--accent-rgb),0.14)' : 'var(--input-bg)',
                    color: dueDate === chip.value ? 'var(--accent)' : 'var(--text-2)',
                    border: '1px solid var(--card-border)',
                  }}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Priority">
            <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_META[p].label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Remind me at" hint="Optional — leave empty for a deadline with no notification">
          <Input value={time} onChange={(e) => setTime(e.target.value)} placeholder="5:00 PM" />
        </Field>

        <Field
          label="Make it a priority"
          hint="Puts it in that day's Top 3 on the Daily plan, linked to this task"
        >
          <Select value={planWhen} onChange={(e) => setPlanWhen(e.target.value)}>
            <option value="none">Don&apos;t add to a plan</option>
            <option value="today">Top 3 — today</option>
            <option value="tomorrow">Top 3 — tomorrow</option>
          </Select>
        </Field>

        {projects.length + workProjects.length > 0 && (
          <Field label="Project" hint="Counts towards that project's progress">
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">No project</option>
              {workProjects.length > 0 && (
                <optgroup label="Client projects">
                  {workProjects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </optgroup>
              )}
              {projects.length > 0 && (
                <optgroup label="Growth goals">
                  {projects.map((g) => <option key={g.id} value={g.id}>{g.parentGoalId ? '— ' : ''}{g.title}</option>)}
                </optgroup>
              )}
            </Select>
          </Field>
        )}

        <Field label="Notes">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>

        <Field label="Link">
          <Input
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://..."
          />
        </Field>

        {error && (
          <p className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>
            {error}
          </p>
        )}

        <Button type="submit" size="lg" full>
          {editing ? 'Save changes' : 'Add task'}
        </Button>
        {editing && (
          <Button type="button" variant="danger" onClick={remove} full>
            <Trash2 className="h-4 w-4" /> Delete task
          </Button>
        )}
      </form>
    </Sheet>
  )
}

/** Counts used by both the card and the page header. */
export function useTaskCounts(tasks) {
  return useMemo(() => {
    const today = todayISO()
    const open = tasks.filter((t) => !t.completed)
    return {
      open: open.length,
      overdue: open.filter((t) => t.dueDate && t.dueDate < today).length,
      today: open.filter((t) => t.dueDate === today).length,
      done: tasks.length - open.length,
    }
  }, [tasks])
}
