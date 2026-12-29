'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeftRight, Camera, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useFinance, isTransferTx } from '../../../context/FinanceContext'
import { usePrivacy } from '../../../context/PrivacyContext'
import { useToast } from '../../../context/ToastContext'
import { formatCurrency, monthLabel } from '../../../utils/formatters'
import TransactionEditSheet from '../../../components/finance/TransactionEditSheet'
import ImportSheet from '../../../components/finance/ImportSheet'
import CaptureSheet from '../../../components/ai/CaptureSheet'
import { formatInvoiceDate } from '../../../lib/invoice'
import { TEAM_ID } from '../../../modules/project/fields'
import { accountHref } from '../../../lib/links'
import ProjectSelect from '../../../modules/money/ProjectSelect'
import { useAllProjects } from '../../../modules/money/useMoneyProjects'
import { Button, Card, Field, Input, PageHeader, SegmentedControl, Select, StatTile } from '../../../components/ui'

const labelCls = 'block text-xs font-semibold mb-1.5'
const labelStyle = { color: 'var(--text-3)' }

/**
 * One ledger.
 *
 * Income and Expenses used to be two pages that were byte-for-byte identical
 * apart from the word "income" — same form, same table, same totals. Nobody
 * thinks "I'll open the income screen"; they think "what happened to my
 * money". So this is one list with a direction filter, and search that works
 * across every month rather than only the one the ledger is parked on.
 */
// useSearchParams needs a Suspense boundary on a statically rendered route.
export default function LedgerPage() {
  return (
    <Suspense fallback={null}>
      <Ledger />
    </Suspense>
  )
}

function Ledger() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const params = useSearchParams()
  const {
    currency,
    ledgerMonthKey,
    setLedgerMonthKey,
    defaultEntryDate,
    expenseCategories,
    incomeCategories,
    otherCategories,
    accounts,
    transactions,
    addTransaction,
    deleteTransaction,
    restoreTransactions,
  } = useFinance()
  const toast = useToast()
  const removeWithUndo = (t) => {
    const res = deleteTransaction(t.id)
    if (res?.removed?.length) toast.show(`Deleted ${t.description || t.category}`, { actionLabel: 'Undo', onAction: () => restoreTransactions(res.removed) })
  }
  const { mask } = usePrivacy()

  // Filters arrive in the URL from drill-downs (a chart bar, an account, a category).
  const [direction, setDirection] = useState(() => (['income', 'expense'].includes(params.get('type')) ? params.get('type') : 'all'))
  const [scope, setScope] = useState(() => (params.get('scope') === 'all' ? 'all' : 'month'))
  const [search, setSearch] = useState(() => params.get('q') || '')
  const [categoryFilter, setCategoryFilter] = useState(() => params.get('category') || '')
  const [accountFilter, setAccountFilter] = useState(() => params.get('account') || '')
  const [projectFilter, setProjectFilter] = useState(() => params.get('project') || '')
  const projects = useAllProjects()
  const projectName = (id) => projects.find((p) => p.id === id)?.name || ''
  const [editing, setEditing] = useState(null)
  const [importOpen, setImportOpen] = useState(false)
  const [captureOpen, setCaptureOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)

  // A month in the link moves the whole app to that month, like the top bar does.
  const monthParam = params.get('month')
  useEffect(() => {
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) setLedgerMonthKey(monthParam)
  }, [monthParam]) // eslint-disable-line react-hooks/exhaustive-deps

  // Follow the month in the top bar so a new entry shows up where you're looking.
  useEffect(() => { setDate(defaultEntryDate) }, [defaultEntryDate])

  const clearFilters = () => {
    setDirection('all'); setCategoryFilter(''); setAccountFilter(''); setProjectFilter(''); setSearch('')
    router.replace('/dashboard/ledger')
  }
  const accountName = (id) => accounts.find((a) => a.id === id)?.name || ''

  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [date, setDate] = useState('')
  const [accountId, setAccountId] = useState('')
  const [projectId, setProjectId] = useState('')
  const [submitError, setSubmitError] = useState('')

  const formCategories =
    type === 'income' ? [...incomeCategories, ...otherCategories] : [...expenseCategories, ...otherCategories]

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return transactions
      .filter((t) => (t.type === 'income' || t.type === 'expense'))
      .filter((t) => (direction === 'all' ? true : t.type === direction))
      .filter((t) => (!categoryFilter || t.category === categoryFilter))
      .filter((t) => (!accountFilter || t.accountId === accountFilter))
      .filter((t) => (!projectFilter || t.projectId === projectFilter))
      // Searching only within one month is what made "what did I spend on food
      // this year" unanswerable, so any query widens the scope automatically.
      .filter((t) => (scope === 'all' || q ? true : String(t.date || '').slice(0, 7) === ledgerMonthKey))
      .filter((t) => {
        if (!q) return true
        return (
          String(t.description || '').toLowerCase().includes(q) ||
          String(t.category || '').toLowerCase().includes(q) ||
          (t.projectId && (projects.find((p) => p.id === t.projectId)?.name || '').toLowerCase().includes(q)) ||
          String(t.amount || '').includes(q)
        )
      })
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
  }, [transactions, direction, scope, search, ledgerMonthKey, categoryFilter, accountFilter, projectFilter, projects])

  const totals = useMemo(() => {
    // Transfers stay listed but don't count as earning or spending.
    const flow = rows.filter((t) => !isTransferTx(t))
    const income = flow.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0)
    const expense = flow.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0)
    return { income, expense, net: income - expense }
  }, [rows])

  const submit = (e) => {
    e.preventDefault()
    setSubmitError('')
    const res = addTransaction({ type, amount, category, description, date, accountId, projectId })
    if (!res.ok) {
      setSubmitError(res.error || 'Failed to add.')
      return
    }
    setAmount('')
    setDescription('')
  }

  if (loading || !user) return null

  const searching = !!search.trim()
  const scopeLabel = searching || scope === 'all' ? 'all time' : monthLabel(ledgerMonthKey)

  return (
    <div className="space-y-5 pb-24 sm:space-y-6">
      <PageHeader
        title="Ledger"
        subtitle={`Everything in and out, ${scopeLabel}`}
        icon={ArrowLeftRight}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setFormOpen((o) => !o)}><Plus className="w-3.5 h-3.5" /> Add</Button>
            <Button size="sm" variant="secondary" onClick={() => setCaptureOpen(true)}><Camera className="w-3.5 h-3.5" /> Scan / speak</Button>
            <Button size="sm" variant="secondary" onClick={() => setImportOpen(true)}><Upload className="w-3.5 h-3.5" /> Import</Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatTile label="In" value={mask(formatCurrency(totals.income, currency))} hint={scopeLabel} />
        <StatTile label="Out" value={mask(formatCurrency(totals.expense, currency))} hint={scopeLabel} />
        <div className="col-span-2 sm:col-span-1"><StatTile
          label="Net"
          value={mask(formatCurrency(totals.net, currency))}
          tone={totals.net >= 0 ? 'positive' : 'negative'}
          hint={`${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}`}
        /></div>
      </div>

      {/* Add */}
      {formOpen && (
      <Card>
        <form onSubmit={submit} className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="md:col-span-2">
            <SegmentedControl
              value={type}
              onChange={(v) => {
                setType(v)
                setCategory('')
              }}
              options={[
                { value: 'expense', label: 'Money out' },
                { value: 'income', label: 'Money in' },
              ]}
            />
          </div>

          <div>
            <label className={labelCls} style={labelStyle}>Amount</label>
            <Input type="number" inputMode="decimal" step="0.01" min="0" value={amount}
              onChange={(e) => setAmount(e.target.value)} required />
          </div>
          <div>
            <label className={labelCls} style={labelStyle}>Category</label>
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Choose…</option>
              {formCategories.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </div>
          <div>
            <label className={labelCls} style={labelStyle}>Date</label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div>
            <label className={labelCls} style={labelStyle}>Account</label>
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.kind === 'credit' ? ' (card)' : ''}</option>)}
            </Select>
          </div>
          <div className="md:col-span-2">
            <label className={labelCls} style={labelStyle}>Note</label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" />
          </div>

          <div className="md:col-span-2"><ProjectSelect value={projectId} onChange={setProjectId} /></div>

          {submitError && (
            <p className="text-sm font-semibold md:col-span-2" style={{ color: 'var(--danger)' }}>{submitError}</p>
          )}

          <div className="flex justify-end md:col-span-2">
            <Button type="submit" style={{ background: type === 'income' ? 'var(--success)' : 'var(--danger)' }}>
              <Plus className="h-4 w-4" />
              Add {type === 'income' ? 'income' : 'expense'}
            </Button>
          </div>
        </form>
      </Card>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--text-3)' }} aria-hidden />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search every month…"
            aria-label="Search transactions"
            style={{ paddingLeft: '2.25rem' }}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Category" style={{ minHeight: 44 }}>
            <option value="">All categories</option>
            {[...new Set([...expenseCategories, ...incomeCategories, ...otherCategories])].map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Select value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)} aria-label="Account" style={{ minHeight: 44 }}>
            <option value="">All accounts</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          {projects.length > 0 && (
            <Select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} aria-label="Project" style={{ minHeight: 44 }}>
              <option value="">All projects</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
        <SegmentedControl
          size="sm"
          label="Money in or out"
          value={direction}
          onChange={setDirection}
          options={[
            { value: 'all', label: 'All' },
            { value: 'income', label: 'In' },
            { value: 'expense', label: 'Out' },
          ]}
        />
        <SegmentedControl
          size="sm"
          value={searching ? 'all' : scope}
          onChange={setScope}
          options={[
            { value: 'month', label: 'This month' },
            { value: 'all', label: 'All time' },
          ]}
        />
        </div>
      </div>

      {(categoryFilter || accountFilter || projectFilter || direction !== 'all' || searching) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-3)' }}>Filtered:</span>
          {direction !== 'all' && <FilterChip label={direction === 'income' ? 'Money in' : 'Money out'} onClear={() => setDirection('all')} />}
          {categoryFilter && <FilterChip label={categoryFilter} onClear={() => setCategoryFilter('')} />}
          {accountFilter && <FilterChip label={accountName(accountFilter) || 'Account'} onClear={() => setAccountFilter('')} />}
          {projectFilter && <FilterChip label={projectName(projectFilter) || 'Project'} onClear={() => setProjectFilter('')} />}
          {searching && <FilterChip label={`“${search.trim()}”`} onClear={() => setSearch('')} />}
          <button type="button" onClick={clearFilters} className="text-xs font-bold underline" style={{ color: 'var(--accent)' }}>Clear all</button>
        </div>
      )}

      {/* Table */}
      <div className="glass-card overflow-hidden" style={{ padding: 0 }}>
        {rows.length === 0 ? (
          <p className="px-5 py-6 text-sm" style={{ color: 'var(--text-3)' }}>
            {searching ? `Nothing matches “${search.trim()}”.` : 'Nothing here yet.'}
          </p>
        ) : (
          <>
          {/* Phones: one row per entry, tap to change it */}
          <ul className="sm:hidden">
            {rows.map((t) => (
              <li key={t.id} className="relative flex min-h-[60px] items-center gap-3 border-t px-4 py-2.5 first:border-t-0" style={{ borderColor: 'var(--card-border)' }}>
                <span className="min-w-0 flex-1">
                  <button type="button" onClick={() => setEditing(t)} className="block max-w-full truncate text-left text-sm font-semibold after:absolute after:inset-0" style={{ color: 'var(--text-1)' }}>{t.description || t.category}</button>
                  <span className="block truncate text-xs" style={{ color: 'var(--text-2)' }}>{[formatInvoiceDate(t.date), t.description && t.category, accountName(t.accountId)].filter(Boolean).join(' · ')}</span>
                  {projectName(t.projectId) && <Link href={`/dashboard/projects/${t.projectId}${TEAM_ID.test(t.projectId) ? '?tab=money' : ''}`} className="relative z-10 inline-block py-1 text-xs font-semibold" style={{ color: 'var(--accent)' }}>{projectName(t.projectId)}</Link>}
                </span>
                <span className="shrink-0 text-sm font-bold tabular-nums" style={{ color: t.type === 'income' ? 'var(--success)' : 'var(--danger)' }}>{mask(`${t.type === 'income' ? '+' : '−'}${formatCurrency(Number(t.amount || 0), currency)}`)}</span>
              </li>
            ))}
          </ul>
          <div className="scroll-touch hidden overflow-x-auto sm:block">
            <table className="min-w-full text-sm">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--card-border)' }}>
                  {['Date', 'Category', 'Note', 'Amount', ''].map((h) => (
                    <th key={h}
                      className={`px-4 py-3 text-left text-xs font-semibold ${h === '' ? 'text-right' : ''}`}
                      style={{ color: 'var(--text-3)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} onClick={() => setEditing(t)} className="cursor-pointer transition-colors hover:bg-[var(--input-bg)]" style={{ borderBottom: '1px solid var(--card-border)' }}>
                    <td className="whitespace-nowrap px-4 py-3 text-xs" style={{ color: 'var(--text-3)' }}>{formatInvoiceDate(t.date)}</td>
                    <td className="px-4 py-3" style={{ color: 'var(--text-1)' }}>
                      <span className="font-semibold">{t.category}</span>
                      {accountName(t.accountId) && (
                        <Link href={accountHref(accounts.find((a) => a.id === t.accountId))} onClick={(e) => e.stopPropagation()}
                          className="block text-[11px] hover:underline" style={{ color: 'var(--text-3)' }}>
                          {accountName(t.accountId)}
                        </Link>
                      )}
                      {projectName(t.projectId) && (
                        <Link href={`/dashboard/projects/${t.projectId}${TEAM_ID.test(t.projectId) ? '?tab=money' : ''}`} onClick={(e) => e.stopPropagation()} className="block text-[11px] font-semibold hover:underline" style={{ color: 'var(--accent)' }}>{projectName(t.projectId)}</Link>
                      )}
                    </td>
                    <td className="max-w-[220px] truncate px-4 py-3" style={{ color: 'var(--text-2)' }}>
                      {t.description || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-bold tabular-nums"
                      style={{ color: t.type === 'income' ? 'var(--success)' : 'var(--danger)' }}>
                      {mask(`${t.type === 'income' ? '+' : '−'}${formatCurrency(Number(t.amount || 0), currency)}`)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="ml-auto flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button type="button" onClick={() => setEditing(t)} aria-label="Edit entry"
                          className="flex h-8 w-8 items-center justify-center rounded-lg transition-opacity hover:opacity-70"
                          style={{ background: 'var(--input-bg)', color: 'var(--text-2)' }}>
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => removeWithUndo(t)} aria-label="Delete entry"
                          className="flex h-8 w-8 items-center justify-center rounded-lg transition-opacity hover:opacity-70"
                          style={{ background: 'rgba(220,38,38,0.08)', color: 'var(--danger)' }}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {importOpen && <ImportSheet open onClose={() => setImportOpen(false)} defaultAccountId={accountFilter || undefined} />}
      {captureOpen && <CaptureSheet open onClose={() => setCaptureOpen(false)} />}
      <TransactionEditSheet open={!!editing} tx={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function FilterChip({ label, onClear }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full pl-3 pr-1.5 py-1 text-xs font-bold"
      style={{ background: 'rgba(var(--accent-rgb),0.10)', color: 'var(--accent)' }}>
      {label}
      <button type="button" onClick={onClear} aria-label={`Remove ${label} filter`} className="rounded-full p-0.5 hover:opacity-70"><X className="w-3 h-3" /></button>
    </span>
  )
}
