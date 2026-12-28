/**
 * Server-only helpers shared by the AI routes: sign-in check, a per-user rate
 * limit, and one Gemini call. The key is on a free tier, so every route goes
 * through `budget()` — one shared allowance per user across chat, capture and
 * scanning, not a separate one per feature.
 */

export const GEMINI_MODEL = 'gemini-3-flash-preview'
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`
const IDENTITY_LOOKUP = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup'

const tokenCache = new Map() // idToken -> { uid, expires }
const TOKEN_TTL_MS = 5 * 60 * 1000

/**
 * Verify a Firebase ID token without firebase-admin: accounts:lookup rejects
 * expired or forged tokens. Cached briefly so a burst is one lookup.
 */
export async function verifyIdToken(idToken) {
  const now = Date.now()
  const hit = tokenCache.get(idToken)
  if (hit && hit.expires > now) return hit.uid
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY
  if (!apiKey || !idToken) return null
  const res = await fetch(`${IDENTITY_LOOKUP}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  })
  if (!res.ok) return null
  const uid = (await res.json())?.users?.[0]?.localId
  if (!uid) return null
  if (tokenCache.size > 500) tokenCache.clear()
  tokenCache.set(idToken, { uid, expires: now + TOKEN_TTL_MS })
  return uid
}

/**
 * Per-uid sliding windows: a burst cap per minute and a daily cap. In-memory,
 * so per serverless instance — it stops a runaway client, not a determined one.
 */
const WINDOWS = [
  { ms: 60 * 1000, max: 15, msg: 'Too many AI requests. Wait a minute and try again.' },
  { ms: 24 * 60 * 60 * 1000, max: 200, msg: 'Daily AI limit reached. It resets tomorrow.' },
]
const hits = new Map()

function overBudget(uid) {
  const now = Date.now()
  const list = (hits.get(uid) || []).filter((t) => now - t < WINDOWS[1].ms)
  for (const w of WINDOWS) {
    if (list.filter((t) => now - t < w.ms).length >= w.max) {
      hits.set(uid, list)
      return w.msg
    }
  }
  list.push(now)
  hits.set(uid, list)
  // Bound memory by dropping users with no hits left in the day window —
  // never everyone, or a burst of fresh sign-ins would reset every budget.
  if (hits.size > 2000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOWS[1].ms)) hits.delete(k)
  }
  return null
}

/** The key, under either spelling: Vercel has it as `Gemini_api_key`. Null when it isn't set. */
export function geminiKey() {
  const key = process.env.GEMINI_API_KEY || process.env.Gemini_api_key
  return key && key !== 'your_gemini_api_key_here' ? key : null
}

/** Auth + budget in one step. Returns `{ uid }` or `{ error: Response }`. */
export async function budget(req) {
  const auth = req.headers.get('authorization') || ''
  const idToken = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!idToken) return { error: Response.json({ error: 'Sign in to use Livio AI.' }, { status: 401 }) }
  const uid = await verifyIdToken(idToken)
  if (!uid) return { error: Response.json({ error: 'Session expired. Sign in again.' }, { status: 401 }) }
  const limited = overBudget(uid)
  if (limited) return { error: Response.json({ error: limited }, { status: 429 }) }
  const key = geminiKey()
  if (!key) {
    return { error: Response.json({ error: 'GEMINI_API_KEY is not configured on the server.' }, { status: 500 }) }
  }
  return { uid, key }
}

const THINKING_ROOM = 4096

/**
 * One generateContent call. `json: true` asks for a JSON body and parses it.
 * Gemini counts its hidden thinking as output, so the answer's `maxTokens` gets
 * room on top. Without it, thinking used up the limit and cut the JSON short.
 * @returns {Promise<string|object>}
 */
export async function gemini(key, { system, contents, json = false, maxTokens = 1024, temperature = 0.4 }) {
  const res = await fetch(`${GEMINI_URL}?key=${key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: {
        maxOutputTokens: maxTokens + THINKING_ROOM,
        thinkingConfig: { thinkingLevel: 'low' },
        temperature,
        ...(json ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Gemini error ${res.status}`)
    err.status = res.status === 429 ? 429 : 502
    throw err
  }
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('')
  if (!json) return text
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } catch {
    // Never the text itself: it is about someone's money.
    console.error('[AI] unreadable reply', { finish: data?.candidates?.[0]?.finishReason, blocked: data?.promptFeedback?.blockReason, thinking: data?.usageMetadata?.thoughtsTokenCount, answer: data?.usageMetadata?.candidatesTokenCount })
    const err = new Error('The AI reply could not be read. Try again.')
    err.status = 502
    throw err
  }
}

// ── Finance actions ─────────────────────────────────────────────────────────

export const ACTION_KINDS = ['expense', 'income', 'card_payment', 'transfer', 'card_statement']

/** The instruction both chat and capture use to turn words or a photo into records. */
/** Client-supplied lists are untrusted: cap their count and each entry's length. */
const capList = (list, n = 40, len = 40) => (Array.isArray(list) ? list.slice(0, n).map((x) => String(x ?? '').slice(0, len)) : [])

export function actionsPrompt(ctx = {}) {
  const accounts = (Array.isArray(ctx.accounts) ? ctx.accounts.slice(0, 30) : [])
    .map((a) => `${String(a?.name ?? '').slice(0, 40)}${a?.kind === 'credit' ? ' (credit card)' : ''}`).join(', ') || 'Cash, Bank'
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(ctx.today || '')) ? ctx.today : 'unknown'
  const currency = String(ctx.currency || 'BDT').slice(0, 4)
  return `Today is ${today}. Currency: ${currency}.
The user's accounts: ${accounts}.
Expense categories: ${capList(ctx.expenseCategories).join(', ')}.
Income categories: ${capList(ctx.incomeCategories).join(', ')}.

When the user records money (in any language, including Bangla), or the image is a receipt, invoice, bank SMS or card statement, produce "actions". Each action is one of:
- {"kind":"expense"|"income","amount":number,"date":"YYYY-MM-DD","category":one of the categories above,"description":short text,"account":account name or null}
- {"kind":"card_payment","amount":number,"date":"YYYY-MM-DD","card":credit card name,"fromAccount":account name or null}   (paying a credit card bill)
- {"kind":"transfer","amount":number,"date":"YYYY-MM-DD","fromAccount":name,"toAccount":name}
- {"kind":"card_statement","card":credit card name or null,"statementDate":"YYYY-MM-DD","statementBalance":number,"minimumDue":number or null,"dueDate":"YYYY-MM-DD" or null,"totalOutstanding":number or null}   (a credit card bill/statement)
Rules: amounts are positive numbers without currency symbols. Missing date = today. "Yesterday" etc. resolve from today. Pick the closest category; never invent accounts — use null if unsure. A receipt is one expense with the grand total, not one per line. Spending "with/on <card>" is an expense on that card account. Never guess an amount: if none is given, return no action and ask in "reply".`
}

const num = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? Math.round(Math.abs(n) * 100) / 100 : null
}
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null)
const str = (v, n = 80) => (v == null ? null : String(v).trim().slice(0, n) || null)

/** Keep only well-formed actions; the model's output is untrusted input. */
export function sanitizeActions(list, today, max = 10) {
  if (!Array.isArray(list)) return []
  return list.slice(0, max).map((a) => {
    const kind = ACTION_KINDS.includes(a?.kind) ? a.kind : null
    if (!kind) return null
    if (kind === 'card_statement') {
      const statementBalance = num(a.statementBalance)
      if (statementBalance == null) return null
      return {
        kind, card: str(a.card), statementDate: day(a.statementDate) || today, statementBalance,
        minimumDue: num(a.minimumDue), dueDate: day(a.dueDate), totalOutstanding: num(a.totalOutstanding),
      }
    }
    const amount = num(a.amount)
    if (!amount) return null
    const base = { kind, amount, date: day(a.date) || today }
    if (kind === 'expense' || kind === 'income') {
      return { ...base, category: str(a.category, 40), description: str(a.description, 120), account: str(a.account) }
    }
    if (kind === 'card_payment') return { ...base, card: str(a.card), fromAccount: str(a.fromAccount) }
    return { ...base, fromAccount: str(a.fromAccount), toAccount: str(a.toAccount) }
  }).filter(Boolean)
}
