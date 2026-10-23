/**
 * Progress across the whole app — growth projects, habits, tasks — computed
 * from existing data. A "project" is a top-level goal: its sub-goals,
 * milestones, linked habits and tasks are what it's made of.
 */
import { dayCompletion, goalProgress, isHabitDone, isHabitDue, todayKey } from './growthMath'

/** Every goal below `rootId`, at any depth. */
export function descendants(goals, rootId) {
  const out = []
  const walk = (id) => goals.filter((g) => g.parentGoalId === id).forEach((g) => { out.push(g); walk(g.id) })
  walk(rootId)
  return out
}

/**
 * One number for a project, blending what it's made of so adding tasks or
 * sub-goals never makes a project look "done" when it isn't:
 * its own progress (milestones or numeric target), each sub-goal's progress,
 * and the share of its tasks completed — weighted by how many there are.
 */
export function projectStats(project, { goals = [], tasks = [], financeValue } = {}) {
  const own = goalProgress(project, { financeValue: project.financeLink ? financeValue?.(project.financeLink) : undefined })
  const subs = descendants(goals, project.id)
  const subIds = new Set([project.id, ...subs.map((g) => g.id)])
  const projectTasks = tasks.filter((t) => t.projectId && subIds.has(t.projectId))
  const doneTasks = projectTasks.filter((t) => t.completed).length

  const parts = []
  const hasOwn = project.kind === 'milestone' ? (project.milestones || []).length > 0 : Number(project.target) > 0
  if (hasOwn) parts.push({ pct: own.pct, weight: project.kind === 'milestone' ? (project.milestones || []).length : 3 })
  subs.forEach((g) => {
    const p = goalProgress(g, { financeValue: g.financeLink ? financeValue?.(g.financeLink) : undefined })
    parts.push({ pct: g.status === 'done' ? 100 : p.pct, weight: 2 })
  })
  if (projectTasks.length) parts.push({ pct: (doneTasks / projectTasks.length) * 100, weight: projectTasks.length })

  const totalW = parts.reduce((s, p) => s + p.weight, 0)
  let pct = totalW ? Math.round(parts.reduce((s, p) => s + p.pct * p.weight, 0) / totalW) : 0
  if (project.status === 'done') pct = 100

  const today = todayKey()
  const overdueTasks = projectTasks.filter((t) => !t.completed && t.dueDate && t.dueDate < today).length
  return {
    pct,
    own,
    subs,
    tasks: projectTasks,
    openTasks: projectTasks.length - doneTasks,
    doneTasks,
    overdueTasks,
    milestonesDone: (project.milestones || []).filter((m) => m.done).length,
    milestonesTotal: (project.milestones || []).length,
  }
}

/** The dashboard's whole-life snapshot. */
export function lifeSnapshot({ goals = [], tasks = [], habits = [], habitLog = {}, financeValue }) {
  const today = todayKey()
  const day = dayCompletion(habits, habitLog, today)
  const open = tasks.filter((t) => !t.completed)
  const dueToday = open.filter((t) => t.dueDate === today)
  const overdue = open.filter((t) => t.dueDate && t.dueDate < today)
  const weekAgo = new Date(Date.now() - 6 * 86400000)
  const weekKey = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(2, '0')}-${String(weekAgo.getDate()).padStart(2, '0')}`
  const projects = goals
    .filter((g) => !g.parentGoalId && g.status !== 'done' && g.status !== 'archived')
    .map((g) => ({ goal: g, ...projectStats(g, { goals, tasks, financeValue }) }))
    .sort((a, b) => b.pct - a.pct)
  const avgProject = projects.length ? Math.round(projects.reduce((s, p) => s + p.pct, 0) / projects.length) : 0
  // Habit consistency over the last 7 days (each day's completion share).
  let week = 0
  for (let i = 0; i < 7; i++) {
    const d = new Date(Date.now() - i * 86400000)
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    week += dayCompletion(habits, habitLog, k).pct
  }
  return {
    habitsToday: day,
    habitsWeekPct: Math.round(week / 7),
    habitsLeft: habits.filter((h) => !h.archived && isHabitDue(h, today) && !isHabitDone(h, habitLog, today)).length,
    tasksDueToday: dueToday,
    tasksOverdue: overdue,
    tasksDoneThisWeek: tasks.filter((t) => t.completed && (t.completedAt || t.dueDate || '') >= weekKey).length,
    projects,
    avgProject,
  }
}
