'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { ChevronRight, ListChecks, Repeat, Target, Wallet } from 'lucide-react'
import { useGrowth } from '../../context/GrowthContext'
import { useDashboardToday } from '../../context/DashboardTodayContext'
import { lifeSnapshot } from '../../lib/progress'
import { useFinanceLinkValue } from '../growth/GoalBits'
import { ProgressBar, ProgressRing } from '../ui'

function Tile({ href, icon: Icon, label, children }) {
  return (
    <Link href={href} className="glass-card !p-4 flex flex-col gap-2 transition-transform hover:-translate-y-0.5 active:scale-[0.99]">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5" style={{ color: 'var(--text-3)' }}>
          <Icon className="w-3.5 h-3.5" /> {label}
        </span>
        <ChevronRight className="w-4 h-4 opacity-40" style={{ color: 'var(--text-3)' }} />
      </div>
      {children}
    </Link>
  )
}

/**
 * The whole of life on one row — habits, tasks, goals and savings — each
 * tile opening the page it summarises.
 */
export default function LifeProgress({ savingsRate = 0, monthName = 'This month' }) {
  const { activeHabits, habitLog, goals } = useGrowth()
  const { tasks } = useDashboardToday()
  const financeValue = useFinanceLinkValue()
  const snap = useMemo(
    () => lifeSnapshot({ goals, tasks, habits: activeHabits, habitLog, financeValue }),
    [goals, tasks, activeHabits, habitLog, financeValue]
  )
  const { habitsToday, tasksDueToday, tasksOverdue, projects } = snap

  return (
    <section aria-label="My progress">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-extrabold uppercase tracking-wide" style={{ color: 'var(--text-3)' }}>My progress</h2>
        <Link href="/dashboard/growth" className="text-xs font-bold" style={{ color: 'var(--accent)' }}>Growth →</Link>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile href="/dashboard/growth?tab=today" icon={Repeat} label="Habits">
          <div className="flex items-center gap-3">
            <ProgressRing value={habitsToday.pct} size={46} stroke={5} />
            <div className="min-w-0">
              <p className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>
                {habitsToday.total ? `${habitsToday.done}/${habitsToday.total}` : '—'}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--text-2)' }}>{snap.habitsWeekPct}% this week</p>
            </div>
          </div>
        </Tile>

        <Tile href={tasksOverdue.length ? '/dashboard/tasks?filter=overdue' : '/dashboard/tasks'} icon={ListChecks} label="Tasks">
          <p className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>
            {tasksDueToday.length} due today
          </p>
          <p className="text-[11px] truncate" style={{ color: tasksOverdue.length ? 'var(--danger)' : 'var(--text-2)' }}>
            {tasksOverdue.length ? `${tasksOverdue.length} overdue` : tasksDueToday[0]?.title || 'All clear'}
          </p>
        </Tile>

        <Tile href="/dashboard/growth" icon={Target} label="Goals">
          {projects.length ? (
            <>
              <p className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>{snap.avgProject}% avg</p>
              <div className="flex flex-col gap-1.5">
                {projects.slice(0, 2).map((p) => (
                  <div key={p.goal.id}>
                    <div className="flex justify-between gap-2 text-[11px]" style={{ color: 'var(--text-2)' }}>
                      <span className="truncate">{p.goal.title}</span><span className="tabular-nums shrink-0">{p.pct}%</span>
                    </div>
                    <ProgressBar value={p.pct} height={4} />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-[11px]" style={{ color: 'var(--text-2)' }}>Add a goal to track it here</p>
          )}
        </Tile>

        <Tile href="/dashboard/money" icon={Wallet} label="Savings">
          <p className="text-base font-extrabold tabular-nums" style={{ color: savingsRate >= 20 ? 'var(--success)' : savingsRate < 0 ? 'var(--danger)' : 'var(--text-1)' }}>
            {Math.round(savingsRate)}% saved
          </p>
          <p className="text-[11px]" style={{ color: 'var(--text-2)' }}>{monthName}</p>
        </Tile>
      </div>
    </section>
  )
}
