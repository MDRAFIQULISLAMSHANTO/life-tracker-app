'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { HelpCircle, Settings, X } from 'lucide-react'
import { SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav'
import { isActivePath, moduleFor } from '../../lib/modules'
import { projectColors } from '../../modules/project/colors'
import { useTeamProjects } from '../../modules/project/TeamProjectsContext'
import Logo from '../common/Logo'
import { IconButton } from '../ui'
import { ICONS } from './moduleIcons'
import ModuleSwitcher from './ModuleSwitcher'
import { SearchButton } from './Search'

const FOOT = [
  { icon: Settings, label: 'Settings', path: '/dashboard/settings' },
  { icon: HelpCircle, label: 'Help', path: '/contact' },
]

export default function Sidebar({ isOpen, onClose }) {
  const pathname = usePathname()
  const current = moduleFor(pathname)
  const { projects } = useTeamProjects()
  const colors = projectColors(projects)
  const open = projects.filter((p) => p.status !== 'done').sort((a, b) => a.name.localeCompare(b.name))

  useEffect(() => {
    if (!isOpen) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  const item = ({ path, label, ...rest }) => <SideNavItem key={path} as={Link} href={path} label={label} isSelected={isActivePath(pathname, path)} onClick={onClose} {...rest} />

  return (
    <>
      {isOpen && <div className="fixed inset-0 z-40 lg:hidden" style={{ background: 'rgba(8,10,16,0.55)' }} onClick={onClose} aria-hidden />}
      {/* Closed on a phone, it is hidden from the keyboard and screen readers too. */}
      <aside className={`glass-sidebar fixed inset-y-0 left-0 z-50 flex h-[100dvh] min-h-0 w-[min(85vw,17rem)] flex-col transition-[transform,visibility] duration-200 ease-out lg:visible lg:static lg:h-full lg:w-64 lg:translate-x-0 print:hidden ${isOpen ? 'translate-x-0' : 'invisible -translate-x-full'}`}>
        <div className="flex items-center justify-between px-4 pb-2" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
          <Link href="/dashboard" onClick={onClose} aria-label="Livio home"><Logo height={38} /></Link>
          <span className="lg:hidden"><IconButton icon={X} label="Close menu" onClick={onClose} /></span>
        </div>
        <nav aria-label="Main" className="scroll-touch flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-3">
          <SearchButton className="hidden lg:flex" />
          <ModuleSwitcher onNavigate={onClose} />
          {current.groups.map((g) => (
            <SideNavSection key={g.label} title={g.label} isHeaderHidden={current.groups.length === 1}>
              {g.items.map((i) => item({ path: i.path, label: i.label, icon: ICONS[i.icon] }))}
            </SideNavSection>
          ))}
          {current.id === 'project' && open.length > 0 && (
            <SideNavSection title="Open projects">
              {open.map((p) => item({ path: `/dashboard/projects/${p.id}`, label: p.name, icon: <span className="flex h-5 w-5 items-center justify-center"><span className="h-2.5 w-2.5 rounded-full" style={{ background: colors.get(p.id) }} /></span> }))}
            </SideNavSection>
          )}
        </nav>
        <div className="border-t p-3" style={{ borderColor: 'var(--card-border)', paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          {FOOT.map(item)}
        </div>
      </aside>
    </>
  )
}
