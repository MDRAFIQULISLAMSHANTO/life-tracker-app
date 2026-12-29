'use client'

import Link from 'next/link'
import { Card } from '../../components/ui'
import { formatInvoiceDate } from '../../lib/invoice'
import { timeline } from './views'

const short = (day) => new Date(day).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Weeks across, one bar per task in its project's colour. */
export default function Timeline({ tasks, colors, today }) {
  const { rows, outside, weeks, now } = timeline(tasks, today)
  const undated = tasks.length - rows.length - outside
  return (
    <Card className="flex flex-col gap-3">
      <p className="text-sm" style={{ color: 'var(--text-2)' }}>
        {rows.length} {rows.length === 1 ? 'task' : 'tasks'} in these ten weeks.{outside > 0 && ` ${outside} outside them.`}{undated > 0 && ` ${undated} without a date can’t be shown.`}
      </p>
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <div className="min-w-[720px]">
            <div className="grid text-xs font-semibold" style={{ gridTemplateColumns: `repeat(${weeks.length}, 1fr)`, color: 'var(--text-2)' }}>
              {weeks.map((w) => <span key={w} className="border-l px-1.5 pb-2" style={{ borderColor: 'var(--card-border)' }}>{short(w)}</span>)}
            </div>
            <ul className="relative flex flex-col gap-1 py-1" style={{ backgroundImage: 'linear-gradient(to right, var(--card-border) 1px, transparent 1px)', backgroundSize: `${100 / weeks.length}% 100%` }}>
              <li aria-hidden className="absolute inset-y-0 w-0.5" style={{ left: `${now}%`, background: 'var(--danger)' }} />
              {rows.map(({ task: t, from, to, left, width }) => (
                <li key={t.id} className="relative h-9">
                  <Link href={`/dashboard/projects/${t.projectId}/tasks/${t.id}`} title={`${t.projectName}: ${t.title}, ${from === to ? '' : `${formatInvoiceDate(from)} to `}${formatInvoiceDate(to)}`}
                    className="absolute inset-y-0 flex items-center gap-2 whitespace-nowrap text-xs font-semibold" style={left + width > 70 ? { right: `${100 - left - width}%`, flexDirection: 'row-reverse' } : { left: `${left}%` }}>
                    <span className="h-5 shrink-0 rounded" style={{ width: `max(10px, ${width * 7.2}px)`, background: colors.get(t.projectId) }} />
                    <span className="max-w-[260px] truncate" style={{ color: 'var(--text-1)' }}>{t.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Card>
  )
}
