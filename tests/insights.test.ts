import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  activity,
  groupPoints,
  minutesOpen,
  periodSize,
  shiftPeriod,
  trailing,
} from '../shared/insights.ts'
import { clinicSettingsSchema } from '../shared/models.ts'
import type { Visit } from '../shared/planning.ts'
import type { Ledger } from '../shared/finance.ts'
const settings = clinicSettingsSchema.parse({ chairs: 2 })
const day = '2026-03-30'
const base: Visit = {
  id: 'a',
  patientId: 'p',
  practitionerId: 'x',
  chair: 1,
  day,
  minute: 690,
  length: 60,
  status: 'done',
  kind: 'Contrôle',
  version: 1,
  remark: '',
  arrivedAt: '2026-03-30T09:18:00Z',
  startedAt: '2026-03-30T09:24:30Z',
  endedAt: null,
}
const ledger: Ledger = { payments: [], quotes: [], closures: [] }
test('Calcul par fauteuil aux bornes de la pause et du week-end', () => {
  assert.equal(minutesOpen(settings, 0, 1440), 420)
  assert.equal(minutesOpen(settings, 765, 810), 0)
  assert.equal(minutesOpen(settings, 630, 900), 150)
  assert.equal(minutesOpen(settings, 510, 550), 10)
  const visits: Visit[] = [
    base,
    {
      ...base,
      id: 'b',
      patientId: null,
      kind: 'Indisponibilité',
      chair: 2,
      minute: 810,
      status: 'scheduled',
    },
    { ...base, id: 'c', status: 'cancelled', minute: 880 },
    { ...base, id: 'd', status: 'missed', minute: 940 },
    { ...base, id: 'e', day: '2026-03-29', length: 45, practitionerId: null, status: 'scheduled' },
  ]
  const data = { visits, settings, ledger, patients: [] }
  const stats = activity(data, trailing(2, day))
  assert.equal(stats.available, 810)
  assert.equal(stats.booked, 30)
  assert.equal(stats.outside, 75)
  assert.equal(stats.occupancy, 4)
  assert.equal(stats.absence, 50)
  assert.equal(stats.wait, 7)
  assert.equal(stats.appointments, 4)
  assert.equal(stats.cancelled, 1)
  assert.equal(stats.unique, 1)
  assert.equal(stats.waitSamples, 1)
  assert.equal(groupPoints(stats.days, 7)[0].done, 1)
  assert.equal(activity({ ...data, practitioner: 'none' }, stats.period).appointments, 1)
  assert.equal(activity({ ...data, practitioner: 'x' }, stats.period).appointments, 3)
})
test('Périodes de même durée malgré les changements d’heure', () => {
  const period = trailing(30, day)
  assert.equal(periodSize(period), 30)
  assert.equal(periodSize(shiftPeriod(period, -30)), 30)
  assert.equal(shiftPeriod(period, -30).to, '2026-02-28')
  assert.equal(periodSize(trailing(366, '2024-12-31')), 366)
})
