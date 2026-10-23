'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Copy, Download, FileSpreadsheet, Link2, RotateCcw, Sheet as SheetIcon, Upload } from 'lucide-react'
import { useFinance } from '../../context/FinanceContext'
import { formatCurrency } from '../../utils/formatters'
import { Badge, Button, Field, Input, SegmentedControl, Select, Sheet } from '../ui'
import { downloadTemplate, fileToMatrix, parseMatrix } from '../../lib/importFinance'
import { connectGoogle, isGoogleConnected, listTabs, parseSheetUrl, readTab } from '../../lib/googleSheets'

const LAST_SHEET_KEY = 'livio_import_last_sheet'

function readLast() {
  try { return JSON.parse(localStorage.getItem(LAST_SHEET_KEY) || 'null') } catch { return null }
}
function writeLast(v) {
  try { localStorage.setItem(LAST_SHEET_KEY, JSON.stringify(v)) } catch { /* private mode */ }
}

const STATUS = {
  ok: { label: 'New', color: 'var(--success)' },
  duplicate: { label: 'Duplicate', color: 'var(--text-3)' },
  error: { label: 'Error', color: 'var(--danger)' },
}

/**
 * Import income & expenses from an Excel/CSV file or a Google Sheet.
 * Nothing is written until the preview is confirmed; every import is tagged
 * so it can be undone in one tap.
 */
export default function ImportSheet({ open, onClose, defaultAccountId, initialFile }) {
  const { accounts, transactions, expenseCategories, incomeCategories, currency, importTransactionsFromRows, undoImport } = useFinance()
  const fileRef = useRef(null)

  const [source, setSource] = useState('file')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [matrix, setMatrix] = useState(null)
  const [origin, setOrigin] = useState('')
  const [skipDupes, setSkipDupes] = useState(true)
  const [done, setDone] = useState(null) // { importId, inserted }
  // Where rows without an Account column go — e.g. a whole card statement onto that card.
  const [targetAccount, setTargetAccount] = useState(defaultAccountId || '')

  // File workbook (multi-sheet)
  const [workbook, setWorkbook] = useState(null)

  // Google
  const last = useMemo(readLast, [])
  const [sheetUrl, setSheetUrl] = useState(last?.url || '')
  const [gTabs, setGTabs] = useState(null) // { id, title, tabs }
  const [gTab, setGTab] = useState(last?.tab || '')
  const [connected, setConnected] = useState(isGoogleConnected())

  const parsed = useMemo(
    () => (matrix ? parseMatrix(matrix, { accounts, existing: transactions }) : null),
    [matrix, accounts, transactions]
  )
  const counts = useMemo(() => {
    const c = { ok: 0, duplicate: 0, error: 0, unknownAccount: 0, in: 0, out: 0 }
    parsed?.rows?.forEach((r) => {
      c[r.status]++
      if (r.unknownAccount) c.unknownAccount++
      if (r.status === 'ok' || (r.status === 'duplicate' && !skipDupes)) {
        if (r.tx.type === 'income') c.in += r.tx.amount
        else c.out += r.tx.amount
      }
    })
    return c
  }, [parsed, skipDupes])
  const toImport = parsed?.rows?.filter((r) => r.status === 'ok' || (r.status === 'duplicate' && !skipDupes)) || []

  const reset = () => { setMatrix(null); setError(''); setDone(null); setWorkbook(null) }

  const onFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    reset()
    setBusy(true)
    try {
      const res = await fileToMatrix(file)
      setMatrix(res.matrix)
      setOrigin(file.name)
      if (res.readSheet && res.sheets.length > 1) setWorkbook({ ...res, current: res.sheet })
    } catch (err) {
      setError(err?.message || 'Could not read that file.')
    }
    setBusy(false)
  }

  const connect = async () => {
    setError('')
    setBusy(true)
    try {
      await connectGoogle({ force: true })
      setConnected(true)
      if (parseSheetUrl(sheetUrl)) await loadTabs()
    } catch (err) {
      setError(err?.message || 'Google sign-in failed.')
    }
    setBusy(false)
  }

  const loadTabs = async () => {
    const ref = parseSheetUrl(sheetUrl)
    if (!ref) { setError('Paste the full Google Sheets link (docs.google.com/spreadsheets/d/…).'); return }
    setError('')
    setBusy(true)
    try {
      const info = await listTabs(ref.id)
      setConnected(true)
      setGTabs({ id: ref.id, ...info })
      const pick = info.tabs.find((t) => t.id === ref.gid)?.title
        || info.tabs.find((t) => t.title === gTab)?.title
        || info.tabs.find((t) => /transactions/i.test(t.title))?.title
        || info.tabs[0]?.title || ''
      setGTab(pick)
      if (pick) await loadTab(ref.id, pick, info.title)
    } catch (err) {
      setError(err?.message || 'Could not open that sheet.')
    }
    setBusy(false)
  }

  const loadTab = async (id, title, bookTitle = gTabs?.title) => {
    setMatrix(null)
    setDone(null)
    const values = await readTab(id, title)
    setMatrix(values)
    setOrigin(`${bookTitle || 'Google Sheet'} › ${title}`)
    writeLast({ url: sheetUrl, tab: title })
  }

  // A file handed over (e.g. attached in the AI chat) opens straight into its preview.
  const handedRef = useRef(null)
  useEffect(() => {
    if (!initialFile || handedRef.current === initialFile) return
    handedRef.current = initialFile
    onFile({ target: { files: [initialFile], value: '' } })
  }, [initialFile]) // eslint-disable-line react-hooks/exhaustive-deps

  const doImport = () => {
    const importId = `imp_${Date.now()}`
    const res = importTransactionsFromRows(toImport.map((r) => ({ ...r.tx, accountId: r.tx.accountId || targetAccount || undefined })), { importId })
    if (!res.ok) { setError(res.error || 'Import failed.'); return }
    setDone({ importId, inserted: res.inserted })
  }

  const templateArgs = { accounts, expenseCategories, incomeCategories }

  return (
    <Sheet open={open} onClose={onClose} title="Import income & expenses" maxWidth={720}>
      <div className="flex flex-col gap-4">
        {/* Templates */}
        <div className="rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
          <p className="text-xs flex-1" style={{ color: 'var(--text-2)' }}>
            Columns: <strong style={{ color: 'var(--text-1)' }}>Date, Type, Amount, Category, Description, Account</strong>. The template already lists your accounts and categories.
          </p>
          <div className="flex gap-2 shrink-0">
            <Button size="sm" variant="secondary" onClick={() => downloadTemplate('xlsx', templateArgs)}><Download className="w-3.5 h-3.5" /> Excel</Button>
            <Button size="sm" variant="secondary" onClick={() => downloadTemplate('csv', templateArgs)}><Download className="w-3.5 h-3.5" /> CSV</Button>
          </div>
        </div>

        <SegmentedControl
          value={source}
          onChange={(v) => { setSource(v); reset() }}
          options={[{ value: 'file', label: 'Excel / CSV file' }, { value: 'google', label: 'Google Sheets' }]}
        />

        {source === 'file' ? (
          <div>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.tsv,text/csv" className="hidden" onChange={onFile} />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={busy}
              className="w-full rounded-2xl py-8 flex flex-col items-center gap-2 transition-opacity hover:opacity-80"
              style={{ border: '2px dashed var(--card-border)', color: 'var(--text-2)' }}>
              <Upload className="w-6 h-6" style={{ color: 'var(--accent)' }} />
              <span className="text-sm font-bold" style={{ color: 'var(--text-1)' }}>{busy ? 'Reading…' : 'Choose .xlsx, .xls or .csv'}</span>
              <span className="text-xs">Bank statement exports work too — Debit/Credit columns are understood.</span>
            </button>
            {workbook && (
              <div className="mt-3">
                <Field label="Sheet in this workbook">
                  <Select value={workbook.current} onChange={(e) => { setWorkbook((w) => ({ ...w, current: e.target.value })); setMatrix(workbook.readSheet(e.target.value)); setDone(null) }}>
                    {workbook.sheets.map((n) => <option key={n}>{n}</option>)}
                  </Select>
                </Field>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl p-3 text-xs space-y-1" style={{ background: 'rgba(var(--accent-rgb),0.06)', border: '1px solid rgba(var(--accent-rgb),0.15)', color: 'var(--text-2)' }}>
              <p className="font-bold" style={{ color: 'var(--text-1)' }}>Using the template in Google Sheets</p>
              <p>1. Download the Excel template above. 2. In Google Drive: <em>New → File upload</em>, then open it with Google Sheets. 3. Fill rows, then paste that sheet&apos;s link here.</p>
              <p>Livio only gets <strong>read-only</strong> access, only while this tab is open. Nothing is stored.</p>
            </div>
            <Field label="Google Sheets link">
              <div className="flex gap-2">
                <Input value={sheetUrl} onChange={(e) => setSheetUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" />
                <Button onClick={connected ? loadTabs : connect} disabled={busy}>
                  {connected ? <><Link2 className="w-4 h-4" /> Open</> : <><SheetIcon className="w-4 h-4" /> Connect</>}
                </Button>
              </div>
            </Field>
            {!connected && <p className="text-xs" style={{ color: 'var(--text-3)' }}>Connect opens a Google window — pick the account that can see the sheet.</p>}
            {gTabs && gTabs.tabs.length > 1 && (
              <Field label={`Tab in “${gTabs.title}”`}>
                <Select value={gTab} onChange={async (e) => {
                  setGTab(e.target.value); setBusy(true)
                  try { await loadTab(gTabs.id, e.target.value) } catch (err) { setError(err.message) }
                  setBusy(false)
                }}>
                  {gTabs.tabs.map((t) => <option key={t.id} value={t.title}>{t.title}</option>)}
                </Select>
              </Field>
            )}
            {last?.url && gTabs && (
              <p className="text-[11px]" style={{ color: 'var(--text-3)' }}>Re-importing the same sheet later is safe — rows already in your ledger are skipped as duplicates.</p>
            )}
          </div>
        )}

        {error && (
          <p className="text-sm font-semibold flex items-start gap-2" style={{ color: 'var(--danger)' }}>
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
          </p>
        )}

        {parsed && !parsed.ok && <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{parsed.error}</p>}

        {parsed?.ok && !done && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <FileSpreadsheet className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span className="text-sm font-bold truncate" style={{ color: 'var(--text-1)' }}>{origin}</span>
              <Badge color="var(--success)">{counts.ok} new</Badge>
              {counts.duplicate > 0 && <Badge color="var(--text-2)">{counts.duplicate} duplicate</Badge>}
              {counts.error > 0 && <Badge color="var(--danger)">{counts.error} with errors</Badge>}
            </div>
            <Field label="Rows without an account go to">
              <Select value={targetAccount} onChange={(e) => setTargetAccount(e.target.value)}>
                <option value="">{accounts.find((a) => a.kind !== 'credit')?.name || accounts[0]?.name} (default)</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.kind === 'credit' ? ' (card)' : ''}</option>)}
              </Select>
            </Field>
            {counts.unknownAccount > 0 && (
              <p className="text-xs" style={{ color: 'var(--warning)' }}>
                {counts.unknownAccount} row(s) name an account you don&apos;t have — they go to the account above.
              </p>
            )}
            <div className="scroll-touch overflow-auto rounded-xl" style={{ maxHeight: 320, border: '1px solid var(--card-border)' }}>
              <table className="w-full text-xs">
                <thead style={{ position: 'sticky', top: 0, background: 'var(--surface)' }}>
                  <tr style={{ color: 'var(--text-3)' }}>
                    {['Row', 'Date', 'Type', 'Amount', 'Category', 'Description', 'Account', ''].map((h) => (
                      <th key={h} className="text-left font-bold px-3 py-2 whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parsed.rows.slice(0, 300).map((r) => (
                    <tr key={r.line} style={{ borderTop: '1px solid var(--card-border)', opacity: r.status === 'duplicate' && skipDupes ? 0.5 : 1 }}>
                      <td className="px-3 py-1.5 tabular-nums" style={{ color: 'var(--text-3)' }}>{r.line}</td>
                      {r.status === 'error' ? (
                        <td colSpan={6} className="px-3 py-1.5" style={{ color: 'var(--danger)' }}>{r.reason}</td>
                      ) : (
                        <>
                          <td className="px-3 py-1.5 whitespace-nowrap tabular-nums" style={{ color: 'var(--text-1)' }}>{r.tx.date}</td>
                          <td className="px-3 py-1.5" style={{ color: 'var(--text-1)' }}>{r.tx.type}</td>
                          <td className="px-3 py-1.5 tabular-nums font-bold whitespace-nowrap" style={{ color: 'var(--text-1)' }}>{formatCurrency(r.tx.amount, currency)}</td>
                          <td className="px-3 py-1.5 whitespace-nowrap" style={{ color: 'var(--text-2)' }}>{r.tx.category}</td>
                          <td className="px-3 py-1.5 max-w-[180px] truncate" style={{ color: 'var(--text-2)' }}>{r.tx.description}</td>
                          <td className="px-3 py-1.5 whitespace-nowrap" style={{ color: r.unknownAccount ? 'var(--warning)' : 'var(--text-2)' }}>{r.accountName || accounts.find((a) => a.id === targetAccount)?.name || 'default'}</td>
                        </>
                      )}
                      <td className="px-3 py-1.5"><span className="text-[10px] font-bold whitespace-nowrap" style={{ color: STATUS[r.status].color }}>{STATUS[r.status].label}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {counts.duplicate > 0 && (
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer" style={{ color: 'var(--text-1)' }}>
                <input type="checkbox" checked={skipDupes} onChange={(e) => setSkipDupes(e.target.checked)} />
                Skip duplicates (same date, type, amount and description)
              </label>
            )}
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs tabular-nums" style={{ color: 'var(--text-2)' }}>
                In {formatCurrency(counts.in, currency)} · Out {formatCurrency(counts.out, currency)}
              </p>
              <Button onClick={doImport} disabled={!toImport.length}>Import {toImport.length} row{toImport.length === 1 ? '' : 's'}</Button>
            </div>
          </>
        )}

        {done && (
          <div className="rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3" style={{ background: 'color-mix(in srgb, var(--success) 10%, transparent)', border: '1px solid var(--card-border)' }}>
            <div className="flex items-center gap-2 flex-1">
              <CheckCircle2 className="w-5 h-5" style={{ color: 'var(--success)' }} />
              <span className="text-sm font-bold" style={{ color: 'var(--text-1)' }}>Imported {done.inserted} transaction{done.inserted === 1 ? '' : 's'}.</span>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => { undoImport(done.importId); setDone(null) }}><RotateCcw className="w-3.5 h-3.5" /> Undo</Button>
              <Button size="sm" onClick={onClose}>Done</Button>
            </div>
          </div>
        )}
        {parsed?.ok && parsed.rows.length > 300 && <p className="text-[11px]" style={{ color: 'var(--text-3)' }}><Copy className="inline w-3 h-3" /> Showing first 300 of {parsed.rows.length} rows; all are imported.</p>}
      </div>
    </Sheet>
  )
}
