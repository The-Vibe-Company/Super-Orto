import { test } from 'node:test'
import assert from 'node:assert/strict'
import { progressCard, upcomingAtOffice, makeMeeting, meetingBlocks } from '../src/lib/consultation.ts'
import type { Patient } from '../shared/models.ts'
import type { Visit } from '../shared/planning.ts'

test('Le support de consultation ne transporte ni identité ni commentaires du dossier', () => {
  const p = {
    id: '123',
    firstName: 'Clémentine',
    lastName: 'Exemple',
    comment: 'administratif',
    alert: 'privé',
    goals: 'privé',
    plan: 'privé',
    phone: 'privé',
    email: 'privé',
    appliance: 'Aligneurs',
    stage: 'active',
    step: 4,
    total: 12,
    startDate: '2025-01-03',
    endDate: '2026-03-19',
  } as Patient
  const v = {
    patientId: p.id,
    id: 'privé',
    minute: 960,
    day: '2025-01-15',
    remark: 'privé',
    practitionerId: 'privé',
  } as Visit
  const profile = progressCard(p)
  const meeting = makeMeeting({
    greeting: '',
    profile,
    visits: [v],
    memo: '   Carnet de suivi    ',
    model: '',
    photos: [],
  })
  assert.deepEqual(
    meeting.slides.map((s) => s.kind),
    ['progress', 'model', 'next'],
  )
  for (const value of [meeting, meetingBlocks(meeting)]) {
    assert.doesNotMatch(JSON.stringify(value), /privé|administratif|Clémentine|Exemple|patientId/)
    assert.match(JSON.stringify(value), /Carnet de suivi/)
  }
  const photos = Array.from({ length: 5 }, (_, i) => ({ jpeg: new Uint8Array(0), caption: String(i) }))
  const privateDeck = makeMeeting({
    greeting: '',
    profile: null,
    visits: [],
    memo: '   ',
    model: null,
    photos,
  })
  assert.deepEqual(
    privateDeck.slides.map((s) => s.kind === 'pictures' && s.photos.map((i) => i.caption)),
    [['0', '1'], ['2', '3'], ['4']],
  )
  assert.deepEqual(
    meetingBlocks(
      makeMeeting({ greeting: '', profile: null, visits: [], memo: '', model: '', photos: [] }),
    ),
    [],
  )
})
test('Seules les séances futures du bon dossier, planifiées ou confirmées, peuvent être proposées', () => {
  const v = { day: '2026-01-15', minute: 630, status: 'scheduled', patientId: '1' } as Visit
  const visits: Visit[] = [
    { ...v, patientId: '2' },
    { ...v, day: '2026-01-14' },
    { ...v, status: 'cancelled' },
    { ...v, status: 'waiting' },
    { ...v, status: 'seated' },
    { ...v, minute: 629 },
    { ...v, minute: 590 },
    { ...v, day: '2026-01-16', status: 'confirmed', minute: 540 },
    v,
  ]
  assert.deepEqual(
    upcomingAtOffice(visits, '1', '2026-01-15', 629).map((v) => v.minute),
    [630, 540],
  )
})
