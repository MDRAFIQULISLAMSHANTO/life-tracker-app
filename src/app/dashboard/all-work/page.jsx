'use client'

import { Suspense } from 'react'
import { useAuth } from '../../../context/AuthContext'
import AllWork from '../../../modules/work/AllWork'

export default function AllWorkPage() {
  const { user, loading } = useAuth()
  if (loading || !user) return null
  return <Suspense fallback={null}><AllWork /></Suspense>
}
