'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { usePrivacy } from '../../context/PrivacyContext'
import { clientName } from '../../context/WorkContext'
import { todayKey } from '../../lib/growthMath'
import { INVOICE_STATUS, formatInvoiceDate, invoiceMoney, invoiceStatus, invoiceTotals } from '../../lib/invoice'
import { Badge } from '../ui'

export default function InvoiceList({ invoices }) {
  const { mask } = usePrivacy()
  const today = todayKey()
  return (
    <ul className="flex flex-col gap-2">
      {invoices.map((i) => {
        const status = invoiceStatus(i, today)
        const t = invoiceTotals(i)
        return (
          <li key={i.id}>
            <Link href={`/dashboard/invoices/${i.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:opacity-90" style={{ background: 'var(--input-bg)' }}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold" style={{ color: 'var(--text-1)' }}>{clientName(i.billTo)}</span>
                <span className="block truncate text-xs" style={{ color: 'var(--text-2)' }}>
                  {i.number}{i.dueDate && !['paid', 'cancelled'].includes(status) ? ` · due ${formatInvoiceDate(i.dueDate)}` : ` · ${formatInvoiceDate(i.issueDate)}`}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>{mask(invoiceMoney(t.total, i.currency))}</span>
                <Badge color={INVOICE_STATUS[status].color}>{INVOICE_STATUS[status].label}</Badge>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-3)' }} />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
