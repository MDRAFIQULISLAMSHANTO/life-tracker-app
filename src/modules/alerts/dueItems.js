/**
 * What is due or late, worked out from a person's own records. Pure: the bell
 * uses it in the browser and the morning email uses it on the server, so both
 * always say the same. Nothing here is stored.
 *
 * Texts carry no amounts, because they are also sent by email.
 */
import { buildCardLedger, daysBetween } from '../../lib/creditCard.js'
import { invoiceStatus } from '../../lib/invoice.js'

const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [])
/** People can store anything in their own records, and one must not slow the morning email for everyone. */
const MAX = { cards: 20, emis: 30, months: 120 }
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '')
const isMonth = (v) => /^\d{4}-\d{2}$/.test(v || '')
const nextMonth = (m) => { const [y, n] = m.split('-').map(Number); return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}` }

/** Recurring entries waiting for a tap: every month not yet posted or skipped. */
function waitingMonths(rule, month) {
  if (rule.active === false || rule.mode === 'auto' || !(Number(rule.amount) > 0) || !isMonth(rule.startMonth)) return []
  const done = [...(rule.postedMonths || []), ...(rule.skippedMonths || [])]
  const out = []
  for (let m = rule.startMonth; m <= month && (!rule.endMonth || m <= rule.endMonth) && out.length < 12; m = nextMonth(m)) if (!done.includes(m)) out.push(m)
  return out
}

/** The bill still to pay on a card, or null. A record too old or damaged to read is skipped. */
function openBill(card, finance, today) {
  try {
    // Cards older than statements only have a due day; same rule as the app.
    const statementDay = Number(card.statementDay) || (Number(card.dueDay) ? ((Number(card.dueDay) + 9) % 28) + 1 : 1)
    const bill = buildCardLedger({ ...card, statementDay }, list(finance.transactions), list(finance.cardEmis).filter((e) => Number(e.months) >= 1 && Number(e.months) <= MAX.months).slice(0, MAX.emis).filter((e) => e.cardId === card.id), {}, today).current
    return bill?.remaining > 0 ? bill : null
  } catch { return null }
}

/**
 * @returns {Array<{id, kind, text, href, late: boolean, date: string}>} late first, then by date.
 * The id changes when something goes from due to late, so it counts as new again.
 */
export function dueItems({ tasks, teamTasks, work, finance }, today) {
  const out = []
  /** Adds an item when `date` is late or at most `ahead` days away. */
  const add = (kind, id, date, name, href, ahead = 0) => {
    if (!isDate(date)) return
    const days = daysBetween(today, date)
    if (days > ahead) return
    const when = days < 0 ? `was due ${-days} day${days === -1 ? '' : 's'} ago` : days === 0 ? 'is due today' : `is due in ${days} day${days === 1 ? '' : 's'}`
    out.push({ id: `${kind}:${id}:${date}:${days < 0 ? 'late' : days === 0 ? 'today' : 'soon'}`, kind, text: `${name} ${when}`, href, late: days < 0, date })
  }

  const projects = new Map(list(work?.projects).map((p) => [p.id, p]))
  list(tasks).filter((t) => !t.completed && t.title).forEach((t) => {
    const project = projects.get(t.projectId)
    add('task', t.id, t.dueDate || t.date, project ? `${t.title} (${project.name})` : t.title, project ? `/dashboard/projects/${t.projectId}` : '/dashboard/tasks')
  })
  // Shared tasks I have to do. One day ahead, because others wait for them.
  list(teamTasks).forEach((t) => add('task', t.id, t.dueDate, `${t.title} (${t.projectName})`, `/dashboard/projects/${t.projectId}/tasks/${t.id}`, 1))
  projects.forEach((p) => { if ((p.status || 'active') === 'active') add('project', p.id, p.dueDate, `Project ${p.name}`, `/dashboard/projects/${p.id}`) })
  list(work?.invoices).forEach((i) => {
    if (['sent', 'partial', 'overdue'].includes(invoiceStatus(i, today))) add('invoice', i.id, i.dueDate, `Invoice ${i.number}`, '/dashboard/invoices')
  })

  if (finance) {
    // By id, so a repeated card is worked out once.
    const cards = new Map(list(finance.accounts).filter((a) => a.kind === 'credit').map((a) => [a.id, a]))
    ;[...cards.values()].slice(0, MAX.cards).forEach((card) => {
      const bill = openBill(card, finance, today)
      if (bill) add('card', card.id, bill.due, `${card.name || 'Card'} bill`, `/dashboard/cards/${card.id}`, 3)
    })
    list(finance.loans).forEach((l) => {
      const paid = list(l.repayments).reduce((s, r) => s + (Number(r.amount) || 0), 0)
      // Without a later due date the loan has none; one with installments repays itself.
      if (Number(l.amount) - paid < 0.01 || l.autoPay?.active || !(l.extendedDate > l.borrowDate)) return
      add('loan', l.id, l.extendedDate, l.direction === 'lent' ? `Money from ${l.person || 'a loan'}` : `Loan${l.person ? ` from ${l.person}` : ''}`, '/dashboard/loans')
    })
    const months = list(finance.recurring).flatMap((r) => waitingMonths(r, today.slice(0, 7)).map((m) => `${r.id}${m}`))
    if (months.length) out.push({ id: `recurring:${today.slice(0, 7)}:${months.length}`, kind: 'recurring', text: `${months.length} recurring entr${months.length === 1 ? 'y is' : 'ies are'} waiting for approval`, href: '/dashboard/recurring', late: false, date: today })
  }
  return out.sort((a, b) => Number(b.late) - Number(a.late) || a.date.localeCompare(b.date))
}

/** The date right now in a time zone, as YYYY-MM-DD. */
export function dateIn(timeZone, now = new Date()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now) } catch { return dateIn('Asia/Dhaka', now) }
}
