'use client'

import { useMemo } from 'react'
import { creditOwed, loanOutstanding, useFinance } from '../context/FinanceContext'
import { buildCardLedger, daysBetween, todayISO } from '../lib/creditCard'
import { accountHref } from '../lib/links'

/** Where the money stands, and what needs doing about it. Shared by the main and accounting dashboards. */
export function useFinancePosition() {
  const { accounts, viewBalances, transactions, cardEmis, loans, budgetRowsFull, pendingRecurring } = useFinance()
  const cards = useMemo(() => {
    const byId = Object.fromEntries(accounts.map((a) => [a.id, a]))
    return accounts.filter((a) => a.kind === 'credit').map((c) => ({
      card: c, ledger: buildCardLedger(c, transactions, cardEmis.filter((e) => e.cardId === c.id), byId),
    }))
  }, [accounts, transactions, cardEmis])

  const sum = (list, fn) => list.reduce((s, x) => s + fn(x), 0)
  const outstanding = (l) => Math.max(0, loanOutstanding(l))
  const cash = sum(viewBalances.filter((a) => a.kind !== 'credit'), (a) => a.balance)
  const debt = sum(viewBalances.filter((a) => a.kind === 'credit'), (a) => creditOwed(a.balance))
  const owe = sum(loans.filter((l) => l.direction !== 'lent'), outstanding)
  const owed = sum(loans.filter((l) => l.direction === 'lent'), outstanding)
  const budgeted = budgetRowsFull.filter((r) => r.budget > 0)
  const overBudget = budgeted.filter((r) => r.spent > r.budget).length

  const today = todayISO()
  const nextBill = cards.filter((c) => c.ledger.current?.remaining > 0)
    .sort((a, b) => a.ledger.current.due.localeCompare(b.ledger.current.due))[0]

  /** `amount` is kept apart from the text so the caller can format and hide it. */
  const attention = []
  if (nextBill) {
    const { remaining, due } = nextBill.ledger.current
    const d = daysBetween(today, due)
    const when = d < 0 ? `was due ${-d} day${d === -1 ? '' : 's'} ago` : d === 0 ? 'is due today' : `is due in ${d} day${d === 1 ? '' : 's'}`
    attention.push({ id: 'bill', icon: 'card', urgent: d < 0, href: accountHref(nextBill.card), text: `${nextBill.card.name} bill ${when}`, amount: remaining })
  }
  if (pendingRecurring.length) attention.push({ id: 'recurring', icon: 'recurring', href: '/dashboard/recurring', text: `${pendingRecurring.length} recurring entr${pendingRecurring.length === 1 ? 'y' : 'ies'} waiting for approval` })
  if (overBudget) attention.push({ id: 'budget', icon: 'budget', urgent: true, href: '/dashboard/budget', text: `${overBudget} categor${overBudget === 1 ? 'y is' : 'ies are'} over budget` })

  return {
    cards, cash, debt, owe, owed, overBudget, attention,
    netWorth: cash - debt - owe + owed,
    budgetTotal: sum(budgeted, (r) => r.budget),
    budgetSpent: sum(budgeted, (r) => r.spent),
  }
}
