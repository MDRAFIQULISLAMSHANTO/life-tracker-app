'use client'

import Link from 'next/link'
import { Bell, CheckCheck, ChevronRight, CreditCard, FolderKanban, Landmark, ListChecks, Receipt, Repeat2, Users } from 'lucide-react'
import { useAlerts } from '../../../modules/alerts/AlertsContext'
import { Badge, Button, Card, EmptyState, PageHeader } from '../../../components/ui'

const ICONS = { task: ListChecks, project: FolderKanban, invoice: Receipt, card: CreditCard, loan: Landmark, recurring: Repeat2 }

function Row({ item, href, title, note, onOpen }) {
  const Icon = ICONS[item.kind] || Users
  return (
    <li>
      <Link href={href} onClick={onOpen} className="flex min-h-[56px] items-center gap-3 rounded-xl px-3 py-2 hover:opacity-90" style={{ background: 'var(--input-bg)' }}>
        <Icon className="h-4 w-4 shrink-0" style={{ color: item.late ? 'var(--danger)' : 'var(--accent)' }} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className={`block break-words text-sm ${item.unread ? 'font-bold' : ''}`} style={{ color: 'var(--text-1)' }}>{title}</span>
          {note && <span className="block text-xs" style={{ color: 'var(--text-2)' }}>{note}</span>}
        </span>
        {item.unread && <Badge>New</Badge>}
        <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-3)' }} aria-hidden />
      </Link>
    </li>
  )
}

const when = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function NotificationsPage() {
  const { due, news, unread, markRead, markAllRead } = useAlerts()
  const section = (title, items, row) => items.length > 0 && (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>{title}</h2>
      <ul className="flex flex-col gap-2">{items.map(row)}</ul>
    </Card>
  )
  return (
    <div className="space-y-5 pb-24">
      <PageHeader title="Notifications" icon={Bell} subtitle="What is due, and news from your shared projects."
        actions={unread > 0 && <Button size="sm" variant="secondary" onClick={markAllRead}><CheckCheck className="h-4 w-4" /> Mark all as read</Button>} />
      {!due.length && !news.length && <EmptyState icon={Bell} title="Nothing needs you right now" description="Late and due tasks, invoices, card bills and loans show up here." />}
      {section('Due', due, (i) => <Row key={i.id} item={i} href={i.href} title={i.text} onOpen={() => markRead([i])} />)}
      {section('Shared projects', news, (n) => <Row key={n.id} item={n} href={n.url} title={n.title} note={[n.body, when(n.at)].filter(Boolean).join(' · ')} onOpen={() => markRead([n])} />)}
      <Link href="/dashboard/settings#notifications" className="inline-flex min-h-[44px] items-center text-sm font-bold" style={{ color: 'var(--accent)' }}>Email and reminder settings</Link>
    </div>
  )
}
