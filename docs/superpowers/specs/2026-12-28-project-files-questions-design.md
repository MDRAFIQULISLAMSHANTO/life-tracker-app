# Files and Questions in team projects

Status: built. The owner handed over all decisions on 28 December 2026.

## Why

Project files are in Google Drive, and questions are in the tracker sheet. Each
project in Livio should show both in one place, so nobody has to search. Livio
stores links only. It never stores the files.

## Order of the whole job

1. Files and Questions (this document).
2. Import from the All Projects Tracker: 5 projects, 182 tasks, 9 questions.
3. Team: invites, and a member number for each person. Ahsan is invited with both
   of his addresses. They are two accounts, so tasks go to one of them only:
   ahsan.workstation.
4. All projects page, from the reference site: every project's tasks in one list,
   with filters, quick views (mine, a person's, to confirm, high priority), a
   timeline, a stage and "latest update" for each project, and CSV export.
5. React 19, then the redesign with Astryx components. The reference site is the
   guide for the layout.

Steps 2 to 5 are separate. Money, invoices and payouts are not part of this job.

## Approaches

| Way | Good | Bad |
| :- | :- | :- |
| **A. Save links by hand or by import (recommended)** | Simple. No Google sign-in. Works for Drive, Figma, GitHub and any site | A new file in Drive doesn't appear by itself. A link to its folder covers that |
| B. Connect Livio to Google Drive and show folders live | Always up to date | Needs Google's approval for Drive access, and each person must connect their account |
| C. Put links in the project description | Nothing to build | No access control, no search, no history |

## Files tab

- Fields: title, link, kind (Folder, Document, Sheet, Slides, PDF, Design, Code,
  Website, Other), group (such as Business or Design), note, "Only admins".
- The kind is guessed from the link and can be changed.
- Files are listed by group, with search. A link opens in a new tab.
- **Only admins:** only the owner, admins and superusers see the link. History
  calls it "a private link", so its name doesn't leak there.
- Links must start with `https://`. The form says never to save passwords here.
- Livio can't change who may open a file in Drive. The form says so.

## Questions tab

- Fields: question, why it matters, who must answer, answer by, answer, linked
  tasks (up to 10).
- Status: Open, Answered, Closed. Saving an answer sets Answered, with the
  person and date. An answered question can be opened again.
- An open question has an answer box in the list, so it takes one step to answer.
- The list shows open questions first, by date, with late ones in red. Search
  covers questions and answers.
- The person who must answer gets an alert under the bell, and sees the
  question in My Work. The person who asked gets an alert when it is answered.
- A linked task shows "Waiting for an answer" until the question is answered.
- If the person who must answer leaves the project, the question stays open
  with nobody chosen.

## Who may do what

The access table in `permissions.js` already has both areas and doesn't change.

| | Owner, admin | Manager | Developer | Viewer | Client |
| :- | :- | :- | :- | :- | :- |
| Files | Everything | See, add, edit | See, add | See | See |
| Questions | Everything | See, ask, edit | See, ask, edit | See | See, ask |

- People can always edit a link they added or a question they asked.
- The person who must answer can always save the answer.
- Someone limited to "own only" sees links they added, and questions they asked
  or must answer.

## Data

```
projects/{pid}/files/{id}
  title, url, kind, group, note, adminsOnly, addedBy,
  trashed, deletedAt, version, createdAt, updatedAt

projects/{pid}/questions/{id}
  text, why, askedBy, answerFrom, dueDate, status, answer, answeredBy,
  answeredAt, taskIds[], visibleTo[], trashed, deletedAt, version,
  createdAt, updatedAt
```

- Browsers only read. Every change goes through the API in one transaction with
  a version check and one history entry, as tasks do now.
- Deleted items can be restored for 30 days. The nightly job then erases them.

## Database rules and indexes

- `files`: active member with files access, and not in the trash unless they may
  delete. "Only admins" links also need the owner, admin or superuser role.
- `questions`: active member with questions access, with the same trash rule.
- `activity`: adds the areas `files` and `questions`, each needing its own access.
- As with tasks, only the owner can read them while the project is in the trash.
- Existing rules stay as they are. One new index, for "own only" questions.

## Files to change

- **New:** `src/modules/files/` and `src/modules/questions/` (model and tab each),
  and API routes `projects/[id]/files` and `projects/[id]/questions`.
- **Changed:** `firestore.rules`, `firestore.indexes.json`, `TeamProjectPage.jsx`
  (tabs), `HistoryTab.jsx` (filters and labels), `MyWork.jsx`, `TaskPage.jsx`,
  `purge.js`, and the member route (someone leaving).

## Ready when

1. A person outside the project can't read a link or a question, even directly
   from the database.
2. A developer can't read an "Only admins" link, or see its name in History.
3. Two people save the same item: one wins and the other sees a message.
4. Every change has exactly one history entry. A refused change has none.
5. All existing tests still pass, and both tabs work at 360px wide.

## My choices, easy to change

- Password folders are never imported, not even as "Only admins" links.
- Customer and Costs folders are imported as "Only admins".
- Sending a file for review waits. A task with a link already does that.
