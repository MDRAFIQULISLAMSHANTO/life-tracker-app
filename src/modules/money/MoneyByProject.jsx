'use client'

import Link from 'next/link'
import { useFinance } from '../../context/FinanceContext'
import { usePrivacy } from '../../context/PrivacyContext'
import { useWork } from '../../context/WorkContext'
import { formatCurrency } from '../../utils/formatters'
import { Skeleton } from '../../components/ui'
import { useTeamProjects } from '../project/TeamProjectsContext'
import { TEAM_ID } from '../project/fields'
import { projectCash } from './model'
import { useAllProjects } from './useMoneyProjects'

/** The same figures on the Accounting and Project dashboards: what each project brought in and cost. */
export default function MoneyByProject() {
  const { transactions, currency } = useFinance()
  const { invoices } = useWork()
  const { mask } = usePrivacy()
  const { loading } = useTeamProjects()
  const money = (n) => mask(formatCurrency(n, currency))
  const rows = useAllProjects().map((p) => ({ ...p, cash: projectCash(p.id, transactions, invoices) })).filter((p) => p.cash.entries.length).sort((a, b) => b.cash.left - a.cash.left)
  if (loading) return <Skeleton height={56} radius={12} />
  if (!rows.length) return <p className="text-sm" style={{ color: 'var(--text-2)' }}>No project money yet. Choose a project when you add income or a cost, or record a client’s payment.</p>
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((p) => (
        <li key={p.id}>
          <Link href={`/dashboard/projects/${p.id}${TEAM_ID.test(p.id) ? '?tab=money' : ''}`} className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl px-3 py-2.5 hover:opacity-90" style={{ background: 'var(--input-bg)' }}>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold" style={{ color: 'var(--text-1)' }}>{p.name}</span>
              <span className="block text-xs tabular-nums" style={{ color: 'var(--text-2)' }}>{money(p.cash.income)} in, {money(p.cash.spent)} out</span>
            </span>
            <strong className="shrink-0 text-sm tabular-nums" style={{ color: p.cash.left < 0 ? 'var(--danger)' : 'var(--success)' }}>{p.cash.left < 0 ? '−' : '+'}{money(Math.abs(p.cash.left))}</strong>
          </Link>
        </li>
      ))}
    </ul>
  )
}
