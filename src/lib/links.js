/**
 * Where a thing lives. Every chart bar, account tile and summary figure links
 * to the records behind it through these, so drill-downs stay consistent —
 * click "Food" anywhere and you land on the same filtered ledger.
 */

/** A card opens its statement page; any other account its activity. */
export function accountHref(account) {
  if (!account?.id) return '/dashboard/accounts'
  return account.kind === 'credit' ? `/dashboard/cards/${account.id}` : `/dashboard/accounts?acc=${encodeURIComponent(account.id)}`
}

/**
 * The ledger, pre-filtered.
 * @param {{ month?: string, type?: 'income'|'expense', category?: string, account?: string, q?: string, all?: boolean }} f
 */
export function ledgerHref(f = {}) {
  const p = new URLSearchParams()
  if (f.month) p.set('month', f.month)
  if (f.type) p.set('type', f.type)
  if (f.category) p.set('category', f.category)
  if (f.account) p.set('account', f.account)
  if (f.q) p.set('q', f.q)
  if (f.all) p.set('scope', 'all')
  const s = p.toString()
  return s ? `/dashboard/ledger?${s}` : '/dashboard/ledger'
}
