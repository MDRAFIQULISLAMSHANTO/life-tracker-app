'use client'

import { useState } from 'react'
import Link from 'next/link'
import { SegmentedControl } from '../../components/ui'
import { todayKey } from '../../lib/growthMath'
import { formatInvoiceDate } from '../../lib/invoice'
import { useTeamProjects } from '../project/TeamProjectsContext'
import { useAuth } from '../../context/AuthContext'
import { STATUS, byUrgency } from './model'

/** Everything I have to do in client projects and team projects, in one list. Nothing is copied. */
export default function MyWork({ own }) {
  const { user } = useAuth()
  const { myTasks, myQuestions, tasksFailed } = useTeamProjects()
  const [tab, setTab] = useState(null)
  const today = todayKey()
  const week = new Date(Date.parse(today) + 7 * 86400000).toISOString().slice(0, 10)
  const uid = user?.uid
  const rows = [
    ...own.map((t) => ({ id: t.id, title: t.title, project: t.project.name, href: `/dashboard/projects/${t.projectId}`, dueDate: t.dueDate || '', priority: t.priority === 'high' ? 'high' : t.priority === 'low' ? 'low' : 'normal', number: 0 })),
    ...myTasks.filter((t) => t.leadId === uid || t.assigneeIds.includes(uid)).map((t) => ({ ...t, project: t.projectName, href: `/dashboard/projects/${t.projectId}/tasks/${t.id}`, note: t.status !== 'todo' && STATUS[t.status].label })),
  ].sort(byUrgency)
  // Waiting for me: questions, reviews, and dates I set that someone wants moved.
  const answer = [...myQuestions.map((q) => ({ id: q.id, projectId: q.projectId, title: q.text, project: q.projectName, href: `/dashboard/projects/${q.projectId}?tab=questions`, dueDate: q.dueDate, priority: 'normal', number: 0, note: 'Question for you' })),
    ...myTasks.filter((t) => (t.reviewerId === uid && t.status === 'review') || (t.dateRequest && t.dueBy === uid))
    .map((t) => ({ ...t, project: t.projectName, href: `/dashboard/projects/${t.projectId}/tasks/${t.id}`, note: t.dateRequest && t.dueBy === uid ? 'New date asked' : 'To review' }))].sort(byUrgency)
  const lists = {
    late: rows.filter((t) => t.dueDate && t.dueDate < today),
    today: rows.filter((t) => t.dueDate === today),
    week: rows.filter((t) => t.dueDate > today && t.dueDate <= week),
    later: rows.filter((t) => !t.dueDate || t.dueDate > week),
    answer,
  }
  const labels = { late: 'Late', today: 'Today', week: '7 days', later: 'Later', answer: 'Waiting for you' }
  const current = tab || Object.keys(lists).find((k) => lists[k].length) || 'today'
  return (
    <>
      <div className="-mx-1 overflow-x-auto px-1"><SegmentedControl size="sm" value={current} onChange={setTab} options={Object.keys(lists).filter((k) => k !== 'answer' || answer.length).map((k) => ({ value: k, label: `${labels[k]} ${lists[k].length || ''}` }))} /></div>
      {tasksFailed && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Some team tasks could not be loaded.</p>}
      {(lists[current] || []).length === 0 && <p className="text-sm" style={{ color: 'var(--text-2)' }}>Nothing here.</p>}
      {(lists[current] || []).slice(0, 30).map((t) => (
        <Link key={`${t.projectId || ''}${t.id}`} href={t.href} className="flex min-h-[48px] items-center gap-3 rounded-xl px-3 py-2.5 hover:opacity-90" style={{ background: 'var(--input-bg)' }}>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold" style={{ color: 'var(--text-1)' }}>{t.title}</span>
            <span className="block truncate text-xs" style={{ color: 'var(--text-2)' }}>{t.project}{t.note && ` · ${t.note}`}</span>
          </span>
          {t.dueDate && <span className="shrink-0 text-xs font-semibold" style={{ color: t.dueDate < today ? 'var(--danger)' : 'var(--text-2)' }}>{t.dueDate === today ? 'Today' : formatInvoiceDate(t.dueDate)}</span>}
        </Link>
      ))}
      {(lists[current] || []).length > 30 && <p className="text-sm" style={{ color: 'var(--text-2)' }}>and {lists[current].length - 30} more</p>}
    </>
  )
}
