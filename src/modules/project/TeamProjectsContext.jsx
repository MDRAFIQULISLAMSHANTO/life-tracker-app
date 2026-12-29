'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore'
import { useAuth } from '../../context/AuthContext'
import { db } from '../../lib/firebase'
import { TEAM_ENABLED } from './fields'
import { useLive } from './client'

const EMPTY = { enabled: false, projects: [], trashed: [], myTasks: [], myQuestions: [], myPay: [], tasksFailed: false, isSuper: false, loading: false, error: null }
const Context = createContext(EMPTY)

/**
 * One listener per project I'm in. A project where I can't open this kind of
 * item refuses its own listener and leaves the others alone. `make` gets the
 * collection, me and the project, and returns a query or one document. It runs
 * again only when a project, its `tag` or `label` changes.
 */
export function usePerProject(uid, projects, name, make, label = '') {
  const mine = projects.filter((p) => p.memberIds.includes(uid))
  const key = uid ? `${uid}:${name}:${label}:${mine.map((p) => `${p.id}${p.tag || ''}`).sort().join()}` : ''
  const [state, setState] = useState({ key: '', lists: {}, failed: false })
  useEffect(() => {
    setState({ key, lists: {}, failed: false })
    if (!key) return undefined
    const stops = mine.map((p) => onSnapshot(
      make(collection(db, 'projects', p.id, name), uid, p),
      (s) => setState((v) => (v.key === key ? { ...v, lists: { ...v.lists, [p.id]: (s.docs || [s]).filter((d) => d.exists()).map((d) => ({ id: d.id, ...d.data() })) } } : v)),
      (e) => setState((v) => (v.key === key ? { ...v, lists: { ...v.lists, [p.id]: [] }, failed: v.failed || e?.code !== 'permission-denied' } : v))))
    return () => stops.forEach((stop) => stop())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const names = mine.map((p) => p.name).join()
  return useMemo(() => ({
    failed: state.failed,
    loading: mine.some((p) => state.key !== key || !state.lists[p.id]),
    items: state.key === key ? mine.flatMap((p) => (state.lists[p.id] || []).map((t) => ({ ...t, projectId: p.id, projectName: p.name, prefix: p.taskPrefix }))) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [state, key, names])
}

const myOpenTasks = (c, uid) => query(c, where('visibleTo', 'array-contains', uid), where('trashed', '==', false), where('open', '==', true))
const myQuestions = (c, uid) => query(c, where('visibleTo', 'array-contains', uid), where('trashed', '==', false))
const myPay = (c, uid) => query(c, where('toUid', '==', uid), where('trashed', '==', false))

function LiveProvider({ uid, children }) {
  const superDoc = useLive(uid && `super:${uid}`, () => doc(db, 'superusers', uid))
  const isSuper = !!superDoc.data
  const all = collection(db, 'projects')
  const list = useLive(uid && !superDoc.loading && `projects:${uid}:${isSuper}`, () =>
    isSuper ? query(all, where('trashed', '==', false)) : query(all, where('memberIds', 'array-contains', uid), where('trashed', '==', false)))
  const trash = useLive(uid && `trash:${uid}`, () => query(all, where('memberIds', 'array-contains', uid), where('ownerId', '==', uid), where('trashed', '==', true)))
  const my = usePerProject(uid, list.data || [], 'tasks', myOpenTasks)
  const asked = usePerProject(uid, list.data || [], 'questions', myQuestions)
  const pay = usePerProject(uid, list.data || [], 'payouts', myPay)
  const value = useMemo(() => ({
    myPay: pay.items,
    myTasks: my.items, tasksFailed: my.failed || asked.failed,
    myQuestions: asked.items.filter((q) => q.status === 'open' && q.answerFrom === uid),
    enabled: true, isSuper, projects: list.data || [], trashed: trash.data || [], loading: superDoc.loading || list.loading, error: list.error,
  }), [isSuper, superDoc.loading, list, trash, my, asked, pay, uid])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

/** Team projects I'm in. Opens no listeners at all while the feature is off. */
export function TeamProjectsProvider({ children }) {
  const { user } = useAuth()
  if (!TEAM_ENABLED) return children
  return <LiveProvider uid={user?.uid || null}>{children}</LiveProvider>
}
export const useTeamProjects = () => useContext(Context)
