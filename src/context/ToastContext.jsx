'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, X } from 'lucide-react'

const ToastContext = createContext(null)

/**
 * One toast at a time, bottom of the screen, with an optional action (Undo).
 * Deletes and quick adds use it so nothing is a one-way door: the change
 * happens at once, and Undo is right there for a few seconds.
 */
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null)
  const [mounted, setMounted] = useState(false)
  const timer = useRef(null)
  useEffect(() => { setMounted(true) }, [])

  const dismiss = useCallback(() => {
    clearTimeout(timer.current)
    setToast(null)
  }, [])

  /** show('Deleted', { actionLabel: 'Undo', onAction: fn, duration }) */
  const show = useCallback((message, opts = {}) => {
    clearTimeout(timer.current)
    const id = Date.now()
    setToast({ id, message, ...opts })
    timer.current = setTimeout(() => setToast((t) => (t?.id === id ? null : t)), opts.duration || (opts.onAction ? 6000 : 3000))
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  const ui = toast && (
    <div role="status" aria-live="polite"
      className="fixed inset-x-0 z-[80] flex justify-center px-3 pointer-events-none"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 5.25rem)' }}>
      <div className="pointer-events-auto flex items-center gap-3 rounded-2xl pl-4 pr-2 py-2.5 shadow-2xl max-w-md w-full sm:w-auto"
        style={{ background: '#111827', color: '#fff', border: '1px solid rgba(255,255,255,0.08)' }}>
        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
        <span className="flex-1 text-sm font-semibold min-w-0 truncate">{toast.message}</span>
        {toast.onAction && (
          <button type="button" onClick={() => { toast.onAction(); dismiss() }}
            className="px-3 py-1.5 rounded-xl text-sm font-extrabold" style={{ color: '#a5b4fc' }}>
            {toast.actionLabel || 'Undo'}
          </button>
        )}
        <button type="button" onClick={dismiss} aria-label="Dismiss" className="p-1.5 rounded-lg opacity-60 hover:opacity-100"><X className="w-4 h-4" /></button>
      </div>
    </div>
  )

  return (
    <ToastContext.Provider value={{ show, dismiss }}>
      {children}
      {mounted && ui ? createPortal(ui, document.body) : null}
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext) || { show: () => {}, dismiss: () => {} }
}
