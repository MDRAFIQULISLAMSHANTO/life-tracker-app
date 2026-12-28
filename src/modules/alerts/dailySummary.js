import { dateIn, dueItems } from './dueItems.js'

const MAX_ITEMS = 20

/** Open tasks this person has to do in team projects they can still open. */
async function readTeamTasks(db, uid) {
  const projects = (await db.collection('projects').where('memberIds', 'array-contains', uid).limit(50).get()).docs.filter((d) => !d.data().trashed)
  const lists = await Promise.all(projects.map(async (p) => {
    const me = (await p.ref.collection('members').doc(uid).get()).data()
    if (me?.status !== 'active' || !me.perms?.tasks?.read) return []
    const mine = await p.ref.collection('tasks').where('visibleTo', 'array-contains', uid).get()
    return mine.docs.map((d) => ({ id: d.id, ...d.data(), projectId: p.id, projectName: p.data().name }))
  }))
  return lists.flat().filter((t) => t.open && !t.trashed && (t.leadId === uid || t.assigneeIds.includes(uid)))
}

/**
 * Emails everyone who asked for it what is due today or late. Only reads the
 * person's records. Nothing due means no email, and one email a day at most.
 * `verifiedEmail` and `sendEmail` are passed in, so tests can watch them.
 */
export async function sendDailySummaries(db, { verifiedEmail, sendEmail, team = false, now = new Date() }) {
  const result = { sent: 0, nothingDue: 0, noEmail: 0, failed: 0 }
  const people = await db.collection('emailPrefs').where('daily', '==', true).get()
  for (const { ref, id: uid, data } of people.docs.map((d) => ({ ref: d.ref, id: d.id, data: d.data() }))) {
    try {
      const today = dateIn(data.timeZone, now)
      if (data.lastDaily === today) continue
      const [tasks, work, finance] = (await db.getAll(...['dashboardToday', 'work', 'finance'].map((n) => db.doc(`users/${uid}/liver/${n}`)))).map((s) => s.data()?.payload)
      const items = dueItems({ tasks: tasks?.tasks || tasks?.reminders, teamTasks: team ? await readTeamTasks(db, uid) : [], work, finance }, today)
      if (!items.length) { result.nothingDue += 1; continue }
      const to = await verifiedEmail(uid)
      if (!to) { result.noEmail += 1; continue }
      // Claimed first, so two runs at once can't both send.
      const mine = await db.runTransaction(async (tx) => {
        const p = (await tx.get(ref)).data()
        if (!p?.daily || p.lastDaily === today) return false
        tx.update(ref, { lastDaily: today })
        return true
      })
      if (!mine) continue
      const late = items.filter((i) => i.late).length
      const subject = [late && `${late} late`, items.length - late && `${items.length - late} coming up`].filter(Boolean).join(', ')
      const more = items.length - MAX_ITEMS
      const ok = await sendEmail({
        to, subject: `Livio today: ${subject}`, intro: 'Here is what needs you today.', key: `daily-${uid}-${today}`,
        items: [...items.slice(0, MAX_ITEMS), ...(more > 0 ? [{ text: `and ${more} more`, href: '/dashboard/notifications' }] : [])],
        action: { label: 'Open Livio', path: '/dashboard/notifications' },
      })
      if (ok) result.sent += 1
      else { result.failed += 1; await ref.update({ lastDaily: data.lastDaily || '' }) }
      // The mail service accepts only a few requests a second.
      await new Promise((r) => setTimeout(r, 600))
    } catch (e) {
      result.failed += 1
      console.error('[daily] failed for', uid, e?.message || e)
    }
  }
  return result
}
