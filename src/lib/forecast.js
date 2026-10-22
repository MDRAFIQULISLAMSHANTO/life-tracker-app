/**
 * Cash forecast — where your cash accounts are heading, month by month.
 *
 * "Cash" is every account that isn't a credit card. What moves it:
 *   - recurring rules (salary, rent, subscriptions) for the months they cover
 *   - planned one-off items you've added (a bonus, a laptop)
 *   - loan auto-installments still to come (only loans counted in finance)
 *   - credit card payments: the payoff-target plan if the card has one,
 *     otherwise the current bill when due, then what's been spent since,
 *     then each EMI installment the month after it's billed
 *
 * Pure: give it the ledger, get back rows. Nothing is stored.
 */
import { addMonths, buildCardLedger, dueDateFor, emiBillDates, todayISO } from './creditCard'

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function monthLabel(key, withYear = true) {
  const [y, m] = key.split('-').map(Number)
  return withYear ? `${MONTHS[m - 1]} ${y}` : MONTHS[m - 1]
}

export function monthsBetween(fromKey, toKey) {
  const [a, b] = [fromKey, toKey].map((k) => k.split('-').map(Number))
  return (b[0] - a[0]) * 12 + (b[1] - a[1])
}

/**
 * Equal monthly payments that clear `owed` by the end of `targetMonth`.
 * Recomputed from today's balance, so paying extra lowers what's left to do.
 */
export function payoffPlan(owed, targetMonth, today = todayISO()) {
  const cur = today.slice(0, 7)
  const n = Math.max(1, monthsBetween(cur, targetMonth) + 1)
  const monthly = owed > 0 ? Math.ceil((owed / n) * 100) / 100 : 0
  const rows = []
  let left = owed
  for (let i = 0; i < n && left > 0.004; i++) {
    const pay = round2(Math.min(monthly, left))
    left = round2(left - pay)
    rows.push({ month: addMonths(cur, i), pay, owedAfter: left })
  }
  return { months: n, monthly, rows }
}

function cardOutflows(card, ledger, emis, cur, horizonKeys) {
  const out = new Map()
  const add = (k, amount, label) => {
    if (!(amount > 0.004) || !horizonKeys.has(k)) return
    out.set(k, [...(out.get(k) || []), { amount: round2(amount), label }])
  }
  if (card.payoffTarget && ledger.owed > 0) {
    payoffPlan(ledger.owed, card.payoffTarget.month).rows.forEach((r) => add(r.month, r.pay, `${card.name} payoff plan`))
    return out
  }
  const st = ledger.current
  if (st && st.remaining > 0) {
    const dueKey = st.due.slice(0, 7) < cur ? cur : st.due.slice(0, 7)
    add(dueKey, st.remaining, `${card.name} bill (${monthLabel(st.close.slice(0, 7), false)})`)
  }
  // What's been spent since the last statement is billed at the next close, paid by its due date.
  const nextClose = ledger.cycle.closesOn
  add(ledger.cycle.dueOn.slice(0, 7), ledger.cycle.billable, `${card.name} next bill`)
  // EMI installments still to be billed: each is paid by the due date of its statement.
  emis.filter((e) => !e.closedOn).forEach((e) => {
    emiBillDates(card, e)
      .filter((r) => r.billDate >= nextClose)
      .forEach((r) => add(dueDateFor(card, r.billDate).slice(0, 7), r.total, `${e.description} EMI ${r.index + 1}/${e.months}`))
  })
  return out
}

export function buildForecast({
  accounts = [], accountBalances = [], transactions = [], recurring = [], plannedItems = [], loans = [], cardEmis = [],
  months = 6, today = todayISO(), loanOutstanding,
}) {
  const cur = today.slice(0, 7)
  const keys = Array.from({ length: months }, (_, i) => addMonths(cur, i))
  const keySet = new Set(keys)
  const items = new Map(keys.map((k) => [k, []]))
  const push = (k, it) => items.get(k)?.push({ ...it, amount: round2(it.amount) })

  const startCash = round2(
    accountBalances.filter((a) => a.kind !== 'credit').reduce((s, a) => s + Number(a.balance || 0), 0)
  )

  // Recurring rules
  recurring.filter((r) => r.active).forEach((r) => {
    keys.forEach((k) => {
      if (k < r.startMonth || (r.endMonth && k > r.endMonth)) return
      if (k === cur && (r.postedMonths.includes(k) || r.skippedMonths.includes(k))) return
      push(k, { source: 'recurring', type: r.type, amount: r.amount, label: r.description || r.category, category: r.category })
    })
  })

  // Planned one-offs (an overdue plan still waiting is shown this month)
  plannedItems.filter((p) => p.status === 'planned').forEach((p) => {
    const k = p.date.slice(0, 7) < cur ? cur : p.date.slice(0, 7)
    if (!keySet.has(k)) return
    push(k, { source: 'planned', type: p.type, amount: p.amount, label: p.description || p.category, category: p.category, id: p.id, overdue: p.date < today })
  })

  // Loan installments
  loans.filter((l) => l.autoPay?.active && l.countInFinance).forEach((l) => {
    let left = loanOutstanding ? loanOutstanding(l) : 0
    const posted = new Set((l.repayments || []).map((r) => r.autoMonth).filter(Boolean))
    for (let i = 0; i < l.autoPay.months && left > 0.004; i++) {
      const k = addMonths(l.autoPay.startMonth, i)
      if (k < cur || posted.has(k)) continue
      const amt = Math.min(l.autoPay.amount, left)
      left -= amt
      if (!keySet.has(k)) continue
      push(k, {
        source: 'loan', type: l.direction === 'lent' ? 'income' : 'expense', amount: amt,
        label: `Loan ${l.direction === 'lent' ? 'from' : 'to'} ${l.person || 'lender'} ${i + 1}/${l.autoPay.months}`,
      })
    }
  })

  // Credit cards
  const byId = Object.fromEntries(accounts.map((a) => [a.id, a]))
  accounts.filter((a) => a.kind === 'credit').forEach((card) => {
    const emis = cardEmis.filter((e) => e.cardId === card.id)
    const ledger = buildCardLedger(card, transactions, emis, byId, today)
    cardOutflows(card, ledger, emis, cur, keySet).forEach((list, k) => {
      list.forEach((x) => push(k, { source: 'card', type: 'expense', amount: x.amount, label: x.label, cardId: card.id }))
    })
  })

  let cash = startCash
  const rows = keys.map((k) => {
    const list = items.get(k)
    const inflow = round2(list.filter((i) => i.type === 'income').reduce((s, i) => s + i.amount, 0))
    const outflow = round2(list.filter((i) => i.type !== 'income').reduce((s, i) => s + i.amount, 0))
    cash = round2(cash + inflow - outflow)
    return {
      key: k, label: monthLabel(k, false), fullLabel: monthLabel(k), inflow, outflow,
      net: round2(inflow - outflow), endCash: cash,
      items: list.sort((a, b) => b.amount - a.amount),
    }
  })
  const lowest = rows.reduce((lo, r) => (!lo || r.endCash < lo.endCash ? r : lo), null)
  return { startCash, rows, lowest, endCash: rows[rows.length - 1]?.endCash ?? startCash }
}

