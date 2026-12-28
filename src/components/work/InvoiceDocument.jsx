import { formatInvoiceDate, invoiceMoney, invoiceStatus, invoiceTotals, lineTotal } from '../../lib/invoice'

/**
 * The invoice itself, as paper: always dark on white, whatever the app theme,
 * because it is what gets printed and what the client sees. No hooks, so the
 * public page can render it on the server.
 */
const INK = '#111827'
const SOFT = '#6b7280'
const LINE = '#e5e7eb'
const STAMP = { paid: ['Paid', '#15803d'], partial: ['Part paid', '#b45309'], overdue: ['Overdue', '#b91c1c'], cancelled: ['Cancelled', '#6b7280'], draft: ['Draft', '#6b7280'] }

function Party({ label, party }) {
  const lines = [party.company && party.name ? party.name : '', party.address, party.email, party.phone].filter(Boolean)
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-semibold" style={{ color: SOFT }}>{label}</p>
      <p className="break-words text-base font-bold">{party.company || party.name}</p>
      {lines.map((l) => <p key={l} className="whitespace-pre-line break-words text-sm" style={{ color: SOFT }}>{l}</p>)}
    </div>
  )
}

export default function InvoiceDocument({ invoice, from, today }) {
  const t = invoiceTotals(invoice)
  const m = (v) => invoiceMoney(v, invoice.currency)
  const stamp = STAMP[invoiceStatus(invoice, today)]
  const Row = ({ label, value, strong }) => (
    <div className={`flex justify-between gap-6 py-1 tabular-nums ${strong ? 'text-base font-bold' : 'text-sm'}`}>
      <span style={{ color: strong ? INK : SOFT }}>{label}</span><span>{value}</span>
    </div>
  )
  return (
    <article className="invoice-paper rounded-2xl p-5 sm:p-10" style={{ background: '#fff', color: INK, border: `1px solid ${LINE}`, colorScheme: 'light' }}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Invoice</h1>
          <p className="mt-1 text-sm font-semibold" style={{ color: SOFT }}>{invoice.number}</p>
          {invoice.title && <p className="mt-1 text-sm">{invoice.title}</p>}
        </div>
        <div className="text-right text-sm">
          {stamp && <p className="mb-2 inline-block rounded-md px-2 py-0.5 text-sm font-bold" style={{ color: stamp[1], border: `1.5px solid ${stamp[1]}` }}>{stamp[0]}</p>}
          <p><span style={{ color: SOFT }}>Date </span>{formatInvoiceDate(invoice.issueDate)}</p>
          {invoice.dueDate && <p><span style={{ color: SOFT }}>Due </span><strong>{formatInvoiceDate(invoice.dueDate)}</strong></p>}
        </div>
      </header>

      <div className="mt-8 grid grid-cols-2 gap-6">
        <Party label="From" party={from} />
        <Party label="Bill to" party={invoice.billTo} />
      </div>

      <table className="mt-8 w-full text-sm">
        <thead>
          <tr style={{ borderBottom: `2px solid ${INK}` }}>
            <th scope="col" className="py-2 text-left font-semibold">Item</th>
            <th scope="col" className="w-12 py-2 text-right font-semibold">Qty</th>
            <th scope="col" className="hidden py-2 pl-4 text-right font-semibold sm:table-cell print:table-cell">Rate</th>
            <th scope="col" className="py-2 pl-4 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((l) => (
            <tr key={l.id} className="align-top" style={{ borderBottom: `1px solid ${LINE}`, breakInside: 'avoid' }}>
              <td className="whitespace-pre-line break-words py-2.5 pr-2">{l.description}</td>
              <td className="py-2.5 text-right tabular-nums">{l.qty}</td>
              <td className="hidden whitespace-nowrap py-2.5 pl-4 text-right tabular-nums sm:table-cell print:table-cell">{m(l.rate)}</td>
              <td className="whitespace-nowrap py-2.5 pl-4 text-right font-semibold tabular-nums">{m(lineTotal(l))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ml-auto mt-4 w-full max-w-xs" style={{ breakInside: 'avoid' }}>
        {(t.discount > 0 || t.tax > 0) && <Row label="Subtotal" value={m(t.subtotal)} />}
        {t.discount > 0 && <Row label="Discount" value={`−${m(t.discount)}`} />}
        {t.tax > 0 && <Row label={`Tax (${invoice.taxPct}%)`} value={m(t.tax)} />}
        <Row label="Total" value={m(t.total)} strong={t.paid === 0} />
        {t.paid > 0 && <Row label="Paid" value={`−${m(t.paid)}`} />}
        {t.paid > 0 && <div style={{ borderTop: `1px solid ${LINE}` }}><Row label="Amount due" value={m(t.balance)} strong /></div>}
      </div>

      {(from.paymentDetails || invoice.notes) && (
        <div className="mt-8 grid gap-5 text-sm sm:grid-cols-2 print:grid-cols-2" style={{ borderTop: `1px solid ${LINE}`, paddingTop: '1.25rem', breakInside: 'avoid' }}>
          {from.paymentDetails && <div><p className="mb-1 font-semibold">How to pay</p><p className="whitespace-pre-line break-words" style={{ color: SOFT }}>{from.paymentDetails}</p></div>}
          {invoice.notes && <div><p className="mb-1 font-semibold">Notes</p><p className="whitespace-pre-line break-words" style={{ color: SOFT }}>{invoice.notes}</p></div>}
        </div>
      )}
    </article>
  )
}
