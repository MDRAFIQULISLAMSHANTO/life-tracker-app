'use client'

import { useId } from 'react'
import { Field, Select } from '../../components/ui'
import { useAllProjects } from './useMoneyProjects'

/** Optional: ties an income or expense to a project. Not shown to someone without projects. */
export default function ProjectSelect({ value, onChange }) {
  const id = useId()
  const projects = useAllProjects()
  const known = projects.some((p) => p.id === value)
  if (!projects.length && !value) return null
  return (
    <Field label="Project (optional)" htmlFor={id}>
      <Select id={id} value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">No project</option>
        {value && !known && <option value={value}>A project you can’t open any more</option>}
        {projects.filter((p) => !p.done || p.id === value).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </Select>
    </Field>
  )
}
