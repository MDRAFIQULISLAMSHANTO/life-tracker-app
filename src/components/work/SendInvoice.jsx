'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Copy, ExternalLink, Link2, Mail, MessageCircle, Share2 } from 'lucide-react'
import { auth } from '../../lib/firebase'
import { useToast } from '../../context/ToastContext'
import { useWork } from '../../context/WorkContext'
import { todayKey } from '../../lib/growthMath'
import { invoiceMessage, publicSnapshot, snapshotKey, whatsappNumber } from '../../lib/invoice'
import { Button, Sheet } from '../ui'

async function callShare(method, { token, body } = {}) {
  const idToken = await auth?.currentUser?.getIdToken?.()
  if (!idToken) throw new Error('Sign in again to share invoices.')
  const res = await fetch(`/api/invoices/share${method === 'DELETE' ? `?token=${encodeURIComponent(token)}` : ''}`, {
    method,
    headers: { Authorization: `Bearer ${idToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || 'Could not reach the server.'), { status: res.status })
  return data
}

/**
 * The client's link for one invoice. Once it exists it follows the invoice:
 * any change here (an edit, a payment, cancelling) is pushed to it.
 */
export function useInvoiceShare(invoice) {
  const { profile, setInvoiceShare } = useWork()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const triedRef = useRef('')
  const id = invoice?.id
  const token = invoice?.shareToken || null
  const key = invoice ? snapshotKey(publicSnapshot(invoice, profile, todayKey())) : ''
  const stale = !!token && invoice.sharedKey !== key

  const publish = useCallback(async () => {
    setBusy(true); setError('')
    try {
      const res = await callShare('POST', { body: { token, invoice: publicSnapshot(invoice, profile, todayKey()), profile } })
      setInvoiceShare(id, { token: res.token, key })
      return true
    } catch (e) {
      if (e.status === 410) setInvoiceShare(id, { token: null, key: null })
      setError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }, [invoice, profile, id, token, key, setInvoiceShare])

  const revoke = async () => {
    setBusy(true); setError('')
    try {
      await callShare('DELETE', { token })
      setInvoiceShare(id, { token: null, key: null })
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  // Once per version, so a server that is down isn't hammered; `retry` is on the page.
  useEffect(() => {
    if (!stale || busy || triedRef.current === key) return
    triedRef.current = key
    publish()
  }, [stale, busy, key, publish])

  const url = token && typeof window !== 'undefined' ? `${window.location.origin}/i/${token}` : ''
  return { url, busy, error, stale, publish, revoke }
}

const linkCls = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold'
const linkStyle = { background: 'var(--input-bg)', border: '1px solid var(--card-border)', color: 'var(--text-1)' }

export function SendSheet({ invoice, share, onClose }) {
  const { profile, setInvoiceStatus } = useWork()
  const { show } = useToast()
  const { url, busy, error, publish, revoke } = share
  const message = invoiceMessage(invoice, profile, url, todayKey())
  const subject = `Invoice ${invoice.number}${profile.company || profile.name ? ` from ${profile.company || profile.name}` : ''}`
  const { email, phone } = invoice.billTo
  const wa = whatsappNumber(phone)
  const markSent = () => { if (invoice.status === 'draft') setInvoiceStatus(invoice.id, 'sent') }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      markSent()
      show('Link copied')
    } catch {
      show('Couldn’t copy. Press and hold the link to copy it.')
    }
  }
  const nativeShare = async () => {
    try {
      await navigator.share({ title: subject, text: message })
      markSent()
    } catch { /* closed without sharing */ }
  }

  return (
    <Sheet open onClose={onClose} title={`Send ${invoice.number}`}>
      <div className="flex flex-col gap-4">
        {!url ? (
          <>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-2)' }}>
              This makes a private web page of the invoice. Your client opens it without logging in and can save it as a PDF. Anyone who has the link can see it, and you can turn it off any time.
            </p>
            <Button size="lg" full onClick={publish} disabled={busy}><Link2 className="h-4 w-4" /> {busy ? 'Creating link…' : 'Create client link'}</Button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 rounded-xl p-2 pl-3" style={{ background: 'var(--input-bg)' }}>
              <span className="min-w-0 flex-1 truncate text-sm" style={{ color: 'var(--text-2)' }}>{url}</span>
              <Button size="sm" onClick={copy}><Copy className="h-3.5 w-3.5" /> Copy</Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <a className={linkCls} style={linkStyle} href={`https://wa.me/${wa}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" onClick={markSent}><MessageCircle className="h-4 w-4" /> WhatsApp</a>
              <a className={linkCls} style={linkStyle} href={`mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`} onClick={markSent}><Mail className="h-4 w-4" /> Email</a>
              {typeof navigator !== 'undefined' && navigator.share && <Button variant="secondary" onClick={nativeShare}><Share2 className="h-4 w-4" /> More apps</Button>}
              <a className={linkCls} style={linkStyle} href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /> Preview</a>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-2)' }}>
              {[!wa && 'No phone saved, so WhatsApp will ask who to send to.', !email && 'No email saved for this client.'].filter(Boolean).join(' ') || 'WhatsApp and Email open with the message ready. You press send.'}
            </p>
            <Button variant="ghost" onClick={revoke} disabled={busy}>Turn off this link</Button>
          </>
        )}
        {error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>}
      </div>
    </Sheet>
  )
}
