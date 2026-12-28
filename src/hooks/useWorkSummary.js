'use client'

import { useMemo } from 'react'
import { useDashboardToday } from '../context/DashboardTodayContext'
import { clientName, useWork } from '../context/WorkContext'
import { todayKey } from '../lib/growthMath'
import { useFinance } from '../context/FinanceContext'
import { entryId } from '../modules/money/model'
import { useTeamProjects } from '../modules/project/TeamProjectsContext'
import { invoiceStatus, invoiceTotals } from '../lib/invoice'

const OPEN = ['sent', 'partial', 'overdue']

/** Client work in numbers. Shared by the main, accounting and project dashboards. */
export function useWorkSummary() {
  const { projects, invoices, clients } = useWork()
  const { tasks } = useDashboardToday()
  const { transactions } = useFinance()
  const { myPay } = useTeamProjects()
  const today = todayKey()

  return useMemo(() => {
    const byId = new Map(projects.map((p) => [p.id, p]))
    const workTasks = tasks.filter((t) => byId.has(t.projectId)).map((t) => ({ ...t, project: byId.get(t.projectId) }))
    const openTasks = workTasks.filter((t) => !t.completed)
    const lateTasks = openTasks.filter((t) => t.dueDate && t.dueDate < today)

    const rows = invoices.map((i) => ({ invoice: i, status: invoiceStatus(i, today), ...invoiceTotals(i) }))
    const billed = rows.filter((r) => !['draft', 'cancelled'].includes(r.status))
    const open = rows.filter((r) => OPEN.includes(r.status))
    const overdue = open.filter((r) => r.status === 'overdue')
    const amounts = (list, key) => list.map((r) => ({ currency: r.invoice.currency, amount: r[key] }))

    const active = projects.filter((p) => p.status === 'active').map((p) => {
      const own = workTasks.filter((t) => t.projectId === p.id)
      const done = own.filter((t) => t.completed).length
      return { ...p, taskCount: own.length, done, pct: own.length ? Math.round((done / own.length) * 100) : 0, late: !!p.dueDate && p.dueDate < today }
    }).sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9'))
    const lateProjects = active.filter((p) => p.late)

    const debtors = clients.map((c) => ({ client: c, name: clientName(c), due: amounts(open.filter((r) => r.invoice.clientId === c.id), 'balance') })).filter((d) => d.due.length)

    const attention = []
    const n = (count, one, many) => `${count} ${count === 1 ? one : many}`
    if (overdue.length) attention.push({ id: 'invoices', icon: 'invoice', urgent: true, href: '/dashboard/invoices?status=overdue', text: n(overdue.length, 'invoice is overdue', 'invoices are overdue'), amounts: amounts(overdue, 'balance') })
    if (lateProjects.length) attention.push({ id: 'projects', icon: 'project', urgent: true, href: lateProjects.length === 1 ? `/dashboard/projects/${lateProjects[0].id}` : '/dashboard/projects?status=active', text: lateProjects.length === 1 ? `${lateProjects[0].name} is past its deadline` : `${lateProjects.length} projects are past their deadline` })
    if (lateTasks.length) attention.push({ id: 'tasks', icon: 'task', urgent: true, href: lateTasks.length === 1 ? `/dashboard/projects/${lateTasks[0].projectId}` : '/dashboard/tasks?filter=overdue', text: n(lateTasks.length, 'project task is late', 'project tasks are late') })

    const have = new Set(transactions.map((t) => t.id))
    const unposted = myPay.filter((p) => p.kind === 'paid' && !have.has(entryId(p.id, 'in')))
    if (unposted.length) attention.push({ id: 'pay', icon: 'invoice', href: `/dashboard/projects/${unposted[0].projectId}?tab=money`, text: n(unposted.length, 'payment to you isn’t in your accounts yet', 'payments to you aren’t in your accounts yet'), amounts: unposted })

    return {
      today, projects, clients, active, workTasks, openTasks, lateTasks, overdue, debtors, attention, openInvoices: open,
      invoiced: amounts(billed, 'total'), received: amounts(billed, 'paid'), due: amounts(open, 'balance'), overdueDue: amounts(overdue, 'balance'),
    }
  }, [projects, invoices, clients, tasks, today, transactions, myPay])
}
