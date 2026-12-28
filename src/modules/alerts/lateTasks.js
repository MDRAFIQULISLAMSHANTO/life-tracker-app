import { notifyGrouped } from './notifyGrouped.js'
import { memberSees } from '../tasks/model.js'

const DAYS = 2

/**
 * Tells the owner and the admins about tasks that are two or more days late,
 * once for each deadline. People who do the task already see it in their own
 * due list. `lateTold` remembers the deadline, so a second run says nothing.
 * Only simple filters, so this needs no custom index.
 */
export async function tellLateTasks(db, now = new Date()) {
  const result = { told: 0, failed: 0 }
  const today = now.toISOString().slice(0, 10)
  const limit = new Date(Date.parse(today) - DAYS * 86400000).toISOString().slice(0, 10)
  const late = (t) => t?.open && !t.trashed && !t.purging && !!t.dueDate && t.dueDate <= limit && t.lateTold !== t.dueDate
  const projects = await db.collection('projects').where('trashed', '==', false).get()
  for (const { id, ref } of projects.docs) {
    try {
      const open = await ref.collection('tasks').where('open', '==', true).get()
      for (const { ref: taskRef } of open.docs.filter((d) => late(d.data()))) {
        // Everything is read again here, because it may have changed since the list was made.
        const told = await db.runTransaction(async (tx) => {
          const [project, task] = (await tx.getAll(ref, taskRef)).map((s) => s.data())
          if (!project || project.trashed || project.purging || project.status === 'done' || !late(task)) return false
          const heads = await tx.get(ref.collection('members').where('role', 'in', ['owner', 'admin']))
          const uids = heads.docs.filter((d) => memberSees(d.data(), d.id, task) && task.leadId !== d.id && !task.assigneeIds.includes(d.id)).map((d) => d.id)
          const days = Math.round((Date.parse(today) - Date.parse(task.dueDate)) / 86400000)
          // The version stays: nobody's edit has been overtaken.
          tx.update(taskRef, { lateTold: task.dueDate })
          notifyGrouped(tx, db, uids, { group: `late:${id}`, actorId: 'livio', title: `“${task.title}” is ${days} days late`, many: `Tasks are late in ${project.name}`, url: `/dashboard/projects/${id}/tasks/${taskRef.id}`, manyUrl: `/dashboard/projects/${id}?tab=tasks` })
          return true
        })
        if (told) result.told += 1
      }
    } catch (e) {
      result.failed += 1
      console.error('[daily] late tasks of', id, e?.message || e)
    }
  }
  return result
}
