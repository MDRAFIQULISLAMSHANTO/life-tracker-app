'use client'

import Link from 'next/link'
import { Badge, ProgressBar } from '../../components/ui'
import { todayKey } from '../../lib/growthMath'
import { formatInvoiceDate } from '../../lib/invoice'
import { projectProgress } from '../tasks/model'
import { TEAM_STATUS, eraseDate } from './fields'

export default function TeamProjectCard({ project: p }) {
  const late = p.status !== 'done' && p.dueDate && p.dueDate < todayKey()
  return (
    <Link href={`/dashboard/projects/${p.id}`} className="glass-card !p-4 flex flex-col gap-3">
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0 truncate text-base font-extrabold" style={{ color: 'var(--text-1)' }}>{p.name}</span>
        <span className="flex shrink-0 gap-1"><Badge color="var(--text-2)">Team</Badge><Badge color={TEAM_STATUS[p.status].color}>{TEAM_STATUS[p.status].label}</Badge></span>
      </span>
      {p.taskStats?.n > 0 && <span className="block"><ProgressBar value={projectProgress(p.taskStats)} height={6} /><span className="mt-1.5 block text-xs" style={{ color: 'var(--text-2)' }}>{p.taskStats.done || 0} of {p.taskStats.n} tasks done</span></span>}
      <span className="flex justify-between gap-2 text-xs font-semibold" style={{ color: 'var(--text-2)' }}>
        <span>{p.memberIds.length} {p.memberIds.length === 1 ? 'person' : 'people'}</span>
        {p.trashed ? <span style={{ color: 'var(--danger)' }}>Erased after {formatInvoiceDate(eraseDate(p.deletedAt))}</span> : p.dueDate && <span style={{ color: late ? 'var(--danger)' : undefined }}>{late ? 'Late · ' : 'Due '}{formatInvoiceDate(p.dueDate)}</span>}
      </span>
    </Link>
  )
}
