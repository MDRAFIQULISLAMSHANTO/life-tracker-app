'use client'

import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import { Theme } from '@astryxdesign/core/theme'
import { livioTheme } from '../theme/livio'
import { KEY } from '../theme/script'

const ThemeContext = createContext({ theme: 'light', toggleTheme: () => {} })

const listeners = new Set()
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
const current = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light')
function toggleTheme() {
  const next = current() === 'dark' ? 'light' : 'dark'
  document.documentElement.classList.toggle('dark', next === 'dark')
  try { localStorage.setItem(KEY, next) } catch { /* kept until the page closes */ }
  listeners.forEach((fn) => fn())
}

export function ThemeProvider({ children }) {
  const theme = useSyncExternalStore(subscribe, current, () => 'light')
  const value = useMemo(() => ({ theme, toggleTheme }), [theme])
  return (
    <ThemeContext.Provider value={value}>
      <Theme theme={livioTheme} mode={theme}>{children}</Theme>
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
