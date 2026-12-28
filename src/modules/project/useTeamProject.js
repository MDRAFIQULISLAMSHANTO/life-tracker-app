'use client'

import { collection, doc } from 'firebase/firestore'
import { useAuth } from '../../context/AuthContext'
import { db } from '../../lib/firebase'
import { can } from '../people/permissions'
import { useLive } from './client'
import { useTeamProjects } from './TeamProjectsContext'

/** One team project with my access to it. `project` is null when I can't open it. */
export function useTeamProject(id) {
  const { user } = useAuth()
  const { enabled, isSuper } = useTeamProjects()
  const uid = user?.uid
  const live = useLive(enabled && uid && `project:${id}:${uid}`, () => doc(db, 'projects', id))
  const mine = useLive(enabled && uid && `me:${id}:${uid}`, () => doc(db, 'projects', id, 'members', uid))
  const me = mine.data
  const seesPeople = isSuper || can(me, 'members')
  const members = useLive(seesPeople && `members:${id}:${uid}`, () => collection(db, 'projects', id, 'members'))
  const open = live.data && (isSuper || me?.status === 'active')
  return {
    uid, me, isSuper, seesPeople, members,
    project: open ? live.data : null,
    people: (members.data || []).filter((m) => m.status === 'active'),
    // Includes people who left: their old tasks and comments still show a name.
    nameOf: (u) => (members.data || []).find((m) => m.id === u)?.name || (u === uid ? 'You' : 'Someone'),
    loading: enabled && (live.loading || mine.loading),
    failed: live.error === 'failed',
  }
}
