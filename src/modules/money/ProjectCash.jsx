'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import TransactionForm from '../../components/finance/TransactionForm'
import { Button, Card, Sheet } from '../../components/ui'
import { useFinance } from '../../context/FinanceContext'
import { usePrivacy } from '../../context/PrivacyContext'
import { useWork } from '../../context/WorkContext'
import { formatInvoiceDate } from '../../lib/invoice'
import { formatCurrency } from '../../utils/formatters'
import { projectCash } from './model'

/** What this project really did to my own accounts. Private: it reads only my ledger. */
export default function ProjectCash({ projectId }) {
  const { transactions, currency } = useFinance()
  const { invoices } = useWork()
  const { mask } = usePrivacy()
  const [adding, setAdding] = useState(null)
  const c = projectCash(projectId, transactions, invoices)
  const money = (n) => mask(formatCurrency(n, currency))
  const recent = [...c.entries].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5)
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>In your accounts</h2>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => setAdding('income')}><Plus className="h-4 w-4" /> Income</Button>
          <Button size="sm" variant="secondary" onClick={() => setAdding('expense')}><Plus className="h-4 w-4" /> Cost</Button>
        </div>
      </div>
      <dl className="flex flex-col gap-2 text-sm tabular-nums" style={{ color: 'var(--text-1)' }}>
        <div className="flex justify-between gap-3"><dt>Money in</dt><dd className="font-bold">{money(c.income)}</dd></div>
        <div className="flex justify-between gap-3"><dt>Paid to people</dt><dd className="font-bold">{money(c.people)}</dd></div>
        <div className="flex justify-between gap-3"><dt>Other costs</dt><dd className="font-bold">{money(c.other)}</dd></div>
        <div className="flex justify-between gap-3 border-t pt-2 text-base font-extrabold" style={{ borderColor: 'var(--card-border)' }}><dt>{c.left < 0 ? 'Spent more than came in' : 'Left for you so far'}</dt><dd style={{ color: c.left < 0 ? 'var(--danger)' : 'var(--success)' }}>{money(Math.abs(c.left))}</dd></div>
      </dl>
      {recent.length > 0 && (
        <ul className="flex flex-col">
          {recent.map((t) => (
            <li key={t.id} className="flex min-h-[44px] items-center justify-between gap-3 border-t py-2 text-sm" style={{ borderColor: 'var(--card-border)' }}>
              <span className="min-w-0"><span className="block truncate font-semibold" style={{ color: 'var(--text-1)' }}>{t.description || t.category}</span><span className="text-xs" style={{ color: 'var(--text-2)' }}>{formatInvoiceDate(t.date)}</span></span>
              <span className="shrink-0 font-bold tabular-nums" style={{ color: t.type === 'income' ? 'var(--success)' : 'var(--text-1)' }}>{t.type === 'income' ? '+' : '−'}{money(t.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      <Link href={`/dashboard/ledger?scope=all&project=${projectId}`} className="inline-flex min-h-[44px] items-center self-start text-sm font-bold" style={{ color: 'var(--accent)' }}>Open in the ledger</Link>
      <Sheet open={!!adding} onClose={() => setAdding(null)} title={adding === 'income' ? 'Add income' : 'Add a cost'}>
        <TransactionForm type={adding || 'expense'} projectId={projectId} onClose={() => setAdding(null)} />
      </Sheet>
    </Card>
  )
}
