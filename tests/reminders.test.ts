import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  neutralText,
  overdue,
  reminderRows,
  type Target,
  type ReminderEvent,
} from '../shared/reminders.ts'

const target: Target = {
  kind: 'visit',
  source: '1',
  version: 4,
  day: '2026-12-14',
  minute: 960,
  patientId: 'P',
  patientVersion: 1,
  amount: null,
  number: null,
}
const event: ReminderEvent = {
  ...target,
  id: '2',
  ruleVersion: 0,
  action: 'portal',
  channel: null,
  recipient: null,
  linkId: 'L',
  linkActive: true,
  next: null,
  createdAt: '2026-12-11T14:00:00Z',
  author: 'Essai',
}

test('Aucune relance n’inclut de nom de patient, de devis ou de montant dans le texte à transmettre', () => {
  const clinic = { name: 'Cabinet fictif', settings: { phone: '00 00 00 00 00' } }
  assert.match(neutralText(target, clinic), /lundi 14 décembre à 16:00/)
  for (const kind of ['debt', 'quote'] as const) {
    const text = neutralText({ ...target, kind, amount: 59950, number: 321 }, clinic)
    assert.doesNotMatch(text, /599|321|devis|montant|règlement|16:00|décembre|€/)
    assert.match(text, /00 00 00 00 00/)
  }
})
test('Les échéances couvertes, à venir ou dues aujourd’hui ne déclenchent pas de relance', () => {
  const schedule = [1, 2, 3, 4].map((d) => ({ date: '2026-02-0' + d, amount: 101 }))
  assert.equal(overdue(schedule, 0, '2026-02-01'), null)
  assert.deepEqual(overdue(schedule, 101, '2026-02-04'), { amount: 202, day: '2026-02-02' })
  assert.deepEqual(overdue(schedule, 201, '2026-02-04'), { amount: 102, day: '2026-02-02' })
  assert.equal(overdue(schedule, 303, '2026-02-04'), null)
})
test('Un lien révoqué, une nouvelle date ou une reprise ne réactive jamais une ancienne demande', () => {
  function state(
    updated: Partial<ReminderEvent>,
    changes: Partial<Target> = {},
    version = 0,
    paused = false,
  ) {
    return reminderRows(
      {
        targets: [{ ...target, ...changes }],
        rules: [{ patientId: 'P', version, paused }],
        events: [{ ...event, ...updated }, event],
      },
      '2026-12-12',
    )[0].state
  }
  assert.equal(state({}), 'waiting')
  assert.equal(state({}, { version: 5 }), 'ready')
  assert.equal(state({}, { minute: 975 }), 'ready')
  assert.equal(state({ linkActive: false }), 'ready')
  assert.equal(state({ action: 'dismiss' }), 'dismissed')
  assert.equal(state({ action: 'reopen' }), 'ready')
  assert.equal(state({ action: 'later', next: '2026-12-13' }), 'later')
  assert.equal(state({ action: 'later', next: '2026-12-12' }), 'ready')
  assert.equal(state({ action: 'manual', next: '2026-12-13' }), 'waiting')
  assert.equal(state({ action: 'manual', next: '2026-12-12' }), 'ready')
  assert.equal(state({}, {}, 1, true), 'paused')
  assert.equal(state({}, {}, 2, false), 'ready')
})
