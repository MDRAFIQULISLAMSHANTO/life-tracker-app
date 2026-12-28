'use client'

import { Field, Select } from '../../components/ui'
import { ACTIONS, AREAS, ASSIGNABLE_ROLES, ROLES, hasOwnScope, rolePerms } from './permissions'

const WORDS = { read: 'View', create: 'Add', edit: 'Edit', delete: 'Delete' }

/** Pick a ready role, then change any box for this one person. */
export default function AccessFields({ role, perms, onChange, allowAdmin }) {
  const set = (area, key, on) => {
    const next = { ...perms[area], [key]: on }
    // Adding or editing something you can't see makes no sense.
    if (key === 'read' && !on) ACTIONS.forEach((a) => { next[a] = false })
    else if (ACTIONS.includes(key) && on) next.read = true
    onChange({ role, perms: { ...perms, [area]: next } })
  }
  return (
    <>
      <Field label="Role" htmlFor="ac-role" hint={ROLES[role].hint}>
        <Select id="ac-role" value={role} onChange={(e) => onChange({ role: e.target.value, perms: rolePerms(e.target.value) })}>
          {ASSIGNABLE_ROLES.filter((r) => r !== 'admin' || allowAdmin).map((r) => <option key={r} value={r}>{ROLES[r].label}</option>)}
        </Select>
      </Field>
      <details>
        <summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-bold" style={{ color: 'var(--accent)' }}>Change access for this person</summary>
        <div className="flex flex-col gap-2">
          {Object.entries(AREAS).map(([area, label]) => (
            <div key={area} role="group" aria-label={label} className="rounded-xl p-3" style={{ background: 'var(--input-bg)' }}>
              <p className="mb-1 text-sm font-bold" style={{ color: 'var(--text-1)' }}>{label}</p>
              <div className="flex flex-wrap gap-x-5">
                {ACTIONS.map((a) => <Check key={a} label={WORDS[a]} checked={perms[area][a]} onChange={(on) => set(area, a, on)} />)}
                {area === 'phases' && <Check label="Approve" checked={!!perms[area].approve} onChange={(on) => set(area, 'approve', on)} />}
                {perms[area].read && hasOwnScope(area) && <Check label="Only their own" checked={perms[area].scope === 'own'} onChange={(on) => set(area, 'scope', on ? 'own' : 'all')} />}
              </div>
            </div>
          ))}
        </div>
      </details>
    </>
  )
}

function Check({ label, checked, onChange }) {
  return (
    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-sm" style={{ color: 'var(--text-1)' }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5" style={{ accentColor: 'var(--accent)' }} /> {label}
    </label>
  )
}
