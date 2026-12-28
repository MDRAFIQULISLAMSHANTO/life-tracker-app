/**
 * Who may do what in a team project. Pure, and used by both the API and the
 * screens. Hiding a button is not security: every API route checks again, and
 * firestore.rules checks reads.
 */
export const AREAS = {
  project: 'Project details',
  client: 'Client details',
  phases: 'Phases',
  tasks: 'Tasks',
  files: 'Files and links',
  questions: 'Questions',
  invoices: 'Invoices and client payments',
  costs: 'Project costs',
  payouts: 'Payments to people',
  reports: 'Profit and reports',
  members: 'Members and access',
  history: 'History',
}
/** Nobody "owns" the project details or the member list, so these can't be limited to a person's own items. */
export const hasOwnScope = (area) => !['project', 'members'].includes(area)
export const ACTIONS = ['read', 'create', 'edit', 'delete']

/** 'rced' letters, then ':own' when only the person's own items count, '+approve' for sign-off. */
function access(spec) {
  const [letters, scope] = spec.replace('+approve', '').split(':')
  return {
    read: letters.includes('r'), create: letters.includes('c'), edit: letters.includes('e'), delete: letters.includes('d'),
    scope: scope === 'own' ? 'own' : 'all',
    ...(spec.includes('+approve') ? { approve: true } : {}),
  }
}
const set = (spec) => Object.fromEntries(Object.keys(AREAS).map((area) => [area, access(spec[area] || '')]))

export const ROLES = {
  owner: { label: 'Owner', hint: 'Full control. One per project.', perms: set(Object.fromEntries(Object.keys(AREAS).map((a) => [a, a === 'phases' ? 'rced+approve' : 'rced']))) },
  admin: { label: 'Admin', hint: 'Runs the project, people and money.', perms: set({ project: 'rced', client: 'rced', phases: 'rced+approve', tasks: 'rced', files: 'rced', questions: 'rced', invoices: 'rced', costs: 'rced', payouts: 'rced', reports: 'r', members: 'rced', history: 'r' }) },
  manager: { label: 'Manager', hint: 'Runs the work. Sees no client money.', perms: set({ project: 're', client: 'r', phases: 'rce', tasks: 'rced', files: 'rce', questions: 'rce', payouts: 'r:own', members: 'r', history: 'r' }) },
  developer: { label: 'Developer', hint: 'Does the work. Sees only their own pay.', perms: set({ project: 'r', phases: 'r', tasks: 'rc', files: 'rc', questions: 'rce', payouts: 'r:own', members: 'r', history: 'r:own' }) },
  viewer: { label: 'Viewer', hint: 'Can look, but not change anything.', perms: set({ project: 'r', phases: 'r', tasks: 'r', files: 'r', questions: 'r', members: 'r' }) },
  client: { label: 'Client', hint: 'Sees progress, files and their own invoices.', perms: set({ project: 'r', client: 'r:own', phases: 'r+approve', files: 'r', questions: 'rc', invoices: 'r:own' }) },
}
/** Ownership only moves through a transfer, so it can't be picked. */
export const ASSIGNABLE_ROLES = ['admin', 'manager', 'developer', 'viewer', 'client']

/**
 * Complete, boolean-only permissions. Anything missing or unknown is "no", and
 * so is "own only" where it means nothing: it must never quietly become "all".
 */
export function normalizePerms(raw) {
  return Object.fromEntries(Object.keys(AREAS).map((area) => {
    const whole = !hasOwnScope(area)
    const p = whole && raw?.[area]?.scope !== 'all' ? {} : raw?.[area] || {}
    return [area, {
      ...Object.fromEntries(ACTIONS.map((a) => [a, p[a] === true && (a === 'read' || p.read === true)])),
      scope: whole || p.scope === 'all' ? 'all' : 'own',
      ...(p.approve === true && area === 'phases' ? { approve: true } : {}),
    }]
  }))
}

export const rolePerms = (role) => normalizePerms(ROLES[role]?.perms)

export function can(member, area, action = 'read') {
  return member?.status === 'active' && member.perms?.[area]?.[action] === true
}

/** Nobody can hand out access they don't have themselves. Returns the first area that breaks this, or null. */
export function exceeds(actorPerms, wanted) {
  return Object.keys(AREAS).find((area) => {
    const a = actorPerms?.[area] || {}
    const w = wanted?.[area] || {}
    if ([...ACTIONS, 'approve'].some((x) => w[x] === true && a[x] !== true)) return true
    return w.read === true && w.scope === 'all' && a.scope !== 'all'
  }) || null
}

/** True when `other` (a member or an invite) has access the actor lacks, so the actor may not touch it. */
export function outranks({ actor, isSuper = false, other }) {
  if (isSuper || actor?.role === 'owner') return false
  return ['owner', 'admin'].includes(other.role) || !!exceeds(actor?.perms, normalizePerms(other.perms))
}

/**
 * May `actor` set `target` (null for an invite) to `role` with `perms`?
 * Returns an error message, or null when allowed. `isSuper` skips the actor checks.
 */
export function memberChangeError({ actor, isSuper = false, target = null, role, perms }) {
  if (!ASSIGNABLE_ROLES.includes(role)) return 'Choose a role.'
  if (target?.role === 'owner') return 'The owner’s access can’t be changed. Transfer the project instead.'
  if (isSuper) return null
  if (!can(actor, 'members', target ? 'edit' : 'create')) return 'You can’t manage people in this project.'
  if (target && target.uid === actor.uid) return 'You can’t change your own access.'
  if (actor.role === 'owner') return null
  if (role === 'admin' || target?.role === 'admin') return 'Only the owner can add or change an admin.'
  if (target && outranks({ actor, other: target })) return 'This person has more access than you, so you can’t change it.'
  const area = exceeds(actor.perms, perms)
  return area ? `You can’t give more access to ${AREAS[area]} than you have.` : null
}
