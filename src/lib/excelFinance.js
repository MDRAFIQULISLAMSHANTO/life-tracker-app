import * as XLSX from 'xlsx'

/** Template / export column order (row 1 headers) */
export const TEMPLATE_HEADERS = [
  'Date',
  'Type',
  'Amount',
  'Category',
  'Description',
  'AccountId',
  'SourceLoanId',
]

/**
 * Build .xlsx for a single calendar month: Transactions + Summary + _Instructions
 */
export function downloadMonthExcelReport({ monthKey, transactions, currency, summaryLines }) {
  const filtered = (transactions || []).filter((t) => t?.date && String(t.date).slice(0, 7) === monthKey)

  const txRows = filtered.map((t) => ({
    Date: t.date,
    Type: t.type,
    Amount: Number(t.amount) || 0,
    Category: t.category || '',
    Description: t.description || '',
    AccountId: t.accountId || '',
    SourceLoanId: t.sourceLoanId || '',
  }))

  const wsTx = XLSX.utils.aoa_to_sheet(
    txRows.length
      ? [TEMPLATE_HEADERS, ...txRows.map((r) => TEMPLATE_HEADERS.map((h) => r[h]))]
      : [TEMPLATE_HEADERS]
  )
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, wsTx, 'Transactions')

  if (summaryLines?.length) {
    const wsSum = XLSX.utils.aoa_to_sheet(summaryLines)
    XLSX.utils.book_append_sheet(wb, wsSum, 'Summary')
  }

  const instr = [
    ['Import instructions', ''],
    ['Use the Transactions sheet with these exact headers on row 1:', ''],
    ...TEMPLATE_HEADERS.map((h) => [h, '']),
    ['', ''],
    ['Type must be:', 'income | expense | loan'],
    ['Date format:', 'YYYY-MM-DD (or Excel date cell)'],
    ['SourceLoanId:', 'leave empty for normal rows; only for linked loan ledger rows'],
    ['', ''],
    ['App currency at export:', currency],
    ['', ''],
    ['To import:', 'Reports → Import Excel → same template'],
  ]
  const wsIn = XLSX.utils.aoa_to_sheet(instr)
  XLSX.utils.book_append_sheet(wb, wsIn, '_Instructions')

  XLSX.writeFile(wb, `livio-report-${monthKey}.xlsx`)
}
