'use client'

import { useEffect, useState } from 'react'
import { onSnapshot } from 'firebase/firestore'
import { auth } from '../../lib/firebase'

/** Calls the team project API as the signed-in user. Throws an Error carrying `status`, `code`, `current`… */
export async function teamApi(method, path, body, headers) {
  const token = await auth?.currentUser?.getIdToken?.()
  if (!token) throw new Error('Sign in again to continue.')
  let res
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error('You seem to be offline. Nothing was changed.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || 'Could not reach the server.'), { ...data, status: res.status })
  return data
}

/**
 * A live document or query. `make` returns the reference (or null to wait) and
 * is re-run only when `key` changes. `error` is 'denied' when access is gone.
 */
export function useLive(key, make) {
  const [state, setState] = useState({ key: null, data: null, loading: true, error: null })
  useEffect(() => {
    const ref = key ? make() : null
    if (!ref) { setState({ key, data: null, loading: false, error: null }); return undefined }
    setState({ key, data: null, loading: true, error: null })
    return onSnapshot(ref,
      (s) => setState({ key, loading: false, error: null, data: s.docs ? s.docs.map((d) => ({ id: d.id, ...d.data() })) : s.exists() ? { id: s.id, ...s.data() } : null }),
      (e) => setState({ key, data: null, loading: false, error: e?.code === 'permission-denied' ? 'denied' : 'failed' }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  // Until the effect has caught up with a new key, the old record must not show.
  return state.key === key ? state : { data: null, loading: true, error: null }
}
