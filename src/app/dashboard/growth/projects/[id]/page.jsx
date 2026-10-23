'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, Calendar, Check, CheckCircle2, ChevronRight, FolderKanban, Link2, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useAuth } from '../../../../../context/AuthContext'
import { useGrowth } from '../../../../../context/GrowthContext'
import { useDashboardToday } from '../../../../../context/DashboardTodayContext'
import { goalPacing, goalProgress, todayKey } from '../../../../../lib/growthMath'
import { projectStats } from '../../../../../lib/progress'
import { Badge, Button, Card, EmptyState, Input, ProgressBar, ProgressRing, Select } from '../../../../../components/ui'
import { GoalFormSheet, MilestoneList, useFinanceLinkValue } from '../../../../../components/growth/GoalBits'
import { HabitFormSheet, HabitRow } from '../../../../../components/growth/HabitBits'

function fmt(iso) {
  if (!iso) return ''
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

function Section({ title, count, action, children }) {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold" style={{ color: 'var(--text-1)' }}>
          {title}{count !== undefined && <span className="ml-1.5 text-xs font-bold" style={{ color: 'var(--text-3)' }}>{count}</span>}
        </h2>
        {action}
      </div>
      {children}
    </Card>
  )
}

/** Tasks that belong to this project — add, tick, remove, right here. */
function ProjectTasks({ projectId, tasks }) {
  const { addTask, toggleTask, deleteTask } = useDashboardToday()
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const today = todayKey()
  const open = tasks.filter((t) => !t.completed).sort((a, b) => String(a.dueDate || '9').localeCompare(String(b.dueDate || '9')))
  const done = tasks.filter((t) => t.completed)
  const add = (e) => {
    e.preventDefault()
    if (!title.trim()) return
    addTask({ title, dueDate: due || today, projectId })
    setTitle('')
    setDue('')
  }
  const Row = ({ t }) => (
    <div className="flex items-center gap-3 rounded-xl px-3 py-2" style={{ background: 'var(--input-bg)' }}>
      <button type="button" onClick={() => toggleTask(t.id)} aria-label={t.completed ? 'Mark not done' : 'Mark done'}
        className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
        style={{ border: `2px solid ${t.completed ? 'var(--success)' : 'var(--input-border)'}`, background: t.completed ? 'var(--success)' : 'transparent' }}>
        {t.completed && <Check className="w-3 h-3 text-white" />}
      </button>
      <span className="flex-1 min-w-0 text-sm truncate" style={{ color: t.completed ? 'var(--text-3)' : 'var(--text-1)', textDecoration: t.completed ? 'line-through' : 'none' }}>{t.title}</span>
      {t.dueDate && !t.completed && (
        <span className="text-[11px] font-semibold shrink-0" style={{ color: t.dueDate < today ? 'var(--danger)' : 'var(--text-3)' }}>
          {t.dueDate < today ? 'late · ' : ''}{fmt(t.dueDate)}
        </span>
      )}
      <button type="button" onClick={() => deleteTask(t.id)} className="p-1 shrink-0 opacity-50 hover:opacity-100" aria-label="Delete task" style={{ color: 'var(--text-3)' }}>
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  )
  return (
    <>
      <form onSubmit={add} className="flex gap-2">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task…" aria-label="New task" />
        <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" style={{ maxWidth: 150 }} />
        <Button type="submit" disabled={!title.trim()} aria-label="Add task"><Plus className="w-4 h-4" /></Button>
      </form>
      {open.length === 0 && done.length === 0 && <p className="text-sm" style={{ color: 'var(--text-3)' }}>No tasks yet. Break the next step into something you can do today.</p>}
      <div className="flex flex-col gap-1.5">{open.map((t) => <Row key={t.id} t={t} />)}</div>
      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs font-bold" style={{ color: 'var(--text-3)' }}>{done.length} done</summary>
          <div className="mt-2 flex flex-col gap-1.5">{done.map((t) => <Row key={t.id} t={t} />)}</div>
        </details>
      )}
    </>
  )
}

export default function ProjectPage() {
  const { id } = useParams()
  const { user, loading } = useAuth()
  const { goals, activeHabits, upsertGoal, deleteGoal } = useGrowth()
  const { tasks } = useDashboardToday()
  const financeValue = useFinanceLinkValue()
  const [editing, setEditing] = useState(false)
  const [subSheet, setSubSheet] = useState(false)
  const [habitSheet, setHabitSheet] = useState(false)
  const [editingHabit, setEditingHabit] = useState(null)
  const [linkPick, setLinkPick] = useState('')
  const [current, setCurrent] = useState('')

  const goal = goals.find((g) => g.id === id)
  const stats = useMemo(() => (goal ? projectStats(goal, { goals, tasks, financeValue }) : null), [goal, goals, tasks, financeValue])

  if (loading || !user) return null
  if (!goal || !stats) {
    return (
      <EmptyState icon={FolderKanban} title="Project not found" description="It may have been deleted."
        action={<Link href="/dashboard/growth"><Button>Back to Growth</Button></Link>} />
    )
  }

  const parent = goal.parentGoalId ? goals.find((g) => g.id === goal.parentGoalId) : null
  const children = goals.filter((g) => g.parentGoalId === goal.id)
  const linked = activeHabits.filter((h) => (goal.linkedHabitIds || []).includes(h.id))
  const linkable = activeHabits.filter((h) => !(goal.linkedHabitIds || []).includes(h.id))
  const ownTasks = tasks.filter((t) => t.projectId === goal.id)
  const childTaskCount = stats.tasks.length - ownTasks.length
  const done = goal.status === 'done'
  const pacing = goal.kind !== 'milestone' ? goalPacing(goal, stats.own) : null

  const setStatus = (status) => upsertGoal({ ...goal, status })
  const linkHabit = (hid) => { if (hid) upsertGoal({ ...goal, linkedHabitIds: [...(goal.linkedHabitIds || []), hid] }); setLinkPick('') }
  const unlinkHabit = (hid) => upsertGoal({ ...goal, linkedHabitIds: (goal.linkedHabitIds || []).filter((x) => x !== hid) })
  const saveCurrent = (e) => {
    e.preventDefault()
    const n = Number(current)
    if (!Number.isFinite(n)) return
    upsertGoal({ ...goal, current: n })
    setCurrent('')
  }
  const remove = () => {
    if (!window.confirm(`Delete "${goal.title}"? Its sub-goals become separate projects; its tasks stay in Tasks.`)) return
    deleteGoal(goal.id)
    window.history.back()
  }

  return (
    <div className="space-y-5 pb-24">
      {/* Breadcrumb, Odoo-style */}
      <nav className="flex items-center gap-1.5 text-sm font-semibold flex-wrap" style={{ color: 'var(--text-2)' }}>
        <Link href="/dashboard/growth" className="inline-flex items-center gap-1 hover:underline"><ArrowLeft className="w-4 h-4" /> Growth</Link>
        {parent && (
          <>
            <ChevronRight className="w-3.5 h-3.5 opacity-50" />
            <Link href={`/dashboard/growth/projects/${parent.id}`} className="hover:underline truncate max-w-[50vw]">{parent.title}</Link>
          </>
        )}
      </nav>

      {/* Header */}
      <Card className="flex flex-col sm:flex-row gap-5 sm:items-center">
        <ProgressRing value={stats.pct} size={84} stroke={8} color={done ? 'var(--success)' : 'var(--accent)'} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            {goal.category && <Badge color="var(--text-2)">{goal.category}</Badge>}
            {done ? <Badge color="var(--success)"><CheckCircle2 className="w-3 h-3" /> Done</Badge> : <Badge>In progress</Badge>}
            {goal.dueDate && <Badge color={!done && goal.dueDate < todayKey() ? 'var(--danger)' : 'var(--text-2)'}><Calendar className="w-3 h-3" /> {fmt(goal.dueDate)}</Badge>}
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-1)' }}>{goal.title}</h1>
          {goal.why && <p className="mt-1 text-sm" style={{ color: 'var(--text-2)' }}>{goal.why}</p>}
          <p className="mt-2 text-xs" style={{ color: 'var(--text-3)' }}>
            {[stats.milestonesTotal && `${stats.milestonesDone}/${stats.milestonesTotal} milestones`, children.length && `${children.length} sub-goals`,
              stats.tasks.length && `${stats.doneTasks}/${stats.tasks.length} tasks`, linked.length && `${linked.length} habits`].filter(Boolean).join(' · ') || 'Add milestones, tasks or habits to track progress'}
          </p>
        </div>
        <div className="flex sm:flex-col gap-2">
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}><Pencil className="w-3.5 h-3.5" /> Edit</Button>
          {done
            ? <Button size="sm" variant="secondary" onClick={() => setStatus('active')}><RotateCcw className="w-3.5 h-3.5" /> Reopen</Button>
            : <Button size="sm" onClick={() => setStatus('done')}><Check className="w-3.5 h-3.5" /> Mark done</Button>}
          <Button size="sm" variant="ghost" onClick={remove} aria-label="Delete project"><Trash2 className="w-3.5 h-3.5" /></Button>
        </div>
      </Card>

      {/* Numeric target */}
      {goal.kind !== 'milestone' && Number(goal.target) > 0 && (
        <Section title="Target">
          <div className="flex items-end justify-between gap-3">
            <p className="text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>
              {stats.own.current.toLocaleString()} <span className="text-sm font-bold" style={{ color: 'var(--text-3)' }}>/ {stats.own.target.toLocaleString()} {goal.unit}</span>
            </p>
            <span className="text-sm font-bold" style={{ color: 'var(--text-2)' }}>{stats.own.pct}%</span>
          </div>
          <ProgressBar value={stats.own.pct} />
          {pacing && !pacing.overdue && pacing.perMonth > 0 && (
            <p className="text-xs" style={{ color: 'var(--text-2)' }}>{pacing.daysLeft} days left · about {pacing.perMonth.toLocaleString()} {goal.unit} a month to land it.</p>
          )}
          {!goal.financeLink && (
            <form onSubmit={saveCurrent} className="flex gap-2">
              <Input type="number" inputMode="decimal" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder={`Update progress (now ${stats.own.current})`} />
              <Button type="submit" disabled={current === ''}>Update</Button>
            </form>
          )}
        </Section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5">
        <Section title="Tasks" count={ownTasks.length || undefined}
          action={childTaskCount > 0 ? <span className="text-[11px]" style={{ color: 'var(--text-3)' }}>+{childTaskCount} in sub-goals</span> : null}>
          <ProjectTasks projectId={goal.id} tasks={ownTasks} />
        </Section>

        <Section title="Milestones" count={stats.milestonesTotal || undefined}>
          <MilestoneList goal={goal} />
        </Section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5">
        <Section title="Sub-goals" count={children.length || undefined}
          action={<Button size="sm" variant="secondary" onClick={() => setSubSheet(true)}><Plus className="w-3.5 h-3.5" /> Add</Button>}>
          {children.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--text-3)' }}>Split a big project into parts — each opens like this page.</p>
          ) : children.map((c) => {
            const p = goalProgress(c, { financeValue: c.financeLink ? financeValue(c.financeLink) : undefined })
            const pct = c.status === 'done' ? 100 : p.pct
            return (
              <Link key={c.id} href={`/dashboard/growth/projects/${c.id}`} className="rounded-xl px-3 py-2.5 block hover:opacity-90" style={{ background: 'var(--input-bg)' }}>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-sm font-bold truncate" style={{ color: 'var(--text-1)' }}>{c.title}</span>
                  <span className="text-xs font-bold tabular-nums shrink-0" style={{ color: pct === 100 ? 'var(--success)' : 'var(--text-2)' }}>{pct}%</span>
                </div>
                <ProgressBar value={pct} height={5} color={pct === 100 ? 'var(--success)' : 'var(--accent)'} />
              </Link>
            )
          })}
        </Section>

        <Section title="Habits" count={linked.length || undefined}
          action={<button type="button" onClick={() => setHabitSheet(true)} className="text-xs font-bold" style={{ color: 'var(--accent)' }}>+ New habit</button>}>
          {linked.length === 0 && <p className="text-sm" style={{ color: 'var(--text-3)' }}>Link the daily habits that move this forward.</p>}
          {linked.map((h) => (
            <div key={h.id} className="flex items-center gap-2">
              <div className="flex-1 min-w-0"><HabitRow habit={h} onEdit={setEditingHabit} /></div>
              <button type="button" onClick={() => unlinkHabit(h.id)} className="p-1.5 opacity-50 hover:opacity-100" aria-label={`Unlink ${h.name}`} style={{ color: 'var(--text-3)' }}><X className="w-4 h-4" /></button>
            </div>
          ))}
          {linkable.length > 0 && (
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 shrink-0" style={{ color: 'var(--text-3)' }} />
              <Select value={linkPick} onChange={(e) => linkHabit(e.target.value)} aria-label="Link an existing habit">
                <option value="">Link an existing habit…</option>
                {linkable.map((h) => <option key={h.id} value={h.id}>{h.emoji} {h.name}</option>)}
              </Select>
            </div>
          )}
        </Section>
      </div>

      {editing && <GoalFormSheet open goal={goal} onClose={() => setEditing(false)} />}
      {subSheet && <GoalFormSheet open parentGoalId={goal.id} defaultCategory={goal.category} onClose={() => setSubSheet(false)} />}
      <HabitFormSheet key={editingHabit?.id || 'new'} open={habitSheet || !!editingHabit} habit={editingHabit}
        onClose={() => { setHabitSheet(false); setEditingHabit(null) }} />
    </div>
  )
}
