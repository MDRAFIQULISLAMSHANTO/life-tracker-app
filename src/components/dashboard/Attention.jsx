'use client'

import Link from 'next/link'
import { ChevronRight, CreditCard, FolderKanban, ListChecks, PieChart, Receipt, Repeat2 } from 'lucide-react'
import { useFinance } from '../../context/FinanceContext'
import { usePrivacy } from '../../context/PrivacyContext'
import { formatSums } from '../../lib/invoice'
import { formatCurrency } from '../../utils/formatters'

const ICONS = { card: CreditCard, recurring: Repeat2, budget: PieChart, invoice: Receipt, project: FolderKanban, task: ListChecks }

/** What needs doing, each row opening the page where you do it. */
export default function Attention({ items }) {
  const { currency } = useFinance()
  const { mask } = usePrivacy()
  if (!items.length) return null
  return (
    <section aria-label="Needs attention" className="flex flex-col gap-2">
      {items.map((i) => {
        const Icon = ICONS[i.icon]
        const amount = i.amounts ? formatSums(i.amounts, currency) : i.amount != null ? formatCurrency(i.amount, currency) : null
        return (
          <Link key={i.id} href={i.href} className="flex min-h-[48px] items-center gap-3 rounded-2xl px-4 py-3 hover:opacity-90" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
            <Icon className="h-4 w-4 shrink-0" style={{ color: i.urgent ? 'var(--danger)' : 'var(--accent)' }} aria-hidden />
            <span className="min-w-0 flex-1 text-sm" style={{ color: 'var(--text-1)' }}>{i.text}{amount && <strong className="tabular-nums"> · {mask(amount)}</strong>}</span>
            <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-3)' }} aria-hidden />
          </Link>
        )
      })}
    </section>
  )
}
