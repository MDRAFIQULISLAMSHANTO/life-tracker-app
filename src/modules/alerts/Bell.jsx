'use client'

import Link from 'next/link'
import { Bell as BellIcon } from 'lucide-react'
import { useAlerts } from './AlertsContext'

export default function Bell() {
  const { unread } = useAlerts()
  return (
    <Link href="/dashboard/notifications" aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
      className="relative flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-[var(--input-bg)]" style={{ color: 'var(--text-1)' }}>
      <BellIcon className="h-5 w-5" aria-hidden />
      {unread > 0 && <span aria-hidden className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums" style={{ background: '#cf2532', color: '#fff' }}>{unread > 9 ? '9+' : unread}</span>}
    </Link>
  )
}
