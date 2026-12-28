'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { collection, doc, limit, query, setDoc, updateDoc } from 'firebase/firestore'
import { useAuth } from '../../context/AuthContext'
import { useDashboardToday } from '../../context/DashboardTodayContext'
import { useFinance } from '../../context/FinanceContext'
import { useWork } from '../../context/WorkContext'
import { db } from '../../lib/firebase'
import { todayKey } from '../../lib/growthMath'
import { useLive } from '../project/client'
import { useTeamProjects } from '../project/TeamProjectsContext'
import { dueItems } from './dueItems'

const Context = createContext({ due: [], news: [], unread: 0, markAllRead: () => {}, markRead: () => {} })

/**
 * Everything behind the bell. "Due" is worked out live from the person's own
 * records; "news" is what others did in shared projects, written by the server.
 * Which due items were seen is saved to the account, so it follows every device.
 */
export function AlertsProvider({ children }) {
  const { user } = useAuth()
  const uid = user?.uid || null
  const { tasks } = useDashboardToday()
  const { projects, invoices } = useWork()
  const { myTasks } = useTeamProjects()
  const { accounts, transactions, cardEmis, loans, recurring } = useFinance()
  const [today, setToday] = useState(todayKey)
  // An app left open overnight must notice the new day.
  useEffect(() => {
    const check = () => setToday(todayKey())
    const timer = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [])

  const seenDoc = useLive(uid && `alerts:${uid}`, () => doc(db, 'users', uid, 'settings', 'alerts'))
  const newsList = useLive(uid && `news:${uid}`, () => query(collection(db, 'users', uid, 'notifications'), limit(30)))

  const due = useMemo(() => {
    const seen = new Set(seenDoc.data?.seen || [])
    return dueItems({ tasks, teamTasks: myTasks.filter((t) => t.leadId === uid || t.assigneeIds.includes(uid)), work: { projects, invoices }, finance: { accounts, transactions, cardEmis, loans, recurring } }, today)
      .map((i) => ({ ...i, unread: !seenDoc.loading && !seen.has(i.id) }))
  }, [tasks, myTasks, uid, projects, invoices, accounts, transactions, cardEmis, loans, recurring, today, seenDoc])
  const news = useMemo(() => (newsList.data || []).map((n) => ({ ...n, ...(n.count > 1 ? { title: `${n.many} (${n.count})`, url: n.manyUrl } : {}), unread: !n.read })), [newsList])

  const markRead = useCallback((items) => {
    const fresh = items.filter((i) => i.unread)
    const ids = fresh.filter((i) => i.kind).map((i) => i.id)
    // Offline or refused: it simply stays unread.
    if (uid && ids.length) setDoc(doc(db, 'users', uid, 'settings', 'alerts'), { seen: [...new Set([...ids, ...(seenDoc.data?.seen || [])])].slice(0, 500) }).catch(() => {})
    fresh.filter((i) => !i.kind).forEach((n) => updateDoc(doc(db, 'users', uid, 'notifications', n.id), { read: true }).catch(() => {}))
  }, [uid, seenDoc])

  const value = useMemo(() => ({
    due, news, markRead,
    unread: due.filter((i) => i.unread).length + news.filter((i) => i.unread).length,
    markAllRead: () => markRead([...due, ...news]),
  }), [due, news, markRead])
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export const useAlerts = () => useContext(Context)
