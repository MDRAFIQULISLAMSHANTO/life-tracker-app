'use client'

import Link from 'next/link'

/** One figure that opens the records behind it. */
export default function LinkStat({ href, label, value, hint, tone }) {
  return (
    <Link href={href} className="glass-card !p-4 block min-w-0 transition-transform hover:-translate-y-0.5 active:scale-[0.98]">
      <span className="block text-xs font-bold" style={{ color: 'var(--text-2)' }}>{label}</span>
      <span className="mt-1 block break-words text-base font-extrabold tabular-nums sm:text-lg" style={{ color: tone || 'var(--text-1)' }}>{value}</span>
      {hint && <span className="mt-0.5 block text-xs" style={{ color: 'var(--text-2)' }}>{hint}</span>}
    </Link>
  )
}
