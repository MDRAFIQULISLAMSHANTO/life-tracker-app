'use client'

import Link from 'next/link'
import { ListChecks, MessageSquare } from 'lucide-react'
import { todayKey } from '../../lib/growthMath'
import { formatInvoiceDate } from '../../lib/invoice'
import { PRIORITY, isOpen } from './model'

export const isLate = (t, today = todayKey()) => isOpen(t.status) && !!t.dueDate && t.dueDate < today

export function DueLabel({ task }) {
  if (!task.dueDate) return null
  const today = todayKey()
  const late = isLate(task, today)
  return <span style={{ color: late ? 'var(--danger)' : undefined }}>{late ? 'Late · ' : ''}{task.dueDate === today ? 'Today' : formatInvoiceDate(task.dueDate)}{task.dueTime && ` ${task.dueTime}`}</span>
}

/** Title and the few facts worth seeing in a list. */
export function TaskSummary({ projectId, prefix, task: t, person, extra }) {
  const parts = t.subtaskCount + t.checklist.length
  const ready = t.subtaskDone + t.checklist.filter((c) => c.done).length
  return (
    <span className="min-w-0 flex-1">
      <Link href={`/dashboard/projects/${projectId}/tasks/${t.id}`} className="block break-words py-0.5 text-sm font-bold hover:underline" style={{ color: 'var(--text-1)' }}>{t.title}</Link>
      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs" style={{ color: 'var(--text-2)' }}>
        <span className="tabular-nums">{prefix}-{t.number}</span>
        {['urgent', 'high'].includes(t.priority) && <span className="font-bold" style={{ color: PRIORITY[t.priority].color }}>{PRIORITY[t.priority].label}</span>}
        {person && <span>{person}</span>}
        <DueLabel task={t} />
        {parts > 0 && <span className="inline-flex items-center gap-1 tabular-nums"><ListChecks className="h-3 w-3" aria-hidden /> {ready} of {parts}</span>}
        {t.commentCount > 0 && <span className="inline-flex items-center gap-1 tabular-nums"><MessageSquare className="h-3 w-3" aria-hidden /> {t.commentCount}</span>}
        {t.dateRequest && <span className="font-bold" style={{ color: 'var(--warning)' }}>New date asked</span>}
        {extra}
      </span>
    </span>
  )
}
