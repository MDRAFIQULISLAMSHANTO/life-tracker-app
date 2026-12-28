'use client'

import { useCallback, useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { useAuth } from '../../../../context/AuthContext'
import { teamApi } from '../../../../modules/project/client'
import { Badge, Button, Card, CardSkeleton, EmptyState, Input, PageHeader } from '../../../../components/ui'

export default function UsersPage() {
  const { user } = useAuth()
  const [state, setState] = useState({ users: null, next: null, error: '' })
  const [q, setQ] = useState('')
  const uid = user?.uid
  const load = useCallback(async (page) => {
    try {
      const r = await teamApi('GET', `/admin/users${page ? `?page=${encodeURIComponent(page)}` : ''}`)
      setState((s) => ({ users: page ? [...s.users, ...r.users] : r.users, next: r.nextPage, error: '' }))
    } catch (e) { setState((s) => ({ ...s, error: e.message })) }
  }, [])
  useEffect(() => { if (uid) load() }, [uid, load])

  const change = async (u) => {
    if (!window.confirm(u.superuser ? `Remove superuser from ${u.email}?` : `Make ${u.email} a superuser? They can open and change every team project, including its money.`)) return
    try { await teamApi('POST', '/admin/users', { uid: u.uid, superuser: !u.superuser }); await load() } catch (e) { setState((s) => ({ ...s, error: e.message })) }
  }
  if (!state.users) return state.error ? <EmptyState icon={ShieldCheck} title="You can’t open this page" description={state.error} /> : <CardSkeleton />
  const visible = state.users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div className="space-y-5 pb-24">
      <PageHeader title="Users" icon={ShieldCheck} subtitle="Superusers can open every team project. Nobody can see another person’s own money or notes." />
      {state.error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{state.error}</p>}
      <Card className="flex flex-col gap-3">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" aria-label="Search users" />
        <ul className="flex flex-col gap-2">
          {visible.map((u) => (
            <li key={u.uid} className="flex flex-wrap items-center gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--input-bg)' }}>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold" style={{ color: 'var(--text-1)' }}>{u.name || u.email}</span>{u.name && <span className="block truncate text-xs" style={{ color: 'var(--text-2)' }}>{u.email}</span>}</span>
              {u.superuser && <Badge>Superuser</Badge>}
              <Button size="sm" variant="ghost" onClick={() => change(u)}>{u.superuser ? 'Remove' : 'Make superuser'}</Button>
            </li>
          ))}
        </ul>
        {state.next && <Button variant="secondary" onClick={() => load(state.next)}>Show more</Button>}
      </Card>
    </div>
  )
}
