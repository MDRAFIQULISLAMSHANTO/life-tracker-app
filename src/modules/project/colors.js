/** One colour per project, the same everywhere. They follow the order the ids sort in, so a new project rarely moves the others. */
const COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6', '#06b6d4', '#ef4444', '#84cc16']
export const projectColors = (projects) => new Map([...projects].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '') || a.id.localeCompare(b.id)).map((p, i) => [p.id, COLORS[i % COLORS.length]]))
