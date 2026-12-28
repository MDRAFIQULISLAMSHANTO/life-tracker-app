/** Money a project owes and pays to its people. Pure, and shared by the API and the screens. */
import { can } from '../people/permissions.js'
import { isDate } from '../project/fields.js'

export const PAYOUT_KIND = {
  agreed: { label: 'Agreed pay', hint: 'What this person earns for the work' },
  paid: { label: 'Payment', hint: 'Money you gave them' },
}
export const PAYOUT_ID = /^pay_[a-f0-9]{24}$/
export const PAYOUT_LABELS = { amount: 'Amount', currency: 'Currency', date: 'Date', note: 'Note' }

const CHECKS = {
  toUid: (v) => (typeof v === 'string' && /^[\w-]{1,128}$/.test(v) ? null : 'Choose a person.'),
  kind: (v) => (typeof v === 'string' && Object.hasOwn(PAYOUT_KIND, v) ? null : 'Choose agreed pay or a payment.'),
  amount: (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0.01 && v <= 1e10 ? null : 'Enter an amount of more than 0.'),
  currency: (v) => (typeof v === 'string' && /^[A-Z]{3}$/.test(v) ? null : 'Choose a currency.'),
  date: (v) => (typeof v === 'string' && isDate(v) ? null : 'The date is wrong.'),
  note: (v) => (typeof v === 'string' && v.length <= 300 ? null : 'Keep the note under 300 letters.'),
}
/** The person and the kind are fixed once saved: a wrong one is removed and entered again. */
export function checkPayoutFields(raw, { creating = false } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Invalid request.' }
  const value = {}
  for (const [key, v] of Object.entries(raw)) {
    if (!Object.hasOwn(CHECKS, key) || (!creating && ['toUid', 'kind'].includes(key))) return { error: 'The request has a field Livio doesn’t know.' }
    const error = CHECKS[key](v)
    if (error) return { error }
    value[key] = key === 'amount' ? Math.round(v * 100) / 100 : key === 'note' ? v.trim() : v
  }
  const missing = creating && ['toUid', 'kind', 'amount', 'currency', 'date'].find((k) => !(k in value))
  return missing ? { error: CHECKS[missing](undefined) } : { value }
}

export const seesPayout = (m, uid, p) => can(m, 'payouts') && (m.perms.payouts.scope === 'all' || p.toUid === uid)
/** Nobody but the owner may write down, change or remove their own pay. */
export const mayPay = ({ uid, me, isSuper }, action, toUid) => isSuper || (can(me, 'payouts', action) && (me.role === 'owner' || (me.perms.payouts.scope === 'all' && toUid !== uid)))

const add = (map, key, n) => map.set(key, Math.round(((map.get(key) || 0) + n) * 100) / 100)
/** One row per person and currency: what was agreed, what was paid, what is left. Currencies never mix. */
export function payBalances(payouts) {
  const agreed = new Map()
  const paid = new Map()
  payouts.filter((p) => !p.trashed).forEach((p) => add(p.kind === 'agreed' ? agreed : paid, `${p.toUid} ${p.currency}`, p.amount))
  return [...new Set([...agreed.keys(), ...paid.keys()])].map((key) => {
    const [toUid, currency] = key.split(' ')
    const a = agreed.get(key) || 0
    const b = paid.get(key) || 0
    return { toUid, currency, agreed: a, paid: b, owed: Math.max(0, Math.round((a - b) * 100) / 100) }
  })
}

/** A payment has one fixed entry on each side, so it can never be counted twice in anyone's accounts. */
export const entryId = (payoutId, side) => `prj_${side}_${payoutId}`

/**
 * What one project did to my own accounts. Entries count when they carry the
 * project, or when they are the income of one of its invoices.
 */
export function projectCash(projectId, transactions, invoices = []) {
  const fromInvoices = new Set(invoices.filter((i) => i.projectId === projectId).flatMap((i) => i.payments.map((p) => p.txId).filter(Boolean)))
  const mine = transactions.filter((t) => !t.transferId && !t.sourceLoanId && (t.projectId === projectId || fromInvoices.has(t.id)))
  const sum = (list) => Math.round(list.reduce((s, t) => s + Number(t.amount || 0), 0) * 100) / 100
  const income = sum(mine.filter((t) => t.type === 'income'))
  const costs = mine.filter((t) => t.type === 'expense')
  const people = sum(costs.filter((t) => String(t.id).startsWith('prj_out_')))
  const spent = sum(costs)
  return { entries: mine, income, spent, people, other: Math.round((spent - people) * 100) / 100, left: Math.round((income - spent) * 100) / 100 }
}
