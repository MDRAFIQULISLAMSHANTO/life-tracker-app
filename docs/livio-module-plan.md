# Changes agreed on 28 December 2026

These win over the plan below where they differ.

1. **App layout.** Main, Accounting and Projects each have a dashboard (`/dashboard`, `/dashboard/money`, `/dashboard/work`). `src/lib/modules.js` is the one list behind every menu. My Work goes inside the project dashboard.
2. **Own projects stay.** The existing private Projects, Clients and Invoices keep working. Team projects sit in the same Projects list with a "Team" badge, and their ids start with `tp_`. A "move to team project" button comes in Step 4.
3. **`task.projectId`** can point to a Growth goal or to a private work project. New links use `workProjectId`.
4. **Step 1 setup** has Basics and Team only. Client and payment type come with Module 3.
5. **Superusers** are records in `superusers/{uid}`, written only by the server. Not a sign-in claim, which keeps working for up to an hour after removal.
6. **No client name in the main project document.** Every member can read that document.
7. **History** is read one area at a time, so the rules can check each query.
8. **One `role` per member** (owner, admin, manager, developer, viewer, client). The level follows from it. Only the owner or a superuser can add or change an admin.
9. **Invoices are sent by the user**, by WhatsApp or email. Livio sends no invoice emails.

**Switch:** `NEXT_PUBLIC_TEAM_PROJECTS=1` turns team projects on. **Status:** Steps 0, 1 and 2 (tasks, level 1) are built. **Tasks** differ from the plan below in two ways: My Work asks each project separately, so it needs no collection group rule; and open tasks load 200 at a time. Lists sort by deadline, or by hand (one shared order, changed by people who manage tasks). The daily job tells the owner and admins about tasks that are 2 days late (`src/modules/alerts/lateTasks.js`). **Going live** needs the rules and the indexes published together: `npx firebase-tools@15 deploy --only firestore --project <id>`. **Trash:** a daily job (`vercel.json`, `src/app/api/cron/purge-trash`) erases projects trashed over 30 days ago. **Phone accounts** can add an email in Settings or on an invite, but no page offers phone login yet (`PhoneLogin.jsx` is unused). **Alerts:** the bell and `/dashboard/notifications` show what is due (worked out in `src/modules/alerts/dueItems.js`) and news from team projects. **Email** goes through Resend and stays off until `RESEND_API_KEY` and `EMAIL_FROM` are set in Vercel: invites, team project news, and a morning summary people turn on in Settings (`src/app/api/cron/daily-summary`). **Tests:** `npm test`, and `npm run test:team` (needs Java 21).

---

# Livio Projects: Module Plan

28 December 2026. Written after reading the `life-tracker-app` code (commit 64e4599). This one plan replaces the two older plans.

## The idea

A user creates a project, invites people by email, and everyone sees the same work and their own share of the money. Each payment ends up in each person's own Livio account.

## The modules

| Module | What is inside | Needs |
| :- | :- | :- |
| **1. People and access** | Superuser, admin, user, invites, access for each feature | Nothing |
| **2. Project** | Overview, **phases, tasks**, questions, files, time | 1 |
| **3. Clients and agreements** | Client details, one-time, phase-wise, recurring | 2 |
| **4. Money** | Invoices, client payments, costs, payments to people, Livio ledger | 3 |
| **5. Inbox and alerts** | Tasks, reviews, invites and payments that wait for me | 1, 2 |
| **6. Dashboard and reports** | Summary of all projects, people and money | 2, 4 |
| **7. History and trash** | Who changed what, and when. Restore deleted items | All use it |

**Tasks are not a separate module.** A task always lives inside a project. "My Work" only collects a person's tasks from all their projects on one page.

**Switch modules on or off.** Each project has switches for Questions, Files, Time and Money. A small project can use only Phases and Tasks. Turning a module off hides it. It never deletes data.

## Five rules for every module

1. **One truth.** Shared data lives in the project, never inside one person's private data.
2. **Private by default.** A new member sees only what you allow. Money is hidden until you open it.
3. **Nobody writes in another person's account.** You send money. The other person accepts it.
4. **Flexible, but with history.** Nearly everything can be changed. The old value is always kept.
5. **Sent money records are never edited.** A mistake is fixed with a new record that reverses the old one.

# Module 1. People and access

### Three user levels

- **Superuser:** you. Manages all users and their levels, and can open every project. Cannot see anyone's personal money, habits or notes.
- **Admin:** runs a project. Adds people, gives access, decides how each person is paid, and sends payments.
- **User:** does the work. Sees only what the admin allows, and only their own pay.

A user who creates a project becomes its main admin. The same person can be an admin in one project and a user in another. In the table below, "Owner" is the main admin. Manager, Developer, Viewer and Client are ready access sets for users.

**Invite by email.** You type an email and choose a role. If the person has no Livio account yet, the invite waits until they sign up with that email. You can cancel an invite, change a role or remove a member at any time.

**Ready roles.** Pick one, then change any box for that person.

| Feature | Owner | Admin | Manager | Developer | Viewer | Client |
| :- | :- | :- | :- | :- | :- | :- |
| Project details | All | R C E D | R E | R | R | R |
| Client details | All | R C E D | R | No | No | Own |
| Phases | All | R C E D | R C E | R | R | R, approve |
| Tasks | All | R C E D | R C E D | R C, edit own | R | No |
| Files and links | All | R C E D | R C E | R C | R | R |
| Questions | All | R C E D | R C E | R C E | R | R C |
| Invoices and client payments | All | R C E D | No | No | No | Own, read |
| Project costs | All | R C E D | No | No | No | No |
| Payments to people | All | R C E D | Own | Own | No | No |
| Profit and reports | All | R | No | No | No | No |
| Members and access | All | R C E D | R | R | R | No |
| History | All | R | R, no money | Own items | No | No |

R = read, C = create, E = edit, D = delete. **Own** = only items that belong to that person.

**Safety rules**

- Only the main admin or the superuser can delete the project, transfer it or change an admin.
- An admin cannot give access that they do not have, and cannot make anyone a superuser.
- A project always has exactly one main admin. Livio always has at least one superuser.
- A removed member loses access at once. Their name stays in the history.

# Module 2. Project

## 2.1 Setup and overview

A short form with 4 steps. Only the name is required. Everything else can be added later.

1. **Basics:** name, description, start date, status, currency
2. **Client:** choose or add one (Module 3)
3. **Payment type:** one-time, phase-wise or recurring (Module 3)
4. **Team:** emails, levels and how each person is paid (Modules 1 and 4)

Inside a project, everything is in tabs: **Overview, Phases, Tasks, Questions, Files, Time, Money, People, History**. A person sees only the tabs they have access to.

**Overview tab:** progress, next deadline, money summary (only with access), latest changes and open questions.

## 2.2 Phases

- **Status:** Planned, In progress, Sent to client, Changes asked, Approved, Cancelled
- **Two dates:** the first deadline and the current deadline. A change needs a short reason. This shows honestly how often dates move.
- **Alerts:** 7 days before, 1 day before, and when it is late
- **Progress:** from the tasks in that phase
- **Approval:** a client or an allowed member approves. Name and time are saved.
- **Flexible:** add, split, reorder or cancel a phase. If an invoice was already sent for it, Livio warns you first.
- **Check:** if phase amounts do not add up to the total price, Livio shows the difference.

## 2.3 Tasks

Livio should do what ClickUp does for a project team, but with fewer screens. The daily work must stay simple: **see my tasks, do them, update them, get them checked.**

ClickUp has hundreds of features. Building all of them at once would take very long and make Livio hard to use. So each feature has a level:

- **Level 1:** needed for daily work. Build first.
- **Level 2:** makes a team faster. Build after Level 1 is used every day.
- **Level 3:** for bigger teams. Build only when someone asks for it.
- **Skip:** another tool already does it well. Link to it.

### Structure

**Client > Project > Phase > Task > Subtask**

- A task belongs to one project. A phase is optional.
- Subtasks can go 2 levels deep. More than that is hard to read on a phone.
- A checklist is for tiny steps that need no person and no date.
- Personal tasks in Livio stay private. **My Work** shows personal and project tasks together, but does not copy them.

### What every task has

| Group | Fields | Level |
| :- | :- | :- |
| **Basics** | ID such as `RS-104`, title, description, status, priority, tags | 1 |
| **People** | Responsible person, other assignees, reviewer, followers, created by | 1 |
| **Dates** | Start, due date and time, first due date, finished on | 1 |
| **Size** | Time estimate | 1 |
| **Parts** | Subtasks, checklists | 1 |
| **Links** | Phase, files, Drive, Figma and test links | 1 |
| **Talk** | Comments, @mentions, replies | 1 |
| **Record** | Progress and full history | 1 |
| **Connections** | Waiting on, blocking, related tasks, linked question | 2 |
| **Repeat** | Daily, weekly, monthly or custom | 2 |
| **Extra** | Type, milestone, custom fields, tracked time | 2 |
| **Agile** | Sprint, points | 3 |

Only the **title** is required. A new task takes less than 5 seconds: type, press Enter.

### Assigning work

- **One responsible person, many helpers.** When everybody is responsible, nobody is. So each task has one main person.
- Only project members can be assigned. If you type a new email, Livio offers to invite that person.
- **Who can assign:** admins and managers assign anyone. A user can take an unassigned task or assign a task they created to themselves.
- **Reviewer:** the person who checks the work. It should not be the same person who did it. Livio warns, but allows it.
- **Followers** get updates without being responsible.
- **Ask for a new date:** a user cannot quietly move a deadline set by an admin. They tap "Ask for new date", give a reason, and the admin accepts or refuses.
- **Handover:** when a member leaves, Livio shows their open tasks and asks who takes them.
- **Assign many at once:** select tasks, then change person, status, date, priority, phase or tag.

### Status

| Status | Meaning | Who usually sets it |
| :- | :- | :- |
| **To do** | Not started | Anyone |
| **Doing** | Work has started | Responsible person |
| **In review** | Waiting for the reviewer | Responsible person |
| **Changes needed** | The reviewer wants a fix. A comment is required | Reviewer |
| **Blocked** | Cannot continue. A reason is required | Responsible person |
| **To confirm** | Old task. Is it finished or still needed? | Admin |
| **Done** | Finished and accepted | Reviewer or admin |
| **Cancelled** | No longer needed. A reason is required | Admin or manager |

- If a task has a reviewer, only the reviewer or an admin can set it to **Done**.
- If subtasks are open, Livio asks before setting **Done**.
- **Level 2:** each project can add its own statuses. Each one belongs to a group: Not started, Active, Review, Done or Cancelled. Reports use the group, so they always work.

### Progress

Progress is counted for you. Nobody needs to type a number each day.

| Item | How it is counted |
| :- | :- |
| **Simple task** | To do 0%, Doing 50%, In review 90%, Done 100% |
| **Task with parts** | Finished subtasks and checklist items, out of all of them. It stays at 95% until the task is Done |
| **Phase** | From its tasks. If every task has an estimate, bigger tasks count more. If not, all count the same |
| **Project** | From all tasks in the same way |

- Cancelled tasks do not count.
- A person can set progress by hand for one task. It is then marked "set by hand".
- **Progress is not the same as approval.** A phase can be 100% finished and still wait for the client.

**Example:** a phase has 3 tasks with estimates of 2, 3 and 5 hours. The first two are Done and the last is To do. Progress is (2 + 3) / 10 = **50%**, not 67%.

**Health of a project**

- **On track:** no late task, and work is keeping up with time
- **At risk:** something is blocked, or progress is more than 15 points behind the time used
- **Late:** a phase deadline has passed

### Views

| View | Good for | Level |
| :- | :- | :- |
| **My Work** | My tasks from every project: Today, Late, This week, Waiting for my review | 1 |
| **List** | All tasks, grouped by phase, status, person or date | 1 |
| **Board** | Drag cards between statuses | 1 |
| **Calendar** | Tasks by date | 2 |
| **Timeline (Gantt)** | Start and end dates, and which task waits for which | 2 |
| **Workload** | Hours per person per week. Shows who has too much | 2 |
| **Table** | Edit many tasks like a sheet | 3 |

- Every view has search, filter, sort and group.
- **Filters:** project, phase, status, person, reviewer, priority, date, tag, blocked, late, no date, no person
- **Saved views** (Level 2): keep a filter with a name, private or shared.
- On a phone, List and My Work come first. Board shows one status at a time, with a swipe.

### Comments and updates

- Comment on a task, reply, and mention a person with @. Mentions work only for people who can see the task.
- Edit your own comment. It then shows "edited", and history keeps the old text.
- **Assigned comment** (Level 2): a comment becomes a small to-do for one person, until they mark it solved.
- **Question from a comment:** one tap turns it into a project Question, so the answer is not lost.
- **Weekly update:** Livio prepares text from finished, late and blocked tasks. You edit it before you send it to the client.

### Ready automations

Simple switches in Level 2. A full rule builder comes in Level 3.

1. When a task goes to **In review**, make the reviewer the next person.
2. When all subtasks are Done, move the task to **In review**.
3. When the task you waited for is Done, tell the next person.
4. When all tasks in a phase are Done, tell the admin that the phase is ready for the client.
5. When a client approves a phase, prepare the invoice draft.
6. When a repeating task is Done, create the next one.
7. When a task is 2 days late, tell the admin.

An automation is shown in history as "Livio, rule: ..." so people know why something changed. One automation cannot start itself again.

## 2.4 Questions

- Fields: question, why it matters, who asked, who must answer, answer by, answer, answered on, linked task
- **Status:** Open, Answered, Closed
- The person who must answer sees it in their Inbox.
- A task can wait for a question. When the answer comes, the task owner gets an alert.
- Old answers can be searched, so nobody asks twice.

## 2.5 Files

- Links to Drive, Figma, GitHub and test sites. Files stay in Drive.
- Each link can belong to a project, a phase or a task.
- Send a file for review. The reviewer accepts it or asks for changes.
- Never save passwords here.

## 2.6 Time

This is where Livio can be better than ClickUp: time connects directly to payment.

1. A user starts a timer or enters time by hand.
2. Each week they send their time sheet.
3. The admin approves it, or sends it back with a comment.
4. If the person is paid by the hour, approved hours create a suggested payment.
5. The admin sends the payment. The user accepts it. It goes into both ledgers.

- One person can run only one timer. Livio asks about a timer that has run for more than 8 hours.
- Approved time is locked. A fix is a new entry.
- Each task shows estimate against real time.
- A user sees only their own hours. An admin sees everyone in the project.

# Module 3. Clients and agreements

## 3.1 Client

- Name, company, email, phone, address, country, currency, notes
- One client can have many projects. The client page shows all projects, total paid and total owed.
- A client has no login at first. You record their approval.

## 3.2 Payment types

| Type | What you enter | What Livio does |
| :- | :- | :- |
| **One-time** | Total price, deadline, optional advance | One invoice, or advance plus final |
| **Phase-wise** | How many phases. For each: name, work to deliver, start, deadline, amount or % | Prepares an invoice when the phase is approved |
| **Recurring** | Monthly target amount, invoice day, start month, optional end month | Prepares one invoice each month and shows target against received |

## 3.3 Changing the type later

A client can move from one-time to recurring at any time. Livio does not change the old agreement. It **closes it and starts a new one**, so old invoices and payments stay correct. One project can also run two together, for example a phase-wise build plus monthly support.

## 3.4 Changing the monthly target

You choose **from which month** the new amount starts. Past months keep the old amount. Example: 20,000 until March, 25,000 from April.

# Module 4. Money

## 4.1 How money moves

**Important:** Livio records money. It does not move real money. You still pay by bank, bKash or cash, then record it here.

### The full flow

1. **Invoice.** Created from a phase, a month or by hand. You check it and send it.
2. **Client pays.** You record amount, date and which of your Livio accounts received it. Part payments are fine.
3. **Your account.** The income appears in your Livio ledger, linked to the invoice.
4. **Split.** Livio suggests each person's share from the agreed rule. You can change any amount.
5. **Send.** Each person gets a request: "You were paid 20,000 for this project."
6. **The other user decides.**
   - **Accept:** they choose their own account. It becomes their income and your expense.
   - **Decline:** they write a reason, for example "not received yet". Nothing is added to any ledger.
7. **Track.** The project shows who was paid, when, for what, and who accepted.

### Status of a payment to a person

| Status | Meaning | In ledgers |
| :- | :- | :- |
| Pending | Sent, waiting for an answer | Nowhere. Shown as "waiting" |
| Accepted | The person confirmed it | Expense for sender, income for receiver |
| Declined | The person said no, with a reason | Nowhere |
| Cancelled | The sender took it back before an answer | Nowhere |
| Reversed | Fixed after acceptance. Both sides must agree | A new opposite entry on both sides |

## 4.2 How a person can be paid

Only an admin or the superuser decides this, for each person in each project.

- **Choices:** fixed amount for the project, fixed amount per phase, % of money received, monthly amount, hourly rate, or by hand
- **Change it any time:** the admin picks the start date of the new rule. Payments already sent do not change.
- **The user** can see their own pay rule, but cannot change it.
- **Admins** cannot set their own pay. The main admin or the superuser does it.
- **History** saves every change.

## 4.3 Example (made-up numbers)

| Step | You | Ahsan |
| :- | -: | -: |
| Client pays 50,000 | +50,000 | |
| You send a 40% share | waiting: 20,000 | request: 20,000 |
| Ahsan accepts | -20,000 | +20,000 |
| **Result** | **30,000** | **20,000** |

## 4.4 Numbers every project shows

- **Agreed:** total value of all agreements
- **Invoiced**, **Received**, and **Client owes** (invoiced minus received)
- **Late by age:** 0 to 30, 31 to 60, 61 to 90, and over 90 days
- **Paid to people**, **Waiting** and **Still owed**
- **Costs:** hosting, tools and others. Mark each cost "I pay" or "client pays". Only "I pay" lowers your profit.
- **Cash profit:** received, minus paid to people, minus your costs
- **Expected profit:** agreed, minus all agreed shares, minus expected costs

## 4.5 Invoices

- Number format such as `INV-2027-001`, with no gaps and no repeats
- Logo, your details, client details, items, discount, tax, total, due date, payment details
- **Status:** Draft, Sent, Part paid, Paid, Late, Cancelled
- A draft can be edited freely. A sent invoice is locked. To fix it, cancel it or create a credit note.
- Print or save as PDF. Share by link or email.
- Client details are copied into the invoice, so an old invoice never changes when the client moves.

# Module 5. Inbox and alerts

The Inbox shows only things that need an answer from me: invites, reviews, date requests, questions and payment requests. On a phone, each one takes 2 taps or fewer.

| What happened | Who hears about it |
| :- | :- |
| A task is assigned to you | You |
| You are mentioned | You |
| A task goes to review | Reviewer |
| Changes needed, or Done | Responsible person and followers |
| Due tomorrow, due today, late | Responsible person. After 2 late days, the admin too |
| Blocked | Admin, and the person who can solve it |
| The task you waited for is Done | Responsible person of the next task |

- Nobody gets an alert for their own action.
- Many changes in 5 minutes become one alert.
- Each person can turn alert types off and set quiet hours. Payment requests always stay in the Inbox.
- **Level 1** shows alerts inside the Livio Inbox. **Level 2** adds phone push and email.

# Module 6. Dashboard and reports

**Work card on the Livio dashboard:** active projects, my tasks, late items, money to receive, payments waiting for my answer.

**Projects page:** cards or list. Filter by status, client, type, person or late.

- **Project:** done, open, late, blocked, progress against time, next deadline
- **Money:** agreed, invoiced, received, owed, paid to people and profit, for each project and for all projects
- **Person:** open tasks, finished this week, late, waiting for review, hours
- **Review speed:** how long tasks wait for a reviewer
- **Deadlines:** how many times dates moved, and why
- **Estimate against real time:** helps you give better prices next time
- **Level 3:** sprint chart and dashboards you build yourself

Use reports to find problems, not to rank people. A count of finished tasks does not show how hard the work was.

# Module 7. History and trash

Each page has a **History** button.

> **Rishanto** changed **Deadline** of **Phase 2** from **10 Jan** to **20 Jan**. Reason: client changed the design. 28 Dec 2026, 11:50 AM

- It saves who, what, old value, new value and time
- Filter by person, feature and date
- Nobody can edit or delete it, not even the owner
- Money entries are hidden from people without money access
- Deleted items go to Trash for 30 days and can be restored. Sent invoices and accepted payments cannot be deleted.

# ClickUp feature map

| ClickUp area | In Livio | Level |
| :- | :- | :- |
| Tasks, subtasks, checklists | Yes | 1 |
| Several assignees, followers, priority, dates, tags | Yes, with one responsible person | 1 |
| Comments and mentions | Yes | 1 |
| List and Board views, search, filters | Yes | 1 |
| Inbox, My Work | Yes | 1 |
| Access and roles | Yes, in Module 1 | 1 |
| Activity log | Yes, with old and new values | 1 |
| Custom statuses and task types | Yes | 2 |
| Custom fields | Text, number, date, list, tick box, person, link, money | 2 |
| Dependencies and relationships | Yes | 2 |
| Milestones | Yes. Phases do most of this already | 2 |
| Repeating tasks and templates | Task and project templates | 2 |
| Time estimates | Yes | 1 |
| Time tracking and time sheets | Yes, connected to pay | 2 |
| Calendar, Gantt, Workload | Yes | 2 |
| Automations | 7 ready switches first, builder later | 2, then 3 |
| Reminders | Use the reminders Livio already has | 2 |
| Dashboards | Ready project dashboard first, your own later | 2, then 3 |
| Import and export | Google tracker import, CSV export | 2 |
| Goals | Link to Livio Growth goals | 3 |
| Sprints and points | Yes | 3 |
| Forms | A client request form that creates a task | 3 |
| AI | Weekly summary, tasks from a note or voice. You check first | 3 |
| Connections | GitHub, Google Calendar and Drive | 3 |
| Docs and whiteboards | Link to Google Docs and Figma | Skip |
| Chat, meetings, video clips | Link to Google Chat and Meet | Skip |
| Desktop app | Livio already works as an installed web app | Skip |

# Technical plan

## What the code does today

| Today | Effect on this feature |
| :- | :- |
| All finance data is one private document: `users/{uid}/liver/finance` | It cannot be shared. Project data needs its own collections |
| `FinanceContext` rewrites that whole document 450 ms after each change | **The server must never write into it.** The user's browser could overwrite the change and lose money records |
| Rules let a user read and write only `users/{uid}/**` | Shared access needs new rules |
| A "project" already exists. It is a top-level goal in Growth, and `task.projectId` points to it | Use new names: collection `projects`, field `workProjectId`, menu group **Work**. Do not touch Growth projects |
| Each user has one currency | A payment stores its own currency, and the received amount in the user's currency |
| Phone sign-in exists | A phone-only user has no email. They must add and verify an email before accepting an invite |
| No email verification was found in the code | Required for invites. Without it, someone could sign up with another person's email |
| Account deletion removes `users/{uid}` | It must first stop if the user owns shared projects |
| Firestore limits one document to 1 MiB | The finance document will fill up after some thousands of entries. Plan a later move to one document per transaction |

## Main decisions

1. **Reads:** the browser reads with live listeners, protected by Firestore rules.
2. **Writes:** every project write goes through a Next.js API route with the Admin SDK. The route checks access, then saves the change and its history entry in **one transaction**. No history, no change.
3. **Money in ledgers:** the server puts an event in `users/{uid}/moneyInbox/{eventId}`. The user's own app adds it to the ledger with a fixed ID. The same event can never be added twice.
4. **Hidden fields:** Firestore rules cannot hide one field in a document. So prices live in separate documents, not in the main project document.
5. **Amounts:** whole numbers in the smallest unit (poisha or cents). Convert only when writing to the old ledger.
6. **Superuser:** a Firebase custom claim, set only by the server through `/api/admin/users`. Do not use the email list in `owner.js` as security. The project API and rules allow a superuser in every project, but `users/{uid}` stays closed to them. Every superuser action is saved in History.

## Data model

```
projects/{projectId}
  name, description, status, currency, startDate, ownerId,
  memberIds[], clientName, progress, nextDeadline, version,
  createdAt, updatedAt, deletedAt

  members/{uid}        email, name, role, level: admin | user, perms{area:{read,create,edit,delete,scope}}, status
  private/commercial   agreedTotal, taxId, notes            (needs invoices.read)
  phases/{id}          order, name, deliverables[], startDate, firstDeadline, deadline,
                       status, approvedBy, approvedAt, deletedAt
  phaseMoney/{phaseId} amount, invoiceId                    (needs invoices.read)
  questions/{id}       text, askedBy, answerFrom, status, answer, answeredAt, taskIds[], dueDate
  files/{id}           title, url, kind, status, addedBy
  agreements/{id}      type: one_time | phase | recurring, total, currency, startDate, endDate,
                       status: active | closed, replacedBy,
                       monthlyTargets[{fromMonth, amount}], invoiceDay, autoDraft
  payRules/{id}        memberId, kind: fixed | per_phase | percent_received | monthly | hourly | manual,
                       value, phaseId, fromDate, toDate, setBy
  receipts/{id}        invoiceId, amount, currency, receivedOn, recordedBy, reversedBy
  costs/{id}           title, amount, date, paidBy: me | client, recurring
  payouts/{id}         fromUid, toUid, amount, currency, paidOn, phaseId, receiptId, status,
                       note, declineReason, acceptedAmount, acceptedCurrency, rate, reversalOf
  activity/{id}        area, itemType, itemId, itemName, action,
                       changes[{field, before, after}], reason, actorId, actorName, at

clients/{clientId}     ownerId, name, company, email, phone, address, country, currency
invoices/{invoiceId}   ownerId, projectId, clientId, agreementId, phaseId, month, number,
                       clientSnapshot, sellerSnapshot, lines[], discount, tax, total,
                       paidTotal, currency, issueDate, dueDate, status
invoiceCounters/{ownerId_year}   next
invites/{inviteId}     projectId, emailLower, level, role, perms, tokenHash, status, expiresAt, invitedBy
users/{uid}/moneyInbox/{eventId} kind: receipt | payout_out | payout_in | reversal | cost,
                       amount, currency, date, projectId, projectName, sourceId, status

TASKS AND TIME (inside each project)
projects/{pid}
  taskCounter, taskPrefix, taskStats{open, done, late, blocked}

  tasks/{taskId}
    projectId, visibleTo[]
    number, title, description, phaseId, parentTaskId, depth, order
    statusId, statusGroup: not_started | active | review | done | cancelled
    priority: urgent | high | normal | low
    leadId, assigneeIds[], reviewerId, followerIds[], createdBy
    startDate, dueDate, dueTime, firstDueDate, completedAt
    estimateMin, trackedMin, progress, progressMode: auto | manual
    checklist[{id, text, done, doneBy}]        max 50 items
    tags[], links[{title, url}], typeId, fields{fieldId: value}
    waitingOnIds[], blockingIds[], relatedIds[], questionIds[]
    subtaskCount, subtaskDone, commentCount
    repeat{rule, every, until, mode}, repeatSourceId, repeatKey
    blockedReason, version, createdAt, updatedAt, deletedAt

  tasks/{taskId}/comments/{id}
    text, authorId, mentionIds[], parentId, assignedTo, solvedAt, editedAt, deletedAt

  timeEntries/{id}
    taskId, userId, startedAt, minutes, note, source: timer | manual,
    status: draft | sent | approved | returned, approvedBy, payoutId

  dateRequests/{id}   taskId, askedBy, from, to, reason, status, answeredBy
  statuses/{id}       name, color, group, order
  fieldDefs/{id}      name, kind, options[], required
  automations/{id}    key, on, settings
  templates/{id}      name, tasks[]

users/{uid}/projectInbox/{id}   kind, projectId, itemId, text, readAt, createdAt
users/{uid}/runningTimer/current   projectId, taskId, startedAt

projects/{projectId}.modules   {questions, files, time, money}: true | false
```

`memberIds` exists only so the app can list "my projects". Access is always decided by the member document.

Keep the old personal task data as it is. Its `projectId` points to a Growth goal. Never mix the two.

## Access rules (shape, not final code)

```
function member(pid) {
  return get(/databases/$(database)/documents/projects/$(pid)/members/$(request.auth.uid)).data;
}
function isSuper() {
  return request.auth != null && request.auth.token.superuser == true;
}
function can(pid, area) {
  return isSuper() || request.auth != null && member(pid).status == 'active'
         && member(pid).perms[area].read == true;
}

match /projects/{pid} {
  allow read: if isSuper() || request.auth != null && request.auth.uid in resource.data.memberIds;
  allow write: if false;

  match /tasks/{id} {
    allow read: if can(pid, 'tasks')
                && (isSuper() || member(pid).perms.tasks.scope == 'all'
                    || request.auth.uid in resource.data.visibleTo);
    allow write: if false;
  }
  match /payouts/{id}  {
    allow read: if isSuper() || request.auth != null
                && (can(pid, 'payouts') && member(pid).perms.payouts.scope == 'all'
                    || resource.data.toUid == request.auth.uid);
    allow write: if false;
  }
  match /activity/{id} {
    allow read: if can(pid, 'history') && can(pid, resource.data.area);
    allow write: if false;
  }
}
```

- When a person has scope "own", the app query must include that limit, or Firestore refuses the whole list.
- Missing access means **no**.
- A user may read only their own pay rule. An admin may read all pay rules in the project.
- Use one shared file, `src/modules/people/permissions.js`, for roles and checks in both API and screens. Hiding a button is not security. The API must check again.

### Access to tasks

| Action | Who |
| :- | :- |
| See tasks | Members with task read. With "own", only tasks where they are lead, assignee, reviewer or creator |
| Create | Members with task create |
| Change title, description, checklist, links | Lead, assignees, creator, or task edit |
| Change person, reviewer, priority, phase, deadline | Task edit with scope "all" |
| Change status | Lead and assignees. Done follows the reviewer rule |
| Delete | Task delete. Goes to Trash for 30 days |
| Approve time | Admin |

- For scope "own", store one combined list `visibleTo[]` on the task. The app query uses `array-contains`, and the rule checks the same list.
- Comments and time entries follow the access of their task.
- Task text must never contain prices. Money stays in the money documents.

## API routes

| Route | Work |
| :- | :- |
| `POST /api/projects` | Create project, owner member and first agreement |
| `PATCH, DELETE /api/projects/[id]` | Edit, archive, move to Trash |
| `POST /api/projects/[id]/invites`, `POST /api/invites/accept` | Invite, accept, decline, cancel |
| `PATCH, DELETE /api/projects/[id]/members/[uid]` | Level, role, access, remove |
| `POST /api/projects/[id]/transfer-ownership` | Change owner |
| `/api/projects/[id]/[phases, questions, files, costs, pay-rules]` | Create, edit, delete, restore |
| `POST /api/projects/[id]/agreements/convert` | Close the old agreement, start the new one |
| `POST /api/projects/[id]/agreements/[aid]/target` | New monthly target from a chosen month |
| `POST /api/invoices`, `/send`, `/cancel`, `/credit-note` | Invoice actions |
| `POST /api/projects/[id]/receipts` | Record a client payment |
| `POST /api/projects/[id]/payouts`, `/accept`, `/decline`, `/cancel`, `/reverse` | Payments to people |
| `/api/projects/[id]/tasks/...` | Tasks, comments, checklist, date requests, time |
| `PATCH /api/projects/[id]/modules` | Turn a module on or off |

**Every write route does this:**

1. Check the sign-in with `verifyBearer`.
2. Check the input. Refuse unknown fields.
3. Start a transaction. Read the member document **inside** it.
4. Check access.
5. Compare `version`. If it changed, return 409 and show both values.
6. Save the change and the `activity` entry together.
7. Accept an `Idempotency-Key`, so a double tap never creates two payments.

## Connecting to the Livio ledger

1. A payout is accepted. In one transaction the server sets it to `accepted` and creates two events: `payout_out` for the sender and `payout_in` for the receiver.
2. A new `ProjectMoneyBridge` component listens to `moneyInbox` after the finance data has loaded from the cloud.
3. It adds a ledger entry through a new `addProjectTransaction` function:
   - ID: `prj_{eventId}`
   - `sourceProjectId`, `sourceEventId`
   - category **Project income**, **Project payout** or **Project cost**
4. If that `sourceEventId` is already in the ledger, it skips it. Use the same idea as `dedupeRecurringTx`.
5. After the finance document is saved, mark the event `posted`. If this step fails, the next load tries again safely.
6. In `updateTransaction` and `deleteTransaction`, refuse entries with `sourceEventId`, and show a link to the project. Loan entries already work in a similar way.
7. The sender chooses the account when sending. The receiver chooses it when accepting. If the account was deleted, ask again.

Project income and payouts are real income and real expense. They must count in totals. Do not mark them as `Transfer`.

## Technical rules for tasks

1. All task writes go through `/api/projects/[id]/tasks/...` and follow the same 7 steps as every other write.
2. The board must feel instant. Show the change at once, then undo it with a message if the server refuses.
3. **Order:** use a text rank between two neighbours. Do not renumber the whole column.
4. **Dependencies:** refuse a circle, such as A waits for B and B waits for A. Check up to 200 linked tasks.
5. **Repeating tasks:** `repeatKey` = source task + date. This stops two copies of the same day. Use `clampDayToMonth` for short months.
6. **Counters** (`taskStats`, `subtaskDone`, `commentCount`) change in the same transaction. A daily job checks and repairs them.
7. **Long lists:** load 50 at a time. Do not load Done tasks until asked.
8. **My Work:** use a collection group query on `tasks` with `visibleTo`, `statusGroup` and `dueDate`. It needs its own rule and index. Keep `projectId` on each task, so the rule can also check that the person is still an active member. A removed member must lose access at once.
9. **Drag to Done** follows the same rules as the button.
10. **History size:** save changed fields only. For a description, save old and new text up to 2,000 characters each.
11. **Reminders:** `reminderScheduler.js` runs in the browser, so it cannot reach a closed app reliably. Level 2 push needs a server job and web push.
12. Reuse `Card`, `Sheet`, `Badge`, `ProgressBar` and `SegmentedControl` from `src/components/ui`.

## Screens

| Module | Address |
| :- | :- |
| My Work | `/dashboard/work` |
| Projects | `/dashboard/projects` |
| Project tabs | `/dashboard/projects/[id]/overview`, `/phases`, `/tasks`, `/questions`, `/files`, `/time`, `/money`, `/people`, `/history` |
| One task | `/dashboard/projects/[id]/tasks/[taskId]` |
| Clients | `/dashboard/clients` and `/dashboard/clients/[id]` |
| Inbox | `/dashboard/inbox` |
| Users (superuser) | `/dashboard/admin/users` |

Each screen needs an empty state, a loading state, an error state and a "no access" state.

## Hard cases

- Two people edit the same task: the second person sees a message, not a silent overwrite
- The receiver is removed while a payment is waiting: they can still answer it from the Inbox
- A phase is deleted after its invoice was sent: not allowed. Cancel the phase instead
- The client pays too much: keep it as client credit
- Payouts are higher than money received: allowed with a warning
- A share does not divide evenly: the last person gets the remaining smallest unit
- Invoice day is 31 in a short month: use the last day. `clampDayToMonth` already does this
- Dates: use the user's local date, as `todayISODate` does now
- Different currencies: store the real received amount and the rate. Never recalculate old payments
- The app is offline: project pages can be read, but money actions are turned off

# Build order

Finish and test each step before the next one.

| Step | Modules | It is ready when |
| :- | :- | :- |
| **0. Safety** | Email verification, private repository, Firestore emulator tests, feature flag `projects` | Tests run. Nothing changes for current users |
| **1. Base** | Module 1, Module 2.1 (setup), Module 7 (history) | Two accounts see one project. A user without access cannot read it, even directly from the database |
| **2. Tasks** | Module 2.3 Level 1, Module 5 inside the app | You and Ahsan use only Livio for one project for one week |
| **3. Client work** | Module 3, Module 2.2, 2.4, 2.5, Tasks Level 2 except time | A one-time project becomes recurring and all old records stay the same |
| **4. Client money** | Module 4: invoices, client payments, costs | Two invoices created at the same moment get different numbers |
| **5. Team money** | Module 4: pay people, Livio ledger. Module 2.6 Time | One accepted payment appears once in each ledger, even after a refresh, two devices or a double tap |
| **6. Overview** | Module 6, phone push, import from the Google tracker | 182 tasks and 9 questions are in Livio with the same status |
| **7. Later** | Tasks Level 3, client login, email, Odoo export | Someone needs it |

# Tests that must pass

**Module 1**

1. A person outside the project cannot read any of its documents.
2. A removed member loses access without signing out.
3. An admin cannot raise their own access or set their own pay. A user cannot change any pay rule. A superuser cannot read another user's personal finance.
4. An invite works only for the same verified email, once, before it expires.

**Module 2**

1. A user with scope "own" cannot read another person's task, comment or time.
2. A developer cannot set a task to Done when it has another reviewer. Not by button, drag or direct API call.
3. Two people drag the same card at the same time: one wins, the other sees a message.
4. A circle of dependencies is refused.
5. A repeating task closed on two devices creates only one next task.
6. The phase example in section 2.3 gives exactly 50%.
7. A cancelled task changes no progress number.
8. A removed member disappears from the assign list, and their history stays.
9. One person cannot run two timers.
10. The current personal Tasks page works exactly as before.

**Modules 3 and 4**

1. A developer cannot read agreements, invoices, costs or another person's payouts.
2. For each accepted payout: sender expense = receiver income, when the currency is the same.
3. Paid + waiting + still owed = total agreed share.
4. A changed monthly target never changes a past month.
5. The same approved hours can never be paid twice.
6. All current finance screens show the same totals as before for a user with no projects.

**Module 7**

1. Every successful write has exactly one history entry. A failed write has none.

# Choices already made (change them if you want)

1. Money is added to both ledgers only **after the other person accepts**.
2. A % share is counted from **money received**, not from the invoice amount.
3. Invites start with a **link you copy**. Automatic email comes later.
4. A client has **no login** at first. You record their approval.
5. Livio **records** payments. It does not move real money.

# Prompts for Claude Code

**First prompt: Steps 0 and 1**

```
Read docs/livio-module-plan.md fully, then read firestore.rules,
src/context/FinanceContext.jsx, src/lib/firestoreUserSync.js,
src/lib/firebaseAdmin.js and src/app/api/account/route.js.

Build only Step 0 and Step 1. Do not start tasks, invoices or payments.

Rules:
- Work on a new branch. Keep everything behind the flag "projects".
- Keep each module in its own folder: src/modules/people, project, clients,
  money, inbox, reports, history. A module uses another module only through
  its public functions.
- Do not change how current finance, growth or task data is stored.
- The server must never write to users/{uid}/liver/*.
- All writes go through API routes: access check, version check and history
  entry in one transaction.
- Use one shared permission file for screens and API.
- Phone layout first. Reuse src/components/ui and follow docs/brand.md.
- Write emulator tests for the rules before the screens.

First show me: the files you will add or change, the final permission
structure, and any part of the plan you think is wrong. Wait for my OK.
Then build in small commits. At the end, run the tests and tell me
what passed, what failed and what you did not test.
```

**Every next step**

```
Read docs/livio-module-plan.md. Check that the step before is finished and
its tests pass. If not, stop and tell me.
Build only Step [number]. Follow the same rules as Step 1.
First show me the files, rules and indexes you will change. Wait for my OK.
At the end, run the tests of these modules and tell me what passed,
what failed and what you did not test.
```
