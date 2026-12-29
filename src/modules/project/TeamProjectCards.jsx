'use client'

import Link from 'next/link'
import { MessageCircleQuestion } from 'lucide-react'
import { Badge, ProgressBar } from '../../components/ui'
import { todayKey } from '../../lib/growthMath'
import { formatInvoiceDate } from '../../lib/invoice'
import { projectProgress } from '../tasks/model'
import { projectColors } from './colors'
import { TEAM_STATUS, eraseDate } from './fields'
import { useTeamProjects } from './TeamProjectsContext'

export default function TeamProjectCard({ project: p }) {
  const colors = projectColors(useTeamProjects().projects)
  const late = p.status !== 'done' && p.dueDate && p.dueDate < todayKey()
  const n = p.taskStats?.n || 0
  return (
    <Link href={`/dashboard/projects/${p.id}`} className="glass-card !p-4 flex flex-col gap-3">
      <span className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: colors.get(p.id) || 'var(--text-3)' }} />
          <span className="min-w-0 truncate text-base font-extrabold" style={{ color: 'var(--text-1)' }}>{p.name}</span>
        </span>
        <Badge color={p.stage ? 'var(--text-2)' : TEAM_STATUS[p.status].color}>{p.stage || TEAM_STATUS[p.status].label}</Badge>
      </span>
      {p.update && <span className="line-clamp-2 text-sm" style={{ color: 'var(--text-2)' }}>{p.update}</span>}
      <span className="mt-auto block">
        <ProgressBar value={projectProgress(p.taskStats)} height={6} />
        <span className="mt-1.5 flex justify-between gap-2 text-xs tabular-nums" style={{ color: 'var(--text-2)' }}><span>{n ? `${p.taskStats.done || 0} of ${n} tasks done` : 'No tasks yet'}</span>{n > 0 && <span>{projectProgress(p.taskStats)}%</span>}</span>
      </span>
      <span className="flex flex-wrap justify-between gap-2 text-xs font-semibold" style={{ color: 'var(--text-2)' }}>
        {p.openQuestions > 0 ? <span className="inline-flex items-center gap-1" style={{ color: 'var(--warning)' }}><MessageCircleQuestion className="h-3.5 w-3.5" aria-hidden /> {p.openQuestions} open {p.openQuestions === 1 ? 'question' : 'questions'}</span> : <span>{p.memberIds.length} {p.memberIds.length === 1 ? 'person' : 'people'}</span>}
        {p.trashed ? <span style={{ color: 'var(--danger)' }}>Erased after {formatInvoiceDate(eraseDate(p.deletedAt))}</span> : p.dueDate && <span style={{ color: late ? 'var(--danger)' : undefined }}>{late ? 'Late · ' : 'Due '}{formatInvoiceDate(p.dueDate)}</span>}
      </span>
    </Link>
  )
}
