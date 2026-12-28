/**
 * Invoice maths and shapes. Pure: used by the app, the share API and the
 * public invoice page, so all three always agree on a total.
 */
import { getCurrencySymbol } from '../utils/formatters.js'

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '')
const text = (v, max = 300) => String(v ?? '').trim().slice(0, max)
const amount = (v) => Math.max(0, round2(v))

export const MAX_LINES = 100

export function normalizeLine(raw) {
  return {
    id: text(raw?.id, 80) || `ln_${Math.random().toString(36).slice(2)}`,
    description: text(raw?.description, 500),
    qty: amount(raw?.qty),
    rate: amount(raw?.rate),
  }
}

export const lineTotal = (l) => round2(Number(l.qty || 0) * Number(l.rate || 0))

export function invoiceTotals(inv) {
  const subtotal = round2((inv.lines || []).reduce((s, l) => s + lineTotal(l), 0))
  const discount = Math.min(subtotal, amount(inv.discount))
  const tax = round2(((subtotal - discount) * (Number(inv.taxPct) || 0)) / 100)
  const total = round2(subtotal - discount + tax)
  const paid = round2((inv.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0))
  return { subtotal, discount, tax, total, paid, balance: round2(total - paid) }
}

export const INVOICE_STATUS = {
  draft: { label: 'Draft', color: 'var(--text-2)' },
  sent: { label: 'Sent', color: 'var(--accent)' },
  partial: { label: 'Part paid', color: 'var(--warning)' },
  overdue: { label: 'Overdue', color: 'var(--danger)' },
  paid: { label: 'Paid', color: 'var(--success)' },
  cancelled: { label: 'Cancelled', color: 'var(--text-3)' },
}

/** What the invoice is right now. Only draft/sent/cancelled are stored; the rest follows from money and dates. */
export function invoiceStatus(inv, today) {
  if (inv.status === 'cancelled') return 'cancelled'
  const { paid, balance } = invoiceTotals(inv)
  if (paid > 0 && balance <= 0) return 'paid'
  if (inv.status === 'draft' && paid === 0) return 'draft'
  if (inv.dueDate && inv.dueDate < today) return 'overdue'
  return paid > 0 ? 'partial' : 'sent'
}

/** Two decimals always, fixed locale: an invoice must read the same for sender and client. */
export function invoiceMoney(value, currency) {
  const n = round2(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const symbol = getCurrencySymbol(currency)
  return symbol.length > 2 ? `${symbol} ${n}` : `${symbol}${n}`
}

/** `[{currency, amount}]` as "৳10,000.00 + $200.00": different currencies are never added together. */
export function sumByCurrency(items) {
  const map = new Map()
  items.forEach(({ currency, amount: a }) => map.set(currency, round2((map.get(currency) || 0) + a)))
  return [...map].filter(([, a]) => a > 0).map(([currency, a]) => ({ currency, amount: a }))
}
export function formatSums(items, fallbackCurrency) {
  const sums = sumByCurrency(items)
  return sums.length ? sums.map((s) => invoiceMoney(s.amount, s.currency)).join(' + ') : invoiceMoney(0, fallbackCurrency)
}

/** INV-0001, INV-0002 …: one past the highest number used so far. */
export function nextInvoiceNumber(prefix, invoices, last = 0) {
  const p = text(prefix, 20) || 'INV-'
  const highest = invoices.reduce((max, i) => {
    const n = i.number?.startsWith(p) ? Number(i.number.slice(p.length)) : NaN
    return Number.isInteger(n) ? Math.max(max, n) : max
  }, last)
  return `${p}${String(highest + 1).padStart(4, '0')}`
}

export function normalizeParty(raw) {
  return {
    name: text(raw?.name, 160),
    company: text(raw?.company, 160),
    email: text(raw?.email, 200),
    phone: text(raw?.phone, 60),
    address: text(raw?.address, 500),
  }
}

export function normalizeInvoiceFields(raw, today) {
  const issueDate = isDate(raw?.issueDate) ? raw.issueDate : today
  return {
    number: text(raw?.number, 40),
    title: text(raw?.title, 200),
    issueDate,
    dueDate: isDate(raw?.dueDate) ? raw.dueDate : '',
    currency: /^[A-Z]{3}$/.test(raw?.currency || '') ? raw.currency : 'BDT',
    lines: (Array.isArray(raw?.lines) ? raw.lines : []).slice(0, MAX_LINES).map(normalizeLine),
    discount: amount(raw?.discount),
    taxPct: Math.min(100, amount(raw?.taxPct)),
    notes: text(raw?.notes, 2000),
    billTo: normalizeParty(raw?.billTo),
  }
}

/** Exactly what a client may see. Internal ids, accounts and ledger links never leave the account. */
export function publicSnapshot(invoice, profile, today) {
  return {
    ...normalizeInvoiceFields(invoice, today),
    lines: (invoice?.lines || []).slice(0, MAX_LINES).map((l, i) => ({ ...normalizeLine(l), id: String(i) })),
    status: invoice?.status === 'cancelled' ? 'cancelled' : 'sent',
    payments: (Array.isArray(invoice?.payments) ? invoice.payments : []).slice(0, 200).map((p) => ({
      date: isDate(p?.date) ? p.date : today,
      amount: amount(p?.amount),
    })),
    from: { ...normalizeParty(profile), paymentDetails: text(profile?.paymentDetails, 1000) },
  }
}

/** Cheap fingerprint, to know when the client's copy is behind. */
export function snapshotKey(snapshot) {
  let h = 5381
  const s = JSON.stringify(snapshot)
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0
  return h.toString(36)
}

/** wa.me needs the country code; a local Bangladeshi mobile (01…) gets 88 in front. */
export function whatsappNumber(phone) {
  const d = String(phone || '').replace(/\D/g, '')
  if (/^01\d{9}$/.test(d)) return `88${d}`
  return d.replace(/^00/, '')
}

export function invoiceMessage(invoice, profile, url, today) {
  const t = invoiceTotals(invoice)
  const who = invoice.billTo?.name || invoice.billTo?.company
  return [
    `Hello${who ? ` ${who}` : ''},`,
    '',
    `Invoice ${invoice.number}${invoice.title ? ` for ${invoice.title}` : ''}.`,
    invoiceStatus(invoice, today) === 'paid'
      ? `Paid in full: ${invoiceMoney(t.total, invoice.currency)}. Thank you.`
      : `Amount due: ${invoiceMoney(t.balance, invoice.currency)}${invoice.dueDate ? `, by ${formatInvoiceDate(invoice.dueDate)}` : ''}.`,
    ...(url ? ['', `View or download it here: ${url}`] : []),
    ...(profile?.name || profile?.company ? ['', profile.name || profile.company] : []),
  ].join('\n')
}

export function formatInvoiceDate(iso) {
  if (!isDate(iso)) return ''
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
