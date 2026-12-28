'use client'

import { useMemo } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useWork } from '../../context/WorkContext'
import { useTeamProjects } from '../project/TeamProjectsContext'

/** Everything I can invoice: my own projects, and the team projects I own with their private deal. */
export function useMoneyProjects() {
  const { user } = useAuth()
  const { projects, deals } = useWork()
  const team = useTeamProjects().projects
  return useMemo(() => [
    ...team.filter((p) => p.ownerId === user?.uid).map((p) => ({
      clientId: null, price: 0, currency: p.currency, ...deals.find((d) => d.id === p.id), id: p.id, name: p.name, status: p.status, team: true,
    })),
    ...projects,
  ], [projects, deals, team, user?.uid])
}

/** Every project an entry in my accounts can belong to, including team projects someone else owns. */
export function useAllProjects() {
  const { projects } = useWork()
  const team = useTeamProjects().projects
  return useMemo(() => [...team, ...projects].map((p) => ({ id: p.id, name: p.name, done: p.status === 'done' })), [projects, team])
}
