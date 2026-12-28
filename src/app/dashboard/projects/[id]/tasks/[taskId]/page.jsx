'use client'

import { useParams } from 'next/navigation'
import { useAuth } from '../../../../../../context/AuthContext'
import TaskPage from '../../../../../../modules/tasks/TaskPage'

export default function Page() {
  const { id, taskId } = useParams()
  const { user, loading } = useAuth()
  if (loading || !user) return null
  return <TaskPage key={taskId} projectId={id} taskId={taskId} />
}
