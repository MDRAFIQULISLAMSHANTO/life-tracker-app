import assert from 'node:assert/strict'
import test from 'node:test'
import { dateIn, dueItems } from '../src/modules/alerts/dueItems.js'

const today = '2027-03-10'
const texts = (data) => dueItems(data, today).map((i) => i.text)

test('only open things that are due today or late, late first', () => {
  const line = [{ description: 'x', qty: 1, rate: 100 }]
  assert.deepEqual(texts({
    tasks: [
      { id: '1', title: 'Today', dueDate: today }, { id: '2', title: 'Late', dueDate: '2027-03-08', projectId: 'p' },
      { id: '3', title: 'Done', dueDate: '2027-03-01', completed: true }, { id: '4', title: 'Later', dueDate: '2027-03-11' }, null, { id: '5', title: 'No date' },
    ],
    work: {
      projects: [{ id: 'p', name: 'Acme', status: 'active', dueDate: '2027-03-09' }, { id: 'q', name: 'Old', status: 'done', dueDate: '2027-01-01' }],
      invoices: [
        { id: 'a', number: 'INV-1', status: 'sent', dueDate: '2027-03-05', lines: line }, { id: 'b', number: 'INV-2', status: 'draft', dueDate: '2027-03-05', lines: line },
        { id: 'c', number: 'INV-3', status: 'sent', dueDate: '2027-03-05', lines: line, payments: [{ amount: 100 }] },
      ],
    },
  }), ['Invoice INV-1 was due 5 days ago', 'Late (Acme) was due 2 days ago', 'Project Acme was due 1 day ago', 'Today is due today'])
})
test('loans, card bills and recurring entries', () => {
  const finance = {
    accounts: [{ id: 'c', kind: 'credit', name: 'Visa', statementDay: 20, dueDay: 12 }, { id: 'broken', kind: 'credit', bankStatements: [{}] }],
    transactions: [{ id: 't', accountId: 'c', type: 'expense', amount: 500, date: '2027-02-10' }],
    loans: [
      { id: 'l1', direction: 'lent', person: 'Rafi', amount: 100, borrowDate: '2027-01-01', extendedDate: today },
      { id: 'l2', amount: 100, borrowDate: '2027-01-01', extendedDate: '2027-01-01' },
      { id: 'l3', amount: 100, borrowDate: '2027-01-01', extendedDate: '2027-02-01', repayments: [{ amount: 100 }] },
    ],
    recurring: [{ id: 'r', amount: 5, mode: 'approve', startMonth: '2027-02', postedMonths: ['2027-02'] }, { id: 's', amount: 5, mode: 'auto', startMonth: '2027-02' }],
  }
  assert.deepEqual(texts({ finance }).sort(), ['1 recurring entry is waiting for approval', 'Money from Rafi is due today', 'Visa bill is due in 2 days'])
  assert.deepEqual(texts({ finance: { ...finance, transactions: [...finance.transactions, { id: 'p', accountId: 'c', type: 'income', transferId: 'x', amount: 500, date: '2027-03-01' }] } }).filter((t) => t.startsWith('Visa')), [])
})
test('going from due to late counts as new, and nothing breaks on empty records', () => {
  const t = { tasks: [{ id: '1', title: 'A', dueDate: today }] }
  assert.notEqual(dueItems(t, today)[0].id, dueItems(t, '2027-03-11')[0].id)
  assert.equal(dueItems(t, '2027-03-11')[0].id, dueItems(t, '2027-03-12')[0].id)
  assert.deepEqual(dueItems({}, today), [])
})
test('absurd records are skipped quickly', () => {
  const finance = {
    accounts: Array.from({ length: 2000 }, (_, i) => ({ id: `c${i % 30}`, kind: 'credit', name: 'X', statementDay: 5, openedOn: '1990-01-01' })),
    cardEmis: Array.from({ length: 3000 }, (_, i) => ({ cardId: 'c0', principal: 1, months: i % 2 ? 1e9 : 120, purchaseDate: '1990-01-01' })),
    recurring: [{ id: 'r', amount: 1, startMonth: '0001-01' }],
  }
  const start = Date.now()
  dueItems({ finance }, today)
  assert.ok(Date.now() - start < 10000)
})
test('the day follows the person’s time zone', () => {
  const now = new Date('2027-03-09T20:00:00Z')
  assert.equal(dateIn('Asia/Dhaka', now), '2027-03-10')
  assert.equal(dateIn('America/New_York', now), '2027-03-09')
  assert.equal(dateIn('nonsense', now), '2027-03-10')
})
