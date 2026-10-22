import * as XLSX from 'xlsx'

/**
 * One importer for every source — an .xlsx/.xls/.csv file or a Google Sheet.
 * Each source is reduced to a plain 2-D array of cells first, then this file
 * maps it to transactions, so the rules (headers, dates, types, accounts,
 * duplicates) are identical whichever way the data arrived.
 */

export const TEMPLATE_COLUMNS = ['Date', 'Type', 'Amount', 'Category', 'Description', 'Account']

// Bank exports and hand-made sheets name columns every which way.
const ALIASES = {
  date: ['date', 'transaction date', 'txn date', 'posting date', 'value date', 'day'],
  type: ['type', 'direction', 'kind', 'in/out', 'transaction type'],
  amount: ['amount', 'amt', 'value', 'sum', 'total'],
  debit: ['debit', 'withdrawal', 'money out', 'out', 'spent', 'expense'],
  credit: ['credit', 'deposit', 'money in', 'in', 'received', 'income'],
  category: ['category', 'cat', 'group', 'head'],
  description: ['description', 'details', 'note', 'notes', 'memo', 'narration', 'particulars', 'remarks', 'title'],
  account: ['account', 'account name', 'wallet', 'paid from', 'source'],
  accountId: ['accountid', 'account id', 'account_id'],
  sourceLoanId: ['sourceloanid', 'source loan id', 'source_loan_id'],
}

const norm = (h) => String(h ?? '').trim().toLowerCase().replace(/[_\s]+/g, ' ')

function mapHeaders(row) {
  const cols = {}
  row.forEach((h, i) => {
    const k = norm(h)
    for (const [field, names] of Object.entries(ALIASES)) {
      if (cols[field] === undefined && names.some((n) => n.replace(/_/g, ' ') === k)) cols[field] = i
    }
  })
  return cols
}

const pad = (n) => String(n).padStart(2, '0')

/** Local calendar date — never toISOString(), which shifts a midnight date back a day east of UTC. */
function localIso(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }

/**
 * Accepts Excel date cells/serials, ISO, D/M/YYYY (the default reading of
 * 03/04/2026 is 3 April — day first, as written in Bangladesh and most of the
 * world), M/D/YYYY when the first part can't be a month, and "5 Oct 2026".
 */
export function parseDate(cell) {
  if (cell == null || cell === '') return ''
  if (cell instanceof Date && !isNaN(cell.getTime())) return localIso(cell)
  if (typeof cell === 'number' && cell > 20000 && cell < 80000) {
    const utc = new Date(Math.round((cell - 25569) * 86400000))
    return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`
  }
  const s = String(cell).trim()
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (m) return valid(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/)
  if (m) {
    let [a, b, y] = [+m[1], +m[2], +m[3]]
    if (y < 100) y += 2000
    if (b > 12 && a <= 12) [a, b] = [b, a] // clearly M/D
    return valid(y, b, a)
  }
  m = s.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[A-Za-z]*[\s-,]+(\d{2,4})$/)
  if (m && MONTHS[m[2].toLowerCase()]) {
    let y = +m[3]
    if (y < 100) y += 2000
    return valid(y, MONTHS[m[2].toLowerCase()], +m[1])
  }
  const t = Date.parse(s)
  return Number.isNaN(t) ? '' : localIso(new Date(t))
}

function valid(y, mo, d) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return ''
  const dt = new Date(y, mo - 1, d)
  return dt.getMonth() === mo - 1 ? localIso(dt) : ''
}

function parseAmount(cell) {
  if (typeof cell === 'number') return cell
  const s = String(cell ?? '').trim()
  if (!s) return NaN
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s)
  const n = parseFloat(s.replace(/[^0-9.]/g, ''))
  return Number.isFinite(n) ? (neg ? -n : n) : NaN
}

function parseType(cell) {
  const t = norm(cell)
  if (['income', 'in', 'inc', 'credit', 'cr', 'received', 'money in', '+'].includes(t)) return 'income'
  if (['expense', 'out', 'exp', 'debit', 'dr', 'spent', 'money out', '-'].includes(t)) return 'expense'
  if (t === 'loan') return 'loan'
  return ''
}

/** Same day, direction, amount and description = already in the ledger. */
export function dupKey(t) {
  return [t.date, t.type, Number(t.amount).toFixed(2), norm(t.description)].join('|')
}

/**
 * @param matrix   rows of cells; first non-empty row is the header
 * @param accounts the user's accounts, for matching the Account column by name
 * @param existing existing transactions, for duplicate flags
 * @returns {{ ok, error?, rows: Array<{line, status, reason?, tx?}>, columns }}
 *   status is 'ok' | 'duplicate' | 'error'.
 */
export function parseMatrix(matrix, { accounts = [], existing = [] } = {}) {
  const start = matrix.findIndex((r) => Array.isArray(r) && r.some((c) => c !== '' && c != null))
  if (start < 0) return { ok: false, error: 'The sheet is empty.', rows: [] }
  const cols = mapHeaders(matrix[start])
  const hasAmount = cols.amount !== undefined || cols.debit !== undefined || cols.credit !== undefined
  if (cols.date === undefined || !hasAmount) {
    return {
      ok: false,
      rows: [],
      error: 'Row 1 needs at least a Date column and an Amount column (or Debit/Credit columns). Download the template to see the layout.',
    }
  }

  const byName = new Map(accounts.map((a) => [norm(a.name), a]))
  const byId = new Map(accounts.map((a) => [a.id, a]))
  const seen = new Set(existing.map(dupKey))
  const inFile = new Set()
  const out = []

  for (let r = start + 1; r < matrix.length; r++) {
    const line = matrix[r] || []
    if (!line.some((c) => c !== '' && c != null)) continue
    const cell = (k) => (cols[k] !== undefined ? line[cols[k]] : '')
    const fail = (reason) => out.push({ line: r + 1, status: 'error', reason, raw: line })

    const date = parseDate(cell('date'))
    if (!date) { fail(`Date "${cell('date')}" not understood`); continue }

    let type = cols.type !== undefined ? parseType(cell('type')) : ''
    let amount
    if (cols.amount !== undefined) {
      amount = parseAmount(cell('amount'))
      if (!type && Number.isFinite(amount)) type = amount < 0 ? 'expense' : 'income'
    } else {
      const debit = parseAmount(cell('debit'))
      const credit = parseAmount(cell('credit'))
      if (Number.isFinite(debit) && debit !== 0) { amount = debit; type = type || 'expense' }
      else if (Number.isFinite(credit) && credit !== 0) { amount = credit; type = type || 'income' }
    }
    amount = Math.abs(amount)
    if (!Number.isFinite(amount) || amount <= 0) { fail('Amount missing or zero'); continue }
    if (!type) { fail(`Type "${cell('type')}" should be income or expense`); continue }

    const accName = String(cell('account') ?? '').trim()
    const accId = String(cell('accountId') ?? '').trim()
    const acc = (accId && byId.get(accId)) || (accName && byName.get(norm(accName))) || null

    const tx = {
      date,
      type,
      amount: Math.round(amount * 100) / 100,
      category: String(cell('category') ?? '').trim() || 'Other',
      description: String(cell('description') ?? '').trim(),
      accountId: acc?.id,
      sourceLoanId: String(cell('sourceLoanId') ?? '').trim() || undefined,
    }
    const key = dupKey(tx)
    const row = { line: r + 1, tx, accountName: acc?.name || '', unknownAccount: !!accName && !acc }
    row.status = seen.has(key) || inFile.has(key) ? 'duplicate' : 'ok'
    if (seen.has(key)) row.reason = 'Already in your ledger'
    else if (inFile.has(key)) row.reason = 'Repeated in this file'
    inFile.add(key)
    out.push(row)
  }
  return { ok: true, rows: out, columns: cols }
}

/** File → matrix. CSV is read as text so its dates stay as written (no US-order guessing). */
export async function fileToMatrix(file) {
  const name = file.name.toLowerCase()
  if (name.endsWith('.csv') || name.endsWith('.tsv') || file.type === 'text/csv') {
    const text = await file.text()
    const wb = XLSX.read(text, { type: 'string', raw: true, FS: name.endsWith('.tsv') ? '\t' : undefined })
    const ws = wb.Sheets[wb.SheetNames[0]]
    return { sheets: wb.SheetNames, matrix: XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true }) }
  }
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
  const pick = wb.SheetNames.find((n) => /transactions/i.test(n)) || wb.SheetNames[0]
  const toMatrix = (n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: true })
  return { sheets: wb.SheetNames, sheet: pick, matrix: toMatrix(pick), readSheet: toMatrix }
}

function templateRows(accounts, expenseCategories, incomeCategories) {
  const cash = accounts.find((a) => a.kind !== 'credit')?.name || 'Cash'
  const card = accounts.find((a) => a.kind === 'credit')?.name
  const now = new Date()
  const d = (day) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(day)}`
  return [
    TEMPLATE_COLUMNS,
    [d(1), 'income', 50000, incomeCategories[0] || 'Salary', 'Monthly salary', cash],
    [d(2), 'expense', 1250, expenseCategories[0] || 'Food & Dining', 'Groceries', cash],
    [d(3), 'expense', 3200, expenseCategories.includes('Shopping') ? 'Shopping' : expenseCategories[1] || 'Other', 'Shoes', card || cash],
  ]
}

function instructionRows(accounts, expenseCategories, incomeCategories) {
  return [
    ['How to fill the Transactions sheet'],
    ['Date', 'YYYY-MM-DD or DD/MM/YYYY (e.g. 2026-10-05 or 05/10/2026)'],
    ['Type', 'income or expense (also accepts in/out, credit/debit)'],
    ['Amount', 'Positive number. Or leave Type empty and use negative amounts for expenses.'],
    ['Category', 'Any text; new names simply show as their own category'],
    ['Description', 'Optional'],
    ['Account', 'Optional — must match an account name exactly; blank uses your first cash account'],
    [],
    ['Your accounts'], ...accounts.map((a) => [a.name, a.kind === 'credit' ? 'credit card' : '']),
    [],
    ['Expense categories'], ...expenseCategories.map((c) => [c]),
    [],
    ['Income categories'], ...incomeCategories.map((c) => [c]),
  ]
}

function downloadBlob(content, filename, mime) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Template pre-filled with the user's own account and category names. */
export function downloadTemplate(format, { accounts = [], expenseCategories = [], incomeCategories = [] } = {}) {
  const rows = templateRows(accounts, expenseCategories, incomeCategories)
  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet(rows))
    downloadBlob(`﻿${csv}`, 'livio-import-template.csv', 'text/csv;charset=utf-8')
    return
  }
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!cols'] = [{ wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 18 }, { wch: 28 }, { wch: 14 }]
  XLSX.utils.book_append_sheet(wb, ws, 'Transactions')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(instructionRows(accounts, expenseCategories, incomeCategories)), 'How to')
  XLSX.writeFile(wb, 'livio-import-template.xlsx')
}
