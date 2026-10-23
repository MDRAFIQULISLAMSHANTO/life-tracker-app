'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Sparkles, X, Send, AlertCircle, Loader2, ChevronDown, Mic, MicOff, Camera, Paperclip, FileText, CheckCheck } from 'lucide-react'
import { useFinance } from '../../context/FinanceContext'
import { formatCurrency } from '../../utils/formatters'
import { applyAction, captureContext, fileToPayload, photoToPayload, postAI, resolveAction } from '../../lib/aiClient'
import ImportSheet from '../finance/ImportSheet'
import useSpeech from '../../hooks/useSpeech'
import ActionCard from '../ai/ActionCard'

function buildFinanceContext(state) {
  const { currency, ledgerMonthKey, monthIncome, monthExpense, monthNet, accounts, loans, expenseByCategory, transactions } = state

  const totalBalance = accounts.reduce((s, a) => s + (a.startingBalance || 0), 0)

  const recentTxs = transactions.slice(0, 10).map((t) => ({
    type: t.type,
    amount: t.amount,
    category: t.category,
    date: t.date,
    description: t.description || '',
  }))

  const topExpenses = Object.entries(expenseByCategory || {})
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([cat, amt]) => ({ category: cat, amount: amt }))

  const activeLoans = loans
    .map((l) => {
      const paid = (l.repayments || []).reduce((s, r) => s + Number(r.amount || 0), 0)
      const outstanding = Math.round((Number(l.amount || 0) - paid) * 100) / 100
      return {
        direction: l.direction === 'lent' ? 'lent' : 'borrowed',
        amount: l.amount,
        outstanding,
        reason: l.reason,
        person: l.person,
        borrowDate: l.borrowDate,
      }
    })
    .filter((l) => l.outstanding > 0)

  return {
    currency,
    ledgerMonth: ledgerMonthKey,
    monthIncome,
    monthExpense,
    monthNet,
    savingsRate: monthIncome > 0 ? Math.round((monthNet / monthIncome) * 100) : 0,
    totalAccountBalance: totalBalance,
    accountCount: accounts.length,
    activeLoans,
    topExpenseCategories: topExpenses,
    recentTransactions: recentTxs,
  }
}

const QUICK_PROMPTS = [
  'Lunch 350 cash',
  'Summarize my finances this month',
  'Where am I overspending?',
  'How should I manage my loans?',
  'Give me savings tips based on my spending',
]

function Message({ msg, onDiscard, onAddAll }) {
  const isUser = msg.role === 'user'
  return (
    <>
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-3`}>
      {!isUser && (
        <div className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mr-2 mt-0.5"
          style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}>
          <Sparkles className="w-3.5 h-3.5 text-white" />
        </div>
      )}
      <div
        className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${isUser ? 'rounded-tr-md' : 'rounded-tl-md'}`}
        style={isUser
          ? { background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', color: '#fff' }
          : { background: 'var(--input-bg)', color: 'var(--text-1)', border: '1px solid var(--card-border)' }
        }
      >
        {msg.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={msg.image} alt="Sent" className="mb-1.5 rounded-lg max-h-40 object-cover" />
        )}
        {msg.fileName && (
          <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold opacity-90"><FileText className="w-3.5 h-3.5" />{msg.fileName}</span>
        )}
        {msg.content}
      </div>
    </div>
    {msg.summary && (
      <p className="ml-9 -mt-1 mb-3 text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--success)' }}>
        <CheckCheck className="w-3.5 h-3.5" /> {msg.summary}
      </p>
    )}
    {msg.actions?.length > 1 && (
      <button type="button" onClick={onAddAll}
        className="ml-9 mb-2 accent-btn px-3 py-1.5 text-xs flex items-center gap-1.5">
        <CheckCheck className="w-3.5 h-3.5" /> Add all {msg.actions.length}
      </button>
    )}
    {msg.actions?.length > 0 && (
      <div className="ml-9 mb-3 space-y-2">
        {msg.actions.map((a) => <ActionCard key={a._id} action={a} onDiscard={() => onDiscard(a._id)} />)}
      </div>
    )}
    </>
  )
}

function FinanceSummaryCard({ ctx, currency }) {
  if (!ctx || ctx.monthIncome === 0 && ctx.monthExpense === 0) return null

  const savingsColor = ctx.savingsRate >= 20 ? '#22c55e' : ctx.savingsRate >= 0 ? '#f59e0b' : '#ef4444'

  return (
    <div className="mx-3 mb-3 p-3.5 rounded-2xl" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
      <p className="text-xs font-bold mb-2.5 uppercase tracking-wide" style={{ color: 'var(--text-3)' }}>
        {ctx.ledgerMonth} Snapshot
      </p>
      <div className="grid grid-cols-3 gap-2">
        <div className="text-center">
          <p className="text-xs font-medium mb-0.5" style={{ color: 'var(--text-3)' }}>Income</p>
          <p className="text-sm font-extrabold" style={{ color: '#22c55e' }}>
            {formatCurrency(ctx.monthIncome, currency)}
          </p>
        </div>
        <div className="text-center">
          <p className="text-xs font-medium mb-0.5" style={{ color: 'var(--text-3)' }}>Expenses</p>
          <p className="text-sm font-extrabold" style={{ color: '#ef4444' }}>
            {formatCurrency(ctx.monthExpense, currency)}
          </p>
        </div>
        <div className="text-center">
          <p className="text-xs font-medium mb-0.5" style={{ color: 'var(--text-3)' }}>Net</p>
          <p className="text-sm font-extrabold" style={{ color: savingsColor }}>
            {formatCurrency(ctx.monthNet, currency)}
          </p>
        </div>
      </div>
      {ctx.savingsRate !== 0 && (
        <div className="mt-2.5 flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--card-border)' }}>
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, Math.max(0, ctx.savingsRate))}%`,
                background: savingsColor,
              }}
            />
          </div>
          <span className="text-xs font-bold shrink-0" style={{ color: savingsColor }}>
            {ctx.savingsRate}% saved
          </span>
        </div>
      )}
    </div>
  )
}

export default function AiAdvisor() {
  const finance = useFinance()
  const { currency, monthIncome, monthExpense, monthNet, accounts, loans, expenseByCategory, transactions, ledgerMonthKey } = finance

  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  const finCtx = buildFinanceContext({ currency, ledgerMonthKey, monthIncome, monthExpense, monthNet, accounts, loans, expenseByCategory, transactions })
  const camRef = useRef(null)
  const attachRef = useRef(null)
  const [pending, setPending] = useState(null) // { kind: 'image'|'pdf', payload, preview?, name }
  const [importFile, setImportFile] = useState(null)
  const [lang] = useState(() => { try { return localStorage.getItem('livio_voice_lang') || 'en-US' } catch { return 'en-US' } })
  const speech = useSpeech((t) => setInput((prev) => (prev ? `${prev} ${t}` : t)))
  const withIds = (list) => (list || []).map((a) => ({ ...resolveAction(a, finance), _id: Math.random().toString(36).slice(2) }))
  const discard = (msgIdx) => (id) => setMessages((prev) => prev.map((m, i) => (i === msgIdx ? { ...m, actions: m.actions.filter((a) => a._id !== id) } : m)))

  /** Save every proposed record at once (a bank statement can hold dozens); failures stay as cards to fix. */
  const addAll = (msgIdx) => () => {
    const msg = messages[msgIdx]
    if (!msg?.actions?.length) return
    const failed = []
    let added = 0
    msg.actions.forEach((a) => {
      const res = applyAction({ ...a, amount: Number(a.amount) }, finance)
      if (res?.ok) added++
      else failed.push(a)
    })
    setMessages((prev) => prev.map((m, i) => (i === msgIdx
      ? { ...m, actions: failed, summary: `Added ${added}${failed.length ? ` · ${failed.length} need a look` : ''}` }
      : m)))
  }

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    if (open && messages.length === 0) {
      const greeting = monthIncome > 0 || monthExpense > 0
        ? `Hi! I'm Livio AI, your personal financial advisor. I can see your ${ledgerMonthKey} data — you've earned ${formatCurrency(monthIncome, currency)} and spent ${formatCurrency(monthExpense, currency)} this month. What would you like to explore?`
        : `Hi! I'm Livio AI, your personal financial advisor. Start tracking your income and expenses in Livio and I'll analyze your patterns, suggest optimizations, and give you personalized advice. What would you like to know?`
      setMessages([{ role: 'assistant', content: greeting }])
    }
  }, [open])

  useEffect(() => {
    if (open) {
      setTimeout(scrollToBottom, 80)
      setTimeout(() => inputRef.current?.focus(), 150)
    }
  }, [open, messages])

  const sendMessage = useCallback(async (text) => {
    const content = (text || input).trim()
    if (!content || loading) return

    setInput('')
    setError('')
    const userMsg = { role: 'user', content }
    const newMessages = [...messages, userMsg]
    setMessages(newMessages)
    setLoading(true)

    try {
      const data = await postAI('/api/chat', {
        messages: newMessages.map(({ role, content: c }) => ({ role, content: c })),
        financeContext: finCtx,
        captureContext: captureContext(finance),
      })
      setMessages((prev) => [...prev, { role: 'assistant', content: data.reply, actions: withIds(data.actions) }])
    } catch (e) {
      setError(e.message || 'Something went wrong. Check your API key.')
    } finally {
      setLoading(false)
    }
  }, [messages, input, loading, finCtx]) // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Picking a photo or file stages it with a preview; the user can add a
   * caption, then Send reads it (one AI call). CSV/Excel never reach the AI —
   * they open the free local importer instead.
   */
  const pickFile = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setError('')
    const name = f.name.toLowerCase()
    try {
      if (/\.(csv|tsv|xlsx|xls)$/.test(name)) {
        setImportFile(f)
        setOpen(false)
        return
      }
      if (f.type === 'application/pdf' || name.endsWith('.pdf')) {
        const payload = await fileToPayload(f)
        setPending({ kind: 'pdf', payload: { ...payload, mimeType: 'application/pdf' }, name: f.name })
      } else if (f.type.startsWith('image/')) {
        const photo = await photoToPayload(f)
        setPending({ kind: 'image', payload: { mimeType: photo.mimeType, data: photo.data }, preview: photo.preview, name: f.name })
      } else {
        throw new Error('Attach a photo, a PDF statement, or a CSV/Excel file.')
      }
      setTimeout(() => inputRef.current?.focus(), 50)
    } catch (err) {
      setError(err.message)
    }
  }

  const sendAttachment = async () => {
    if (!pending || loading) return
    const caption = input.trim()
    const att = pending
    setPending(null)
    setInput('')
    setError('')
    setLoading(true)
    setMessages((prev) => [...prev, {
      role: 'user',
      content: caption || (att.kind === 'pdf' ? 'Read this statement' : 'Read this'),
      image: att.preview,
      fileName: att.kind === 'pdf' ? att.name : undefined,
    }])
    try {
      const out = await postAI('/api/ai/capture', {
        text: caption,
        hint: att.kind === 'pdf' ? 'bank_statement' : undefined,
        context: captureContext(finance),
        image: att.payload,
      })
      const actions = withIds(out.actions)
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: actions.length
          ? (out.note || `Found ${actions.length} record${actions.length === 1 ? '' : 's'} — check and add.`)
          : (out.note || 'I couldn’t find anything to record in that.'),
        actions,
      }])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const send = () => (pending ? sendAttachment() : sendMessage())

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  // Portalling on the very first client render doesn't match the (empty) server
  // output and blew up hydration for the whole tree. Mount first, then portal.
  const portal = mounted && typeof document !== 'undefined' ? document.body : null

  const floatingUI = (
    <>
      {/* Floating trigger button — left on mobile (FAB is right), right on desktop */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="fixed z-[55] flex items-center justify-center transition-all active:scale-95 left-5 lg:left-5"
        style={{
          // Clears the mobile tab bar; drops back down once the tab bar is gone
          bottom: 'calc(env(safe-area-inset-bottom) + 4.75rem)',
          width: 42,
          height: 42,
          borderRadius: 14,
          background: '#1a1a1f',
          border: '1px solid rgba(255,255,255,0.10)',
          boxShadow: '0 4px 18px rgba(0,0,0,0.45)',
        }}
        aria-label={open ? 'Close AI advisor' : 'Open AI advisor'}
      >
        {open
          ? <X className="w-4.5 h-4.5" style={{ color: 'rgba(255,255,255,0.75)' }} />
          : <Sparkles className="w-4.5 h-4.5" style={{ color: 'rgba(255,255,255,0.75)' }} />
        }
      </button>

      {/* Chat popup */}
      {open && (
        <div
          className="fixed z-[55] flex flex-col overflow-hidden shadow-2xl left-3 right-3 lg:right-auto lg:left-4"
          style={{
            bottom: 'calc(env(safe-area-inset-bottom) + 4.75rem + 52px)',
            width: 'auto',
            maxWidth: 420,
            height: 'min(560px, calc(100vh - 12rem))',
            borderRadius: 20,
            background: 'var(--surface)',
            border: '1px solid var(--card-border)',
          }}
        >
          {/* Header */}
          <div
            className="flex items-center gap-3 px-4 py-3 shrink-0"
            style={{
              borderBottom: '1px solid var(--card-border)',
              background: 'linear-gradient(135deg, rgba(99,102,241,0.08), rgba(139,92,246,0.04))',
            }}
          >
            <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}>
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-extrabold text-sm leading-none" style={{ color: 'var(--text-1)' }}>Livio AI</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-3)' }}>Personal financial advisor</p>
            </div>
            <button onClick={() => setOpen(false)} className="p-1.5 rounded-xl transition-colors hover:opacity-70">
              <ChevronDown className="w-4 h-4" style={{ color: 'var(--text-2)' }} />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto py-3 scroll-touch">
            <FinanceSummaryCard ctx={finCtx} currency={currency} />

            <div className="px-3">
              {messages.map((msg, i) => (
                <Message key={i} msg={msg} onDiscard={discard(i)} onAddAll={addAll(i)} />
              ))}

              {loading && (
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}>
                    <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
                  </div>
                  <div className="px-3.5 py-2.5 rounded-2xl rounded-tl-md text-sm"
                    style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)', color: 'var(--text-2)' }}>
                    Thinking…
                  </div>
                </div>
              )}

              {(error || speech.error) && (
                <div className="flex items-start gap-2 mb-3 px-1">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: '#ef4444' }} />
                  <p className="text-xs" style={{ color: '#ef4444' }}>{error || speech.error}</p>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Quick prompts — only show when no messages from user yet */}
          {messages.length <= 1 && !loading && (
            <div className="px-3 pb-2 flex gap-2 overflow-x-auto shrink-0" style={{ scrollbarWidth: 'none' }}>
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => sendMessage(p)}
                  className="shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all hover:opacity-80 whitespace-nowrap"
                  style={{ background: 'rgba(var(--accent-rgb),0.1)', color: 'var(--accent)', border: '1px solid rgba(var(--accent-rgb),0.2)' }}
                >
                  {p}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <div className="px-3 pt-2 pb-3 shrink-0" style={{ borderTop: '1px solid var(--card-border)' }}>
            {pending && (
              <div className="mb-2 flex items-center gap-2 rounded-xl p-1.5 pr-2" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
                {pending.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={pending.preview} alt="" className="w-10 h-10 rounded-lg object-cover" />
                ) : (
                  <span className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: 'rgba(var(--accent-rgb),0.12)', color: 'var(--accent)' }}><FileText className="w-4 h-4" /></span>
                )}
                <span className="flex-1 min-w-0 text-xs" style={{ color: 'var(--text-2)' }}>
                  <span className="block font-bold truncate" style={{ color: 'var(--text-1)' }}>{pending.name}</span>
                  Add a caption (optional), then send
                </span>
                <button type="button" onClick={() => setPending(null)} className="p-1 rounded-lg" style={{ color: 'var(--text-3)' }} aria-label="Remove attachment"><X className="w-4 h-4" /></button>
              </div>
            )}
            <textarea
              ref={inputRef}
              value={speech.listening ? speech.interim || input : input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder={speech.listening ? 'Listening…' : pending ? 'Caption, e.g. "paid with City card"' : 'Ask, or record: "tea 40 cash"'}
              rows={1}
              className="w-full resize-none rounded-2xl px-3.5 py-2.5 text-sm outline-none leading-relaxed"
              style={{ background: 'var(--input-bg)', border: `1px solid ${speech.listening ? 'var(--accent)' : 'var(--card-border)'}`, color: 'var(--text-1)', maxHeight: 96, minHeight: 42 }}
            />
            <div className="mt-2 flex items-center gap-1.5">
              <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pickFile} />
              <input ref={attachRef} type="file" accept="image/*,application/pdf,.pdf,.csv,.tsv,.xlsx,.xls" className="hidden" onChange={pickFile} />
              {[
                { key: 'cam', Icon: Camera, label: 'Take a photo', onClick: () => camRef.current?.click() },
                { key: 'att', Icon: Paperclip, label: 'Attach photo, PDF statement or CSV/Excel', onClick: () => attachRef.current?.click() },
              ].map(({ key, Icon, label, onClick }) => (
                <button key={key} type="button" onClick={onClick} disabled={loading} title={label} aria-label={label}
                  className="flex items-center justify-center rounded-xl disabled:opacity-40"
                  style={{ width: 38, height: 38, background: 'var(--input-bg)', border: '1px solid var(--card-border)', color: 'var(--text-2)' }}>
                  <Icon className="w-4 h-4" />
                </button>
              ))}
              {speech.supported && (
                <button type="button" onClick={() => (speech.listening ? speech.stop() : speech.start(lang))}
                  className="flex items-center justify-center rounded-xl"
                  style={{ width: 38, height: 38, background: speech.listening ? 'var(--danger)' : 'var(--input-bg)', border: '1px solid var(--card-border)', color: speech.listening ? '#fff' : 'var(--text-2)' }}
                  aria-label={speech.listening ? 'Stop listening' : 'Speak'} title={speech.listening ? 'Stop' : 'Speak'}>
                  {speech.listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}
              <span className="flex-1 text-[10px] text-right pr-1" style={{ color: 'var(--text-3)' }}>
                {speech.listening ? 'Listening… tap to stop' : ''}
              </span>
              <button
                onClick={send}
                disabled={(!input.trim() && !pending) || loading}
                className="flex items-center justify-center rounded-xl transition-all active:scale-95 disabled:opacity-40"
                style={{ width: 42, height: 38, background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}
                aria-label="Send"
              >
                {loading ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : <Send className="w-4 h-4 text-white" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )

  return (
    <>
      {portal ? createPortal(floatingUI, portal) : null}
      {importFile && <ImportSheet open initialFile={importFile} onClose={() => setImportFile(null)} />}
    </>
  )
}
