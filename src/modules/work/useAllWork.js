'use client'

import { useMemo } from 'react'
import { doc, limit, query, where } from 'firebase/firestore'
import { useAuth } from '../../context/AuthContext'
import { can } from '../people/permissions'
import { usePerProject, useTeamProjects } from '../project/TeamProjectsContext'

const LIMIT = 500
const NONE = []
const myself = (c, uid) => doc(c, uid)
const everyone = (c) => c
const mineOnly = (p, area, uid) => (p.me.perms[area].scope === 'all' ? [] : [where('visibleTo', 'array-contains', uid)])
const tasksOf = (open) => (c, uid, p) => query(c, ...mineOnly(p, 'tasks', uid), where('trashed', '==', false), where('open', '==', open), limit(LIMIT))
const openTasks = tasksOf(true)
const doneTasks = tasksOf(false)
const questionsOf = (c, uid, p) => query(c, ...mineOnly(p, 'questions', uid), where('trashed', '==', false), limit(LIMIT))

/** Tasks and questions of every team project I'm in, each asked for only as far as my access there goes. */
export function useAllWork({ done = false } = {}) {
  const { user } = useAuth()
  const uid = user?.uid
  const { projects, isSuper, loading } = useTeamProjects()
  const mine = usePerProject(uid, projects, 'members', myself)
  const active = useMemo(() => {
    const access = new Map(mine.items.map((m) => [m.projectId, m]))
    return projects.filter((p) => access.get(p.id)?.status === 'active').map((p) => ({ ...p, me: access.get(p.id) }))
  }, [projects, mine.items])
  // The access is part of the key: when it changes, the question to the database changes too.
  const that = (area) => active.filter((p) => can(p.me, area)).map((p) => ({ ...p, tag: p.me.perms[area].scope }))
  const people = usePerProject(uid, that('members'), 'members', everyone)
  const open = usePerProject(uid, that('tasks'), 'tasks', openTasks)
  const finished = usePerProject(uid, done ? that('tasks') : NONE, 'tasks', doneTasks, 'done')
  const questions = usePerProject(uid, that('questions'), 'questions', questionsOf)
  const names = useMemo(() => new Map(people.items.map((m) => [m.id, m.name])), [people.items])
  return {
    uid, isSuper, projects: active, questions: questions.items.filter((q) => !q.purging),
    tasks: useMemo(() => [...open.items, ...finished.items].filter((t) => !t.purging), [open.items, finished.items]),
    people: useMemo(() => [...new Map(people.items.filter((m) => m.status === 'active').map((m) => [m.id, m])).values()].sort((a, b) => a.name.localeCompare(b.name)), [people.items]),
    membersOf: (projectId) => people.items.filter((m) => m.projectId === projectId && m.status === 'active'),
    nameOf: (id) => names.get(id) || (id === uid ? 'You' : 'Someone'),
    accessOf: (projectId) => ({ uid, isSuper, me: active.find((p) => p.id === projectId)?.me || null }),
    loading: loading || mine.loading || open.loading,
    failed: mine.failed || open.failed || finished.failed || questions.failed,
    full: [...new Set(open.items.map((t) => t.projectId))].some((id) => open.items.filter((t) => t.projectId === id).length >= LIMIT),
  }
}
