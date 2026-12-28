'use client'

import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { localCacheKey, subscribeUserPayloadDoc, writeUserPayloadDoc } from '../lib/firestoreUserSync'

/**
 * One per-user document, kept in localStorage and Firestore.
 *
 * Same rules as the finance/growth/today providers: read the cache only once
 * auth has resolved, never write before Firestore has said what exists, debounce
 * writes, and flush them when the app is backgrounded.
 *
 * `path` and `normalize` must be stable (module-level) references.
 */
export function useSyncedDoc({ storageKey, path, normalize }) {
  const { user, loading: authLoading } = useAuth()
  const uid = user?.uid || null
  const [state, setState] = useState(() => normalize(null))
  // State, not a ref, so the persist effect can't run while `state` still
  // belongs to the previous account. `undefined` means "not hydrated yet".
  const [hydratedUid, setHydratedUid] = useState(undefined)
  const stateRef = useRef(state)
  const applyingRemoteRef = useRef(false)
  const remoteReadyRef = useRef(false)
  const timerRef = useRef(null)

  useEffect(() => { stateRef.current = state }, [state])

  useEffect(() => {
    if (authLoading) return
    remoteReadyRef.current = false
    applyingRemoteRef.current = false
    clearTimeout(timerRef.current)
    timerRef.current = null
    let loaded
    try {
      loaded = normalize(JSON.parse(window.localStorage.getItem(localCacheKey(storageKey, uid)) || 'null'))
    } catch {
      loaded = normalize(null)
    }
    stateRef.current = loaded
    setState(loaded)
    setHydratedUid(uid)
  }, [uid, authLoading, storageKey, normalize])

  useEffect(() => {
    if (hydratedUid === undefined || hydratedUid !== uid) return
    try {
      window.localStorage.setItem(localCacheKey(storageKey, uid), JSON.stringify(state))
    } catch {
      // quota / private mode: the cloud copy is still authoritative
    }
  }, [state, uid, hydratedUid, storageKey])

  useEffect(() => {
    if (!uid || hydratedUid !== uid) return undefined
    return subscribeUserPayloadDoc({
      userId: uid,
      pathSegments: path,
      onRemote: ({ exists, payload }) => {
        const first = !remoteReadyRef.current
        remoteReadyRef.current = true
        if (!exists) {
          if (first) writeUserPayloadDoc(uid, path, stateRef.current).catch(() => {})
          return
        }
        // A queued local edit is newer than this snapshot: let it win.
        if (!payload || timerRef.current) return
        const next = normalize(payload)
        if (JSON.stringify(next) === JSON.stringify(stateRef.current)) return
        applyingRemoteRef.current = true
        setState(next)
      },
    })
  }, [uid, hydratedUid, path, normalize])

  useEffect(() => {
    if (!uid || hydratedUid !== uid) return undefined
    if (applyingRemoteRef.current) {
      applyingRemoteRef.current = false
      return undefined
    }
    if (!remoteReadyRef.current) return undefined
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      writeUserPayloadDoc(uid, path, stateRef.current).catch(() => {})
    }, 450)
    return () => clearTimeout(timerRef.current)
  }, [state, uid, hydratedUid, path])

  useEffect(() => {
    if (!uid || hydratedUid !== uid) return undefined
    const flush = () => {
      if (!timerRef.current) return
      clearTimeout(timerRef.current)
      timerRef.current = null
      writeUserPayloadDoc(uid, path, stateRef.current).catch(() => {})
    }
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
    }
  }, [uid, hydratedUid, path])

  return { state, setState, hydrated: hydratedUid !== undefined && hydratedUid === uid }
}
