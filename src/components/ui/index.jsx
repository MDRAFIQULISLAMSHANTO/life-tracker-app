'use client'

/**
 * Shared UI primitives.
 *
 * Everything here reads from the CSS variables in globals.css, so a component
 * built out of these is correct in both themes by construction. Prefer these
 * over raw Tailwind colour classes — `bg-white` / `text-gray-900` are hardcoded
 * light-mode values and were the source of every dark-mode bug in the app.
 */

import { forwardRef, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Button as AxButton } from '@astryxdesign/core/Button'
import { Card as AxCard } from '@astryxdesign/core/Card'
import { EmptyState as AxEmptyState } from '@astryxdesign/core/EmptyState'
import { IconButton as AxIconButton } from '@astryxdesign/core/IconButton'
import { SegmentedControl as AxSegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Skeleton as AxSkeleton } from '@astryxdesign/core/Skeleton'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { X } from 'lucide-react'

// ── Card ───────────────────────────────────────────────────────────────────

export function Card({ as: Tag = 'div', className = '', padded = true, hover = false, ...rest }) {
  return <AxCard role={Tag === 'section' && rest['aria-label'] ? 'region' : undefined} padding={padded ? undefined : 0} className={`${hover ? 'glass-card' : ''} ${padded ? 'p-4 sm:p-5' : ''} ${className}`} {...rest} />
}

// ── Button ─────────────────────────────────────────────────────────────────

const VARIANTS = { primary: 'primary', secondary: 'secondary', ghost: 'ghost', danger: 'destructive' }

/** The words inside a button, for its accessible name. */
const textOf = (node) => (Array.isArray(node) ? node.map(textOf).join('') : ['string', 'number'].includes(typeof node) ? String(node) : node?.props?.children ? textOf(node.props.children) : '')

export const Button = forwardRef(function Button({ variant = 'primary', full = false, disabled = false, className = '', children, 'aria-label': name, ...rest }, ref) {
  return (
    <AxButton ref={ref} label={name || textOf(children).trim()} variant={VARIANTS[variant] || 'primary'} isDisabled={!!disabled} width={full ? '100%' : undefined} className={`shrink-0 ${className}`} {...rest}>
      <span className="inline-flex items-center justify-center gap-2">{children}</span>
    </AxButton>
  )
})

/** A square button with only an icon. `label` is its name for screen readers and its tooltip. */
export function IconButton({ icon: Icon, label, disabled = false, variant = 'ghost', ...rest }) {
  return <AxIconButton label={label} tooltip={label} icon={<Icon className="h-5 w-5" aria-hidden />} variant={variant} isDisabled={disabled} {...rest} />
}

// ── Page header ────────────────────────────────────────────────────────────

export function PageHeader({ title, subtitle, actions, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="break-words text-[1.375rem] font-extrabold leading-tight tracking-tight sm:text-[1.75rem]" style={{ color: 'var(--text-1)' }}>{title}</h1>
        {subtitle && <p className="mt-1 text-sm" style={{ color: 'var(--text-2)' }}>{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

// ── Empty state ────────────────────────────────────────────────────────────

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <Card className="py-6">
      <AxEmptyState title={title} description={description} actions={action} headingLevel={2} icon={Icon && <Icon className="h-7 w-7" style={{ color: 'var(--accent)' }} />} />
    </Card>
  )
}

// ── Skeleton ───────────────────────────────────────────────────────────────

export function Skeleton({ height = 16, width = '100%', radius = 8, className = '' }) {
  return <AxSkeleton height={height} width={width} radius={radius > 20 ? 'rounded' : 2} className={className} />
}

export function CardSkeleton({ lines = 3, height = 140 }) {
  return (
    <Card className="flex flex-col gap-3" style={{ minHeight: height }} aria-busy="true">
      <Skeleton height={18} width="45%" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} height={12} width={`${90 - i * 12}%`} />
      ))}
    </Card>
  )
}

// ── Form field ─────────────────────────────────────────────────────────────

// 16px minimum — anything smaller makes iOS Safari zoom the viewport on focus
const CONTROL = {
  width: '100%',
  minHeight: 46,
  padding: '0 12px',
  borderRadius: 'var(--radius-element)',
  fontSize: 16,
  fontWeight: 500,
  border: '1px solid var(--input-border)',
  backgroundColor: 'var(--field-bg)',
  color: 'var(--text-1)',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
  appearance: 'none',
  WebkitAppearance: 'none',
  display: 'block',
}

export const controlStyle = CONTROL

export function Label({ children, htmlFor }) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block text-[13px] font-semibold"
      style={{ color: 'var(--text-2)' }}
    >
      {children}
    </label>
  )
}

export function Field({ label, hint, error, children, htmlFor }) {
  return (
    <div>
      {label && <Label htmlFor={htmlFor}>{label}</Label>}
      {children}
      {hint && !error && (
        <p className="mt-1 text-xs" style={{ color: 'var(--text-3)' }}>
          {hint}
        </p>
      )}
      {error && (
        <p className="mt-1 text-xs font-semibold" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      )}
    </div>
  )
}

export const Input = forwardRef(function Input({ style, ...rest }, ref) {
  return <input ref={ref} style={{ ...CONTROL, ...style }} {...rest} />
})

// The phone's own picker is the easiest one to use, so this stays a native select.
const ARROW = {
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%237d8497' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E")`,
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'right 10px center',
  paddingRight: 32,
  textOverflow: 'ellipsis',
}

export const Select = forwardRef(function Select({ style, children, ...rest }, ref) {
  return (
    <select ref={ref} style={{ ...CONTROL, ...ARROW, ...style }} {...rest}>
      {children}
    </select>
  )
})

export const Textarea = forwardRef(function Textarea({ style, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      style={{ ...CONTROL, minHeight: 88, padding: '10px 12px', resize: 'vertical', ...style }}
      {...rest}
    />
  )
})

// ── Segmented control ──────────────────────────────────────────────────────

/** Picks one value: a filter or a mode. For the parts of a page, use Tabs. */
export function SegmentedControl({ options, value, onChange, label = 'Show', size = 'md' }) {
  return (
    <div className="no-scrollbar max-w-full overflow-x-auto">
      <AxSegmentedControl label={label} value={String(value)} onChange={onChange} size={size === 'sm' ? 'sm' : 'md'}>
        {options.map((o) => <SegmentedControlItem key={o.value} value={String(o.value)} label={String(o.label)} />)}
      </AxSegmentedControl>
    </div>
  )
}

/** The parts of a page. Slides sideways when it is wider than the screen. */
export function Tabs({ options, value, onChange }) {
  return (
    <TabList value={value} onChange={onChange} hasDivider size="lg">
      {options.map((o) => <Tab key={o.value} value={o.value} label={o.label} endContent={o.count ? <span className="rounded-full px-1.5 text-xs font-bold tabular-nums" style={{ background: 'var(--input-bg)', color: 'var(--text-2)' }}>{o.count}</span> : undefined} />)}
    </TabList>
  )
}

// ── Progress ───────────────────────────────────────────────────────────────

export function ProgressBar({ value = 0, color = 'var(--accent)', height = 8 }) {
  const pct = Math.max(0, Math.min(100, value))
  return (
    <div
      className="w-full overflow-hidden"
      style={{ height, borderRadius: 999, background: 'rgba(var(--accent-rgb),0.12)' }}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        style={{
          height: '100%',
          width: `${pct}%`,
          borderRadius: 999,
          background: color,
          transition: 'width 0.5s cubic-bezier(0.4,0,0.2,1)',
        }}
      />
    </div>
  )
}

export function ProgressRing({ value = 0, size = 64, stroke = 6, color = 'var(--accent)', label, sublabel }) {
  const pct = Math.max(0, Math.min(100, value))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(var(--accent-rgb),0.14)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * pct) / 100}
          style={{ transition: 'stroke-dashoffset 0.6s cubic-bezier(0.4,0,0.2,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>
          {label ?? `${pct}%`}
        </span>
        {sublabel && (
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-3)' }}>
            {sublabel}
          </span>
        )}
      </div>
    </div>
  )
}

// ── Stat tile ──────────────────────────────────────────────────────────────

export function StatTile({ label, value, hint, icon: Icon, tone = 'neutral' }) {
  const toneColor =
    tone === 'positive' ? 'var(--success)' : tone === 'negative' ? 'var(--danger)' : 'var(--text-1)'
  return (
    <Card className="flex flex-col gap-1" style={{ padding: '1rem' }}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold" style={{ color: 'var(--text-2)' }}>
          {label}
        </span>
        {Icon && <Icon className="h-4 w-4" style={{ color: 'var(--text-3)' }} />}
      </div>
      <span className="text-xl font-extrabold tabular-nums tracking-tight" style={{ color: toneColor }}>
        {value}
      </span>
      {hint && (
        <span className="text-xs font-medium" style={{ color: 'var(--text-2)' }}>
          {hint}
        </span>
      )}
    </Card>
  )
}

// ── Badge ──────────────────────────────────────────────────────────────────

export function Badge({ children, color = 'var(--accent)', bg }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold"
      style={{ color, background: bg || `color-mix(in srgb, ${color} 14%, transparent)` }}
    >
      {children}
    </span>
  )
}

// ── Sheet / modal ──────────────────────────────────────────────────────────

/**
 * Bottom sheet on mobile, centred dialog on desktop. Handles Escape, focus
 * return, scroll lock and a labelled dialog role — the hand-rolled sheets
 * scattered through the app did none of that.
 */
/**
 * Body scroll lock, counted rather than saved-and-restored.
 *
 * Each sheet used to snapshot `body.style.overflow` on open and write it back
 * on close. Open a second sheet from inside the first and the snapshot is
 * already "hidden", so closing them in the wrong order left the page
 * permanently unscrollable — which reads as the whole app having frozen, with
 * a restart the only way out. A depth counter cannot get stuck that way.
 */
let scrollLockDepth = 0

function lockBodyScroll() {
  scrollLockDepth += 1
  document.body.style.overflow = 'hidden'
}

function unlockBodyScroll() {
  scrollLockDepth = Math.max(0, scrollLockDepth - 1)
  if (scrollLockDepth === 0) document.body.style.overflow = ''
}

export function Sheet({ open, onClose, title, children, footer, maxWidth = 520 }) {
  const panelRef = useRef(null)
  const restoreFocusRef = useRef(null)

  // Held in a ref so the effect below does NOT depend on it.
  //
  // Every caller passes an inline arrow (`onClose={() => setOpen(false)}`), so
  // its identity changes on every render of the parent — including the render
  // caused by typing a single character into a field inside the sheet. With
  // `onClose` in the dependency array, that re-ran the effect: the cleanup
  // fired, restored focus to whatever opened the sheet, and the input lost the
  // cursor after each keystroke.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return undefined
    restoreFocusRef.current = document.activeElement
    lockBodyScroll()
    // Escape closes only the top sheet, not the form it was opened from.
    const depth = scrollLockDepth
    const onKey = (e) => {
      if (e.key === 'Escape' && scrollLockDepth === depth) onCloseRef.current?.()
    }
    document.addEventListener('keydown', onKey)
    // Move focus into the panel so screen readers and keyboards follow it
    const t = setTimeout(() => panelRef.current?.focus(), 30)
    return () => {
      clearTimeout(t)
      document.removeEventListener('keydown', onKey)
      unlockBodyScroll()
      restoreFocusRef.current?.focus?.()
    }
  }, [open])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center">
      <div
        className="absolute inset-0"
        style={{ background: 'rgba(8,10,16,0.55)' }}
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="scroll-touch relative w-full overflow-y-auto outline-none"
        style={{
          maxWidth,
          maxHeight: '90dvh',
          background: 'var(--surface)',
          border: '1px solid var(--card-border)',
          borderBottom: 'none',
          borderRadius: '22px 22px 0 0',
          boxShadow: '0 -8px 48px rgba(0,0,0,0.24)',
          padding: '12px 20px max(24px, env(safe-area-inset-bottom))',
        }}
      >
        <div
          className="mx-auto mb-3 h-1 w-10 rounded-full sm:hidden"
          style={{ background: 'var(--card-border)' }}
          aria-hidden
        />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold tracking-tight" style={{ color: 'var(--text-1)' }}>
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:opacity-70"
            style={{ color: 'var(--text-2)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
        {footer && <div className="mt-5">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}
