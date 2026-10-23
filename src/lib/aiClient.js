'use client'

import { auth } from './firebase'
import { todayISO } from './creditCard'

/** What the model needs to map words to your accounts and categories — names only, no balances. */
export function captureContext(finance) {
  return {
    today: todayISO(),
    currency: finance.currency,
    accounts: finance.accounts.map((a) => ({ name: a.name, kind: a.kind })),
    expenseCategories: finance.expenseCategories,
    incomeCategories: finance.incomeCategories,
  }
}

export async function postAI(path, body) {
  const idToken = await auth?.currentUser?.getIdToken?.()
  if (!idToken) throw new Error('Sign in to use Livio AI.')
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.error) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

/**
 * Shrink a photo to at most 1280px on its long side as JPEG. A phone photo is
 * 3–8 MB; this makes it ~150–300 KB, which keeps the upload fast and the AI
 * call cheap without losing receipt text.
 */
export async function photoToPayload(file, maxSide = 1280, quality = 0.72) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('That file is not a readable image.'))
      i.src = url
    })
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.round(img.naturalWidth * scale)
    const h = Math.round(img.naturalHeight * scale)
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)
    const dataUrl = canvas.toDataURL('image/jpeg', quality)
    return { mimeType: 'image/jpeg', data: dataUrl.split(',')[1], preview: dataUrl }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** A PDF goes up as-is (the model reads its pages); capped so the request stays under the body limit. */
export async function fileToPayload(file, maxBytes = 2_200_000) {
  if (file.size > maxBytes) throw new Error(`That file is ${(file.size / 1e6).toFixed(1)} MB — the limit is 2 MB. Export one month only, or photograph the page.`)
  const data = await new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1])
    r.onerror = () => reject(new Error('Could not read that file.'))
    r.readAsDataURL(file)
  })
  return { mimeType: file.type || 'application/pdf', data, name: file.name }
}

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9ঀ-৿]+/g, ' ').trim()

/** Best account for a name the model returned. Exact, then contains, then word overlap. */
export function matchAccount(name, accounts, { kind } = {}) {
  const pool = kind ? accounts.filter((a) => (kind === 'credit' ? a.kind === 'credit' : a.kind !== 'credit')) : accounts
  if (!name) return kind === 'credit' && pool.length === 1 ? pool[0] : null
  const n = norm(name)
  return (
    pool.find((a) => norm(a.name) === n) ||
    pool.find((a) => norm(a.name).includes(n) || n.includes(norm(a.name))) ||
    pool.find((a) => norm(a.name).split(' ').some((w) => w.length > 2 && n.split(' ').includes(w))) ||
    (kind === 'credit' && pool.length === 1 ? pool[0] : null)
  )
}

export function matchCategory(name, list) {
  if (!name) return list[0] || 'Other'
  const n = norm(name)
  return list.find((c) => norm(c) === n) || list.find((c) => norm(c).includes(n) || n.includes(norm(c))) || name
}

/** Fill in account ids so the review card starts with real selections. */
export function resolveAction(a, finance) {
  const { accounts, expenseCategories, incomeCategories } = finance
  const cash = accounts.find((x) => x.kind !== 'credit')
  if (a.kind === 'expense' || a.kind === 'income') {
    return {
      ...a,
      accountId: matchAccount(a.account, accounts)?.id || cash?.id || accounts[0]?.id || '',
      category: matchCategory(a.category, a.kind === 'income' ? incomeCategories : expenseCategories),
    }
  }
  if (a.kind === 'card_payment') {
    return {
      ...a,
      cardId: matchAccount(a.card, accounts, { kind: 'credit' })?.id || '',
      fromId: matchAccount(a.fromAccount, accounts, { kind: 'standard' })?.id || cash?.id || '',
    }
  }
  if (a.kind === 'transfer') {
    return { ...a, fromId: matchAccount(a.fromAccount, accounts)?.id || '', toId: matchAccount(a.toAccount, accounts)?.id || '' }
  }
  if (a.kind === 'card_statement') {
    return { ...a, cardId: matchAccount(a.card, accounts, { kind: 'credit' })?.id || '' }
  }
  return a
}

/** Save a confirmed action through the same functions the forms use, so every rule (limits, transfers) applies. */
export function applyAction(a, finance) {
  switch (a.kind) {
    case 'expense':
    case 'income':
      return finance.addTransaction({
        type: a.kind, amount: a.amount, category: a.category, description: a.description || '', date: a.date, accountId: a.accountId,
      })
    case 'card_payment':
      if (!a.cardId) return { ok: false, error: 'Choose which card was paid.' }
      return finance.payCreditCard(a.cardId, a.fromId, a.amount, a.date, 'custom')
    case 'transfer':
      return finance.transferFunds({ fromId: a.fromId, toId: a.toId, amount: a.amount, date: a.date })
    case 'card_statement':
      if (!a.cardId) return { ok: false, error: 'Choose which card this statement is for.' }
      return finance.recordCardStatement(a.cardId, {
        statementDate: a.statementDate, balance: a.statementBalance, minDue: a.minimumDue, dueDate: a.dueDate,
        outstanding: a.totalOutstanding, adjust: !!a.adjust,
      })
    default:
      return { ok: false, error: 'Unknown action.' }
  }
}
