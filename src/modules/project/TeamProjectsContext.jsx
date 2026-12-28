'use client'

import { createContext, useContext, useMemo } from 'react'
import { collection, doc, query, where } from 'firebase/firestore'
import { useAuth } from '../../context/AuthContext'
import { db } from '../../lib/firebase'
import { TEAM_ENABLED } from './fields'
import { useLive } from './client'

const EMPTY = { enabled: false, projects: [], trashed: [], isSuper: false, loading: false, error: null }
const Context = createContext(EMPTY)

function LiveProvider({ uid, children }) {
  const superDoc = useLive(uid && `super:${uid}`, () => doc(db, 'superusers', uid))
  const isSuper = !!superDoc.data
  const all = collection(db, 'projects')
  const list = useLive(uid && !superDoc.loading && `projects:${uid}:${isSuper}`, () =>
    isSuper ? query(all, where('trashed', '==', false)) : query(all, where('memberIds', 'array-contains', uid), where('trashed', '==', false)))
  const trash = useLive(uid && `trash:${uid}`, () => query(all, where('memberIds', 'array-contains', uid), where('ownerId', '==', uid), where('trashed', '==', true)))
  const value = useMemo(() => ({
    enabled: true, isSuper, projects: list.data || [], trashed: trash.data || [], loading: list.loading, error: list.error,
  }), [isSuper, list, trash])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

/** Team projects I'm in. Opens no listeners at all while the feature is off. */
export function TeamProjectsProvider({ children }) {
  const { user } = useAuth()
  if (!TEAM_ENABLED) return children
  return <LiveProvider uid={user?.uid || null}>{children}</LiveProvider>
}
export const useTeamProjects = () => useContext(Context)
