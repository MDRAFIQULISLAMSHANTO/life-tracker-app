/**
 * The app's modules. One list drives the side menu, the phone tab bar, the
 * module switcher and "which module am I in", so they can never disagree.
 *
 * Icons are chosen in components/layout/moduleIcons.js to keep this file pure.
 */
export const MODULES = [
  {
    id: 'main',
    label: 'Main',
    title: 'Main dashboard',
    home: '/dashboard',
    groups: [
      { label: 'Today', items: [
        { icon: 'dashboard', label: 'Dashboard', path: '/dashboard' },
        { icon: 'tasks', label: 'Tasks', path: '/dashboard/tasks', tab: true },
        { icon: 'plan', label: 'Daily plan', path: '/dashboard/plan', tab: true, short: 'Plan' },
      ] },
      { label: 'Growth', items: [
        { icon: 'growth', label: 'Growth', path: '/dashboard/growth', tab: true },
        { icon: 'habits', label: 'Habits', path: '/dashboard/habits', tab: true },
        { icon: 'goals', label: 'Goals', path: '/dashboard/goals' },
      ] },
    ],
    extra: ['/dashboard/notifications', '/dashboard/trackers', '/dashboard/settings', '/dashboard/admin'],
  },
  {
    id: 'accounting',
    label: 'Accounting',
    title: 'Accounting dashboard',
    home: '/dashboard/money',
    groups: [
      { label: 'Accounting', items: [
        { icon: 'dashboard', label: 'Dashboard', path: '/dashboard/money' },
        { icon: 'ledger', label: 'Ledger', path: '/dashboard/ledger', tab: true },
        { icon: 'accounts', label: 'Accounts', path: '/dashboard/accounts', tab: true },
        { icon: 'loans', label: 'Loans', path: '/dashboard/loans', tab: true },
      ] },
      { label: 'Planning', items: [
        { icon: 'budget', label: 'Budget', path: '/dashboard/budget', tab: true },
        { icon: 'recurring', label: 'Recurring', path: '/dashboard/recurring' },
        { icon: 'forecast', label: 'Forecast', path: '/dashboard/forecast' },
        { icon: 'reports', label: 'Reports', path: '/dashboard/reports' },
      ] },
    ],
    extra: ['/dashboard/cards', '/dashboard/income', '/dashboard/expenses'],
  },
  {
    id: 'project',
    label: 'Projects',
    title: 'Project dashboard',
    home: '/dashboard/work',
    groups: [
      { label: 'Projects', items: [
        { icon: 'dashboard', label: 'Dashboard', path: '/dashboard/work' },
        { icon: 'tasks', label: 'All tasks', path: '/dashboard/all-work', tab: true, short: 'Tasks' },
        { icon: 'projects', label: 'Projects', path: '/dashboard/projects', tab: true },
        { icon: 'invoices', label: 'Invoices', path: '/dashboard/invoices', tab: true },
        { icon: 'clients', label: 'Clients', path: '/dashboard/clients' },
      ] },
    ],
    extra: [],
  },
]

const within = (pathname, path) => pathname === path || pathname.startsWith(`${path}/`)

export const moduleItems = (m) => m.groups.flatMap((g) => g.items)

/** The module a page belongs to. Anything unlisted belongs to Main. */
export function moduleFor(pathname = '') {
  return MODULES.slice(1).find((m) =>
    [...moduleItems(m).map((i) => i.path), ...m.extra].some((p) => within(pathname, p))
  ) || MODULES[0]
}

/** `/dashboard` prefixes every page, so it only matches itself. */
export const isActivePath = (pathname, path) => (path === '/dashboard' ? pathname === path : within(pathname, path))
