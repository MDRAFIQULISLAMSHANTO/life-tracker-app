'use client'

import { createContext, useContext, useMemo } from 'react'
import { useSyncedDoc } from '../hooks/useSyncedDoc'
import { todayKey } from '../lib/growthMath'
import { invoiceTotals, nextInvoiceNumber, normalizeInvoiceFields, normalizeParty, round2 } from '../lib/invoice'

/**
 * Client work: clients, projects and invoices.
 *
 * Tasks are NOT here: a project's tasks live in the one task list
 * (DashboardTodayContext) under its `projectId`, so they also show up in Tasks,
 * reminders and the daily plan. Growth "projects" are personal goals and stay
 * separate.
 */
const PATH = ['liver', 'work']
const arr = (v) => (Array.isArray(v) ? v : [])
const str = (v, max = 300) => String(v ?? '').trim().slice(0, max)
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '')

export const PROJECT_STATUS = {
  active: { label: 'Active', color: 'var(--accent)' },
  hold: { label: 'On hold', color: 'var(--warning)' },
  done: { label: 'Completed', color: 'var(--success)' },
}

function safeId(prefix) {
  const r = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(16).slice(2)}`
  return `${prefix}_${r}`
}

function normalizeClient(raw) {
  return { id: raw.id || safeId('cl'), ...normalizeParty(raw), createdAt: raw.createdAt || new Date().toISOString() }
}

function normalizeProject(raw) {
  return {
    id: raw.id || safeId('pr'),
    name: str(raw.name, 160) || 'Untitled project',
    clientId: raw.clientId || null,
    status: PROJECT_STATUS[raw.status] ? raw.status : 'active',
    description: str(raw.description, 3000),
    price: Math.max(0, round2(raw.price)),
    currency: /^[A-Z]{3}$/.test(raw.currency || '') ? raw.currency : 'BDT',
    startDate: isDate(raw.startDate) ? raw.startDate : '',
    dueDate: isDate(raw.dueDate) ? raw.dueDate : '',
    createdAt: raw.createdAt || new Date().toISOString(),
  }
}

/** The client side of a team project. It lives here, in my own account, so nobody else in the project can see it. */
function normalizeDeal(raw) {
  return {
    id: String(raw.id),
    clientId: raw.clientId || null,
    price: Math.max(0, round2(raw.price)),
    currency: /^[A-Z]{3}$/.test(raw.currency || '') ? raw.currency : 'BDT',
  }
}

function normalizeInvoice(raw) {
  return {
    id: raw.id || safeId('in'),
    ...normalizeInvoiceFields(raw, todayKey()),
    clientId: raw.clientId || null,
    projectId: raw.projectId || null,
    status: ['draft', 'sent', 'cancelled'].includes(raw.status) ? raw.status : 'draft',
    sentAt: raw.sentAt || null,
    shareToken: raw.shareToken || null,
    sharedKey: raw.sharedKey || null,
    payments: arr(raw.payments).map((p) => ({
      id: p?.id || safeId('pay'),
      amount: Math.max(0, round2(p?.amount)),
      date: isDate(p?.date) ? p.date : todayKey(),
      note: str(p?.note),
      txId: p?.txId || null,
    })).filter((p) => p.amount > 0),
    createdAt: raw.createdAt || new Date().toISOString(),
  }
}

function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const items = (v) => arr(v).filter((x) => x && typeof x === 'object')
  return {
    version: 1,
    profile: {
      ...normalizeParty(r.profile),
      paymentDetails: str(r.profile?.paymentDetails, 1000),
      invoicePrefix: str(r.profile?.invoicePrefix, 20) || 'INV-',
      defaultNotes: str(r.profile?.defaultNotes, 2000),
      dueDays: Math.min(365, Math.max(0, Math.floor(Number(r.profile?.dueDays ?? 14)) || 0)),
    },
    clients: items(r.clients).map(normalizeClient),
    projects: items(r.projects).map(normalizeProject),
    deals: items(r.deals).filter((d) => d.id).map(normalizeDeal),
    invoices: items(r.invoices).map(normalizeInvoice),
  }
}

const WorkContext = createContext(null)
const fail = (error) => ({ ok: false, error })
const upsert = (list, item) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list])

export function WorkProvider({ children }) {
  const { state, setState, hydrated } = useSyncedDoc({ storageKey: 'livio_work_v1', path: PATH, normalize })

  const value = useMemo(() => {
    const { clients, projects, deals, invoices, profile } = state
    const patchInvoice = (id, fn) =>
      setState((s) => ({ ...s, invoices: s.invoices.map((i) => (i.id === id ? normalizeInvoice({ ...i, ...fn(i) }) : i)) }))

    return {
      ...state,
      hydrated,
      suggestedNumber: nextInvoiceNumber(profile.invoicePrefix, invoices),

      saveProfile: (patch) => {
        setState((s) => normalize({ ...s, profile: { ...s.profile, ...patch } }))
        return { ok: true }
      },

      saveClient: (payload) => {
        const existing = clients.find((c) => c.id === payload.id)
        const client = normalizeClient({ ...existing, ...payload })
        if (!client.name && !client.company) return fail('Enter a name or a company.')
        if (client.email && !/^\S+@\S+\.\S+$/.test(client.email)) return fail('That email address looks wrong.')
        setState((s) => ({ ...s, clients: upsert(s.clients, client) }))
        return { ok: true, client }
      },

      deleteClient: (id) => {
        if ([...projects, ...deals].some((p) => p.clientId === id) || invoices.some((i) => i.clientId === id)) {
          return fail('This client has projects or invoices, so it can’t be deleted.')
        }
        setState((s) => ({ ...s, clients: s.clients.filter((c) => c.id !== id) }))
        return { ok: true }
      },

      saveProject: (payload) => {
        if (!str(payload.name)) return fail('Project name is required.')
        if (payload.startDate && payload.dueDate && payload.dueDate < payload.startDate) return fail('The deadline is before the start date.')
        const project = normalizeProject({ ...projects.find((p) => p.id === payload.id), ...payload })
        setState((s) => ({ ...s, projects: upsert(s.projects, project) }))
        return { ok: true, project }
      },

      saveDeal: (payload) => {
        const deal = normalizeDeal({ ...deals.find((d) => d.id === payload.id), ...payload })
        setState((s) => ({ ...s, deals: upsert(s.deals, deal) }))
        return { ok: true, deal }
      },

      /** Invoices are financial records: they block deletion rather than vanish with the project. */
      deleteProject: (id) => {
        if (invoices.some((i) => i.projectId === id)) return fail('This project has invoices. Mark it completed instead.')
        setState((s) => ({ ...s, projects: s.projects.filter((p) => p.id !== id) }))
        return { ok: true }
      },

      saveInvoice: (payload) => {
        const existing = invoices.find((i) => i.id === payload.id)
        const client = clients.find((c) => c.id === payload.clientId)
        if (!client) return fail('Choose a client.')
        const lines = arr(payload.lines).filter((l) => str(l.description) || Number(l.rate) > 0)
        if (!lines.length) return fail('Add at least one item.')
        if (lines.some((l) => !str(l.description))) return fail('Every item needs a description.')
        const number = str(payload.number, 40) || nextInvoiceNumber(profile.invoicePrefix, invoices)
        if (invoices.some((i) => i.id !== existing?.id && i.number.toLowerCase() === number.toLowerCase())) return fail(`Invoice number ${number} is already used.`)
        // The client's details are copied in, so an old invoice doesn't change when the client later moves.
        const invoice = normalizeInvoice({ ...existing, ...payload, number, lines, billTo: client })
        if (invoice.dueDate && invoice.dueDate < invoice.issueDate) return fail('The due date is before the invoice date.')
        const t = invoiceTotals(invoice)
        if (t.total <= 0) return fail('The total must be more than 0.')
        if (t.balance < 0) return fail('The total can’t be less than what’s already been paid.')
        if (t.paid > 0 && existing && invoice.currency !== existing.currency) return fail('The currency can’t change after a payment.')
        setState((s) => ({ ...s, invoices: upsert(s.invoices, invoice) }))
        return { ok: true, invoice }
      },

      setInvoiceStatus: (id, status) => {
        patchInvoice(id, (i) => ({ status, sentAt: status === 'sent' ? i.sentAt || new Date().toISOString() : i.sentAt }))
        return { ok: true }
      },

      setInvoiceShare: (id, { token, key }) => patchInvoice(id, () => ({ shareToken: token, sharedKey: key })),

      addPayment: (id, payload) => {
        const invoice = invoices.find((i) => i.id === id)
        if (!invoice) return fail('Invoice not found.')
        const amount = round2(payload.amount)
        if (!(amount > 0)) return fail('Amount must be more than 0.')
        const { balance } = invoiceTotals(invoice)
        if (amount > balance) return fail(`Only ${balance} is still due.`)
        const payment = { id: safeId('pay'), amount, date: payload.date, note: payload.note, txId: payload.txId || null }
        patchInvoice(id, (i) => ({
          payments: [...i.payments, payment],
          status: i.status === 'draft' ? 'sent' : i.status,
        }))
        return { ok: true }
      },

      removePayment: (id, paymentId) => {
        patchInvoice(id, (i) => ({ payments: i.payments.filter((p) => p.id !== paymentId) }))
        return { ok: true }
      },

      deleteInvoice: (id) => {
        const invoice = invoices.find((i) => i.id === id)
        if (invoice?.payments.length) return fail('This invoice has payments. Remove them first, or cancel the invoice.')
        setState((s) => ({ ...s, invoices: s.invoices.filter((i) => i.id !== id) }))
        return { ok: true }
      },
    }
  }, [state, setState, hydrated])

  return <WorkContext.Provider value={value}>{children}</WorkContext.Provider>
}

export function useWork() {
  const ctx = useContext(WorkContext)
  if (!ctx) throw new Error('useWork must be used within a WorkProvider')
  return ctx
}

export const clientName = (c) => c?.company || c?.name || ''
