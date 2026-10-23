'use client'

import { Suspense, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  BookOpen, CalendarCheck, ChevronRight, ClipboardList, Flame, FolderKanban, ListChecks, Moon, Plus,
  Repeat, Search, Sparkles, Target, TrendingUp,
} from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useContent } from '../../../context/ContentContext'
import { useGrowth } from '../../../context/GrowthContext'
import { useDashboardToday } from '../../../context/DashboardTodayContext'
import { isOwner } from '../../../lib/owner'
import { currentStreak, dayCompletion, formatDayLabel, isHabitDue, todayKey } from '../../../lib/growthMath'
import { projectStats } from '../../../lib/progress'
import { Button, Card, EmptyState, Input, PageHeader, ProgressBar, ProgressRing, SegmentedControl } from '../../../components/ui'
import { HabitFormSheet, HabitRow } from '../../../components/growth/HabitBits'
import { GoalFormSheet, useFinanceLinkValue } from '../../../components/growth/GoalBits'
import { DailyReviewForm, RoutineBlocks, TriggerLogList, TriggerLogSheet, WeeklyReviewSheet } from '../../../components/growth/DayBits'

const UNCATEGORISED = 'General'
const TABS = [
  { value: 'projects', label: 'Projects' },
  { value: 'today', label: 'Today' },
  { value: 'playbook', label: 'Playbook' },
]

function fmtDue(iso) {
  if (!iso) return null
  const d = new Date(`${iso}T00:00:00`)
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/** One Odoo-style kanban card: title, progress, what's inside, what's late. */
function ProjectCard({ goal, stats }) {
  const done = goal.status === 'done'
  return (
    <Link href={`/dashboard/growth/projects/${goal.id}`}
      className="group block rounded-2xl p-4 transition-all hover:-translate-y-0.5 active:scale-[0.99]"
      style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)', boxShadow: 'var(--card-shadow)' }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-extrabold leading-snug" style={{ color: 'var(--text-1)' }}>{goal.title}</p>
          {goal.why && <p className="mt-0.5 text-xs line-clamp-2" style={{ color: 'var(--text-3)' }}>{goal.why}</p>}
        </div>
        <span className="text-lg font-extrabold tabular-nums shrink-0" style={{ color: done ? 'var(--success)' : 'var(--text-1)' }}>{stats.pct}%</span>
      </div>
      <div className="mt-3"><ProgressBar value={stats.pct} height={6} color={done ? 'var(--success)' : 'var(--accent)'} /></div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold" style={{ color: 'var(--text-2)' }}>
        {stats.milestonesTotal > 0 && <span>{stats.milestonesDone}/{stats.milestonesTotal} milestones</span>}
        {stats.subs.length > 0 && <span>{stats.subs.length} sub-goal{stats.subs.length === 1 ? '' : 's'}</span>}
        {stats.tasks.length > 0 && <span>{stats.openTasks} open task{stats.openTasks === 1 ? '' : 's'}</span>}
        {stats.overdueTasks > 0 && <span style={{ color: 'var(--danger)' }}>{stats.overdueTasks} overdue</span>}
        {goal.dueDate && <span>due {fmtDue(goal.dueDate)}</span>}
        {!stats.milestonesTotal && !stats.subs.length && !stats.tasks.length && <span style={{ color: 'var(--text-3)' }}>Empty — open to add steps</span>}
        <ChevronRight className="ml-auto w-4 h-4 opacity-40 group-hover:opacity-100 transition-opacity" />
      </div>
    </Link>
  )
}

function ProjectsTab({ onNew }) {
  const { goals } = useGrowth()
  const { tasks } = useDashboardToday()
  const financeValue = useFinanceLinkValue()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('active')

  const projects = useMemo(() => goals
    .filter((g) => !g.parentGoalId)
    .map((g) => ({ goal: g, stats: projectStats(g, { goals, tasks, financeValue }) })), [goals, tasks, financeValue])

  const visible = projects.filter(({ goal }) =>
    (status === 'all' || (status === 'done' ? goal.status === 'done' : goal.status !== 'done')) &&
    (!q.trim() || `${goal.title} ${goal.category || ''} ${goal.why || ''}`.toLowerCase().includes(q.trim().toLowerCase())))

  const groups = useMemo(() => {
    const m = new Map()
    visible.forEach((p) => {
      const k = (p.goal.category || '').trim() || UNCATEGORISED
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(p)
    })
    return [...m.entries()].sort((a, b) => (a[0] === UNCATEGORISED) - (b[0] === UNCATEGORISED) || a[0].localeCompare(b[0]))
  }, [visible])

  const counts = { active: projects.filter((p) => p.goal.status !== 'done').length, done: projects.filter((p) => p.goal.status === 'done').length }

  if (!projects.length) {
    return (
      <EmptyState icon={FolderKanban} title="No projects yet"
        description="A project is anything you're working towards — learn Odoo, get certified, save for a laptop. Add steps, tasks and habits inside it and Livio tracks the progress."
        action={<Button onClick={() => onNew()}><Plus className="w-4 h-4" /> New project</Button>} />
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--text-3)' }} />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects…" style={{ paddingLeft: '2.25rem' }} aria-label="Search projects" />
        </div>
        <SegmentedControl size="sm" value={status} onChange={setStatus}
          options={[{ value: 'active', label: `Active ${counts.active}` }, { value: 'done', label: `Done ${counts.done}` }, { value: 'all', label: 'All' }]} />
      </div>
      {groups.length === 0 && <p className="text-sm" style={{ color: 'var(--text-3)' }}>Nothing matches.</p>}
      {groups.map(([group, items]) => (
        <section key={group}>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-3)' }}>{group} · {items.length}</p>
            <button type="button" onClick={() => onNew(group === UNCATEGORISED ? '' : group)} className="text-xs font-bold flex items-center gap-1" style={{ color: 'var(--accent)' }}>
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {items.map(({ goal, stats }) => <ProjectCard key={goal.id} goal={goal} stats={stats} />)}
          </div>
        </section>
      ))}
    </div>
  )
}

function TodayTab({ onEditHabit, onNewHabit, onTrigger }) {
  const { activeHabits, habitLog } = useGrowth()
  const today = todayKey()
  const dueToday = useMemo(() => activeHabits.filter((h) => isHabitDue(h, today)), [activeHabits, today])
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold" style={{ color: 'var(--text-1)' }}>Today’s habits</h2>
            <div className="flex gap-3">
              <button type="button" onClick={onNewHabit} className="text-xs font-bold" style={{ color: 'var(--accent)' }}>+ Habit</button>
              <Link href="/dashboard/habits" className="text-xs font-bold" style={{ color: 'var(--accent)' }}>All habits →</Link>
            </div>
          </div>
          {dueToday.length === 0
            ? <p className="text-sm" style={{ color: 'var(--text-3)' }}>{activeHabits.length ? 'Nothing scheduled today. Enjoy the rest day.' : 'No habits yet — add the few things you want to do daily.'}</p>
            : <div className="flex flex-col gap-2">{dueToday.map((h) => <HabitRow key={h.id} habit={h} onEdit={onEditHabit} />)}</div>}
        </Card>
        <RoutineBlocks dateKey={today} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
        <DailyReviewForm dateKey={today} />
        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold" style={{ color: 'var(--text-1)' }}>Trigger log</h2>
            <Button variant="ghost" size="sm" onClick={onTrigger}>Add</Button>
          </div>
          <TriggerLogList />
        </Card>
      </div>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Moon className="h-5 w-5" style={{ color: 'var(--accent)' }} />
          <div>
            <p className="text-sm font-extrabold" style={{ color: 'var(--text-1)' }}>Plan tomorrow before you sleep</p>
            <p className="text-xs" style={{ color: 'var(--text-2)' }}>Three priorities, one focus behaviour, one first action.</p>
          </div>
        </div>
        <Link href="/dashboard/plan"><Button size="sm">Open the ritual</Button></Link>
      </Card>
    </div>
  )
}

function PlaybookTab() {
  const { user } = useAuth()
  const { pageGroups: referenceGroups } = useContent()
  const { seededWith } = useGrowth()
  if (!referenceGroups.length && seededWith !== 'owner-v1') {
    return <EmptyState icon={BookOpen} title="No playbook pages yet" description="Reference pages you study from appear here." />
  }
  return (
    <div className="space-y-4">
      {referenceGroups.length > 0 && (
        <Card className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-base font-extrabold" style={{ color: 'var(--text-1)' }}>The playbook</h2>
            {isOwner(user) && <Link href="/dashboard/admin/library" className="ml-auto text-xs font-bold" style={{ color: 'var(--accent)' }}>Edit library →</Link>}
          </div>
          {referenceGroups.map(([group, items]) => (
            <div key={group}>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-3)' }}>{group}</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((r) => (
                  <Link key={r.slug} href={`/dashboard/growth/${r.slug}`}
                    className="flex items-center gap-3 rounded-2xl px-3.5 py-3 transition-transform active:scale-[0.98]"
                    style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
                    <span className="text-xl" aria-hidden>{r.icon}</span>
                    <span className="text-sm font-bold" style={{ color: 'var(--text-1)' }}>{r.title}</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </Card>
      )}
      {seededWith === 'owner-v1' && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold" style={{ color: 'var(--text-1)' }}>Learning tracks</h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--text-2)' }}>Odoo, ERPNext, project management, documentation, soft skills, certifications.</p>
          </div>
          <Link href="/dashboard/goals"><Button variant="secondary" size="sm"><TrendingUp className="h-4 w-4" /> Open tracks</Button></Link>
        </Card>
      )}
    </div>
  )
}

// useSearchParams needs a Suspense boundary on a statically rendered route.
export default function GrowthPage() {
  return <Suspense fallback={null}><Growth /></Suspense>
}

function Growth() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const params = useSearchParams()
  const { activeHabits, habitLog, goals } = useGrowth()
  const { tasks } = useDashboardToday()
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'projects'
  const setTab = (v) => router.replace(v === 'projects' ? '/dashboard/growth' : `/dashboard/growth?tab=${v}`, { scroll: false })

  const [editingHabit, setEditingHabit] = useState(null)
  const [habitSheet, setHabitSheet] = useState(false)
  const [triggerSheet, setTriggerSheet] = useState(false)
  const [weeklySheet, setWeeklySheet] = useState(false)
  const [newProject, setNewProject] = useState(null) // null | { category }

  const today = todayKey()
  const completion = useMemo(() => dayCompletion(activeHabits, habitLog, today), [activeHabits, habitLog, today])
  const bestStreak = useMemo(() => {
    let best = { name: '', streak: 0 }
    activeHabits.forEach((h) => {
      const { streak } = currentStreak(h, habitLog, today)
      if (streak > best.streak) best = { name: h.name, streak }
    })
    return best
  }, [activeHabits, habitLog, today])
  const openTasks = tasks.filter((t) => !t.completed)
  const dueToday = openTasks.filter((t) => t.dueDate && t.dueDate <= today).length
  const activeProjects = goals.filter((g) => !g.parentGoalId && g.status !== 'done').length

  if (loading || !user) return null

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Growth"
        subtitle={formatDayLabel(today)}
        icon={Sparkles}
        actions={
          <>
            <Button size="sm" onClick={() => setNewProject({ category: '' })}><Plus className="h-4 w-4" /> Project</Button>
            <Button variant="secondary" size="sm" onClick={() => setHabitSheet(true)}><Repeat className="h-4 w-4" /> Habit</Button>
            <Button variant="secondary" size="sm" onClick={() => setTriggerSheet(true)}><ClipboardList className="h-4 w-4" /> Trigger</Button>
            <Button variant="secondary" size="sm" onClick={() => setWeeklySheet(true)}><CalendarCheck className="h-4 w-4" /> Weekly review</Button>
          </>
        }
      />

      {/* At a glance — each tile opens what it counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button type="button" onClick={() => setTab('today')} className="glass-card !p-4 flex items-center gap-3 text-left">
          <ProgressRing value={completion.pct} size={48} stroke={5} />
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-3)' }}>Habits today</p>
            <p className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>{completion.done}/{completion.total}</p>
          </div>
        </button>
        <Link href="/dashboard/habits" className="glass-card !p-4 block">
          <p className="text-[10px] font-bold uppercase tracking-widest flex items-center gap-1" style={{ color: 'var(--text-3)' }}><Flame className="w-3 h-3" /> Best streak</p>
          <p className="text-base font-extrabold" style={{ color: 'var(--text-1)' }}>{bestStreak.streak ? `${bestStreak.streak} days` : '—'}</p>
          <p className="text-xs truncate" style={{ color: 'var(--text-2)' }}>{bestStreak.name || 'Tick a habit to start'}</p>
        </Link>
        <Link href="/dashboard/tasks" className="glass-card !p-4 block">
          <p className="text-[10px] font-bold uppercase tracking-widest flex items-center gap-1" style={{ color: 'var(--text-3)' }}><ListChecks className="w-3 h-3" /> Tasks</p>
          <p className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>{openTasks.length} open</p>
          <p className="text-xs" style={{ color: dueToday ? 'var(--warning)' : 'var(--text-2)' }}>{dueToday ? `${dueToday} due today or late` : 'Nothing due today'}</p>
        </Link>
        <button type="button" onClick={() => setTab('projects')} className="glass-card !p-4 text-left">
          <p className="text-[10px] font-bold uppercase tracking-widest flex items-center gap-1" style={{ color: 'var(--text-3)' }}><Target className="w-3 h-3" /> Projects</p>
          <p className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>{activeProjects} active</p>
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>Tap a card to open it</p>
        </button>
      </div>

      <SegmentedControl value={tab} onChange={setTab} options={TABS} />

      {tab === 'projects' && <ProjectsTab onNew={(category = '') => setNewProject({ category })} />}
      {tab === 'today' && <TodayTab onEditHabit={setEditingHabit} onNewHabit={() => setHabitSheet(true)} onTrigger={() => setTriggerSheet(true)} />}
      {tab === 'playbook' && <PlaybookTab />}

      <HabitFormSheet key={editingHabit?.id || 'new'} open={habitSheet || !!editingHabit} habit={editingHabit}
        onClose={() => { setHabitSheet(false); setEditingHabit(null) }} />
      {newProject && <GoalFormSheet open defaultCategory={newProject.category} onClose={() => setNewProject(null)} />}
      <TriggerLogSheet open={triggerSheet} onClose={() => setTriggerSheet(false)} />
      <WeeklyReviewSheet open={weeklySheet} onClose={() => setWeeklySheet(false)} />
    </div>
  )
}
