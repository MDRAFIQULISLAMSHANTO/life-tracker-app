'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CommandPalette } from '@astryxdesign/core/CommandPalette'
import { createStaticSource } from '@astryxdesign/core/Typeahead'
import { Search as SearchIcon } from 'lucide-react'
import { MODULES } from '../../lib/modules'
import { useTeamProjects } from '../../modules/project/TeamProjectsContext'
import { clientName, useWork } from '../../context/WorkContext'
import { openAi } from '../chat/openAi'

const OPEN = 'livio:search'
const LABEL = 'Search Livio'
export const openSearch = () => window.dispatchEvent(new Event(OPEN))

/** Find a page, project, client or open task by name. Ctrl+K opens it anywhere. */
export default function Search() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const { projects, myTasks } = useTeamProjects()
  const { projects: own, clients } = useWork()

  useEffect(() => {
    const show = () => setOpen(true)
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o) } }
    // The palette opens nothing on Enter until a row is picked with the arrows: open the top match.
    const onEnter = (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.target.getAttribute?.('aria-activedescendant')) return
      const box = e.target.closest?.(`dialog[aria-label="${LABEL}"]`)
      if (!box || e.target.tagName !== 'INPUT' || !e.target.value.trim()) return
      const top = box.querySelector('[role="option"]')
      if (top) { e.preventDefault(); e.stopPropagation(); top.click() }
    }
    window.addEventListener(OPEN, show)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keydown', onEnter, true)
    return () => { window.removeEventListener('keydown', onEnter, true); window.removeEventListener(OPEN, show); window.removeEventListener('keydown', onKey) }
  }, [])

  const source = useMemo(() => {
    const item = (group, label, path, words = '') => ({ id: path, label, auxiliaryData: { group, words } })
    return createStaticSource([
      ...projects.map((p) => item('Projects', p.name, `/dashboard/projects/${p.id}`, p.taskPrefix)),
      ...own.map((p) => item('Projects', p.name, `/dashboard/projects/${p.id}`)),
      ...MODULES.flatMap((m) => m.groups.flatMap((g) => g.items.map((i) => item('Pages', i.label === 'Dashboard' ? m.title : i.label, i.path, m.label)))),
      item('Pages', 'Settings', '/dashboard/settings', 'theme dark export password'),
      item('Pages', 'Notifications', '/dashboard/notifications'),
      { id: 'ai', label: 'Ask Livio AI', auxiliaryData: { group: 'Pages', words: 'chat advisor' } },
      ...clients.map((c) => item('Clients', clientName(c), `/dashboard/clients?id=${c.id}`)),
      ...myTasks.map((t) => item('Open tasks', `${t.prefix}-${t.number} ${t.title}`, `/dashboard/projects/${t.projectId}/tasks/${t.id}`, t.projectName)),
    ], { keywords: (i) => [i.auxiliaryData.words] })
  }, [projects, own, clients, myTasks])

  return (
    <CommandPalette isOpen={open} onOpenChange={setOpen} searchSource={source} label={LABEL} emptySearchText="Nothing found"
      onValueChange={(id) => { setOpen(false); if (id === 'ai') openAi(); else router.push(id) }} />
  )
}

export function SearchButton({ className = '' }) {
  return (
    <button type="button" onClick={openSearch} className={`min-h-[44px] items-center gap-2.5 rounded-[10px] border px-3 text-sm font-medium ${className}`} style={{ background: 'var(--field-bg)', borderColor: 'var(--card-border)', color: 'var(--text-2)' }}>
      <SearchIcon className="h-4 w-4 shrink-0" aria-hidden />
      <span className="flex-1 text-left">Search</span>
      <kbd className="hidden rounded border px-1.5 py-0.5 text-[11px] font-semibold lg:inline" style={{ borderColor: 'var(--card-border)' }}>Ctrl K</kbd>
    </button>
  )
}
