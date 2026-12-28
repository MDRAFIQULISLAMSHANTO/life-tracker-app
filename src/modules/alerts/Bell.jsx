'use client'

import Link from 'next/link'
import { Bell as BellIcon } from 'lucide-react'
import { useAlerts } from './AlertsContext'

export default function Bell() {
  const { unread } = useAlerts()
  return (
    <Link href="/dashboard/notifications" aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
      className="relative flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)', color: 'var(--text-2)' }}>
      <BellIcon className="h-4 w-4" aria-hidden />
      {unread > 0 && <span aria-hidden className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums" style={{ background: 'var(--danger)', color: '#fff' }}>{unread > 9 ? '9+' : unread}</span>}
    </Link>
  )
}
