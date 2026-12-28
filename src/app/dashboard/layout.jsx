'use client'

import { useState, useEffect } from 'react'
import Sidebar from '../../components/layout/Sidebar'
import TopBar from '../../components/layout/TopBar'
import ModuleSwitcher from '../../components/layout/ModuleSwitcher'
import MobileTabBar from '../../components/layout/MobileTabBar'
import AiAdvisor from '../../components/chat/AiAdvisor'
import { ContentProvider } from '../../context/ContentContext'
import { DashboardTodayProvider } from '../../context/DashboardTodayContext'
import { PrivacyProvider } from '../../context/PrivacyContext'
import { GrowthProvider } from '../../context/GrowthContext'
import { WorkProvider } from '../../context/WorkContext'
import { TeamProjectsProvider } from '../../modules/project/TeamProjectsContext'
import { AlertsProvider } from '../../modules/alerts/AlertsContext'
import { takeInvite } from '../../modules/people/pendingInvite'
import { useAuth } from '../../context/AuthContext'
import { useRouter } from 'next/navigation'
import { QuickAddProvider } from '../../context/QuickAddContext'
import { ToastProvider } from '../../context/ToastContext'
import ReminderRunner from '../../components/ReminderRunner'
import FirstRunSheet from '../../components/dashboard/FirstRunSheet'

export default function DashboardLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const router = useRouter()
  const { user } = useAuth()

  // Signing in always lands here; go back to the invite that started it.
  useEffect(() => {
    if (!user) return
    const token = takeInvite()
    if (token) router.replace(`/invite/${token}`)
  }, [user, router])

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const apply = () => setSidebarOpen(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  return (
    <DashboardTodayProvider>
      <GrowthProvider>
        <WorkProvider>
        <TeamProjectsProvider>
        <AlertsProvider>
        {/* Shared live content (daily quote + study library) — dashboard only,
            so the marketing pages don't open Firestore listeners. */}
        <ContentProvider>
        <PrivacyProvider>
        <QuickAddProvider>
        <ToastProvider>
          <div className="app-shell-h flex overflow-hidden bg-light-gradient dark:bg-dark-gradient" style={{ minHeight: 0 }}>
            <Sidebar isOpen={sidebarOpen} onToggle={() => setSidebarOpen((o) => !o)} />
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <TopBar onMenuClick={() => setSidebarOpen((o) => !o)} />
              <main className="scroll-touch min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y">
                <div
                  className="container mx-auto w-full max-w-7xl px-3 py-4 sm:px-4 sm:py-6 lg:px-6"
                  // Clears the mobile tab bar (64px) plus the home indicator
                  style={{ paddingBottom: 'max(1.5rem, calc(env(safe-area-inset-bottom) + 6.5rem))' }}
                >
                  {/* The side menu has it on desktop */}
                  <ModuleSwitcher className="mb-4 lg:hidden print:hidden" />
                  {children}
                </div>
              </main>
            </div>
            <MobileTabBar />
            <AiAdvisor />
            <ReminderRunner />
            <FirstRunSheet />
          </div>
        </ToastProvider>
        </QuickAddProvider>
        </PrivacyProvider>
        </ContentProvider>
        </AlertsProvider>
        </TeamProjectsProvider>
        </WorkProvider>
      </GrowthProvider>
    </DashboardTodayProvider>
  )
}
