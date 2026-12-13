import type { Member, Settings } from '../../shared/models.ts'
import type { Visit } from '../../shared/planning.ts'
import type { Passages } from '../../shared/passages.ts'
import { roundsFor } from './rounds.ts'

// Fixed, entirely local example. Its keys are deliberately incompatible with real patient IDs.
const day = '2026-03-23'
const host: Member = { id: 'illustration', role: 'owner', name: 'Camille', email: '' }
export const guests = ['Jade', 'Zoé', 'Inès', 'Louise', 'Hugo', 'Léo', 'Alba', 'Aïda', 'Tom', 'Axel']
export const practiceName = (key: string) => guests[Number(key.slice(1))] ?? 'Exemple'
export function illustratedDay(chairs: 1 | 2 = 2) {
  const settings = {
    open: 9,
    close: chairs === 1 ? 14 : 12,
    chairs,
    workdays: [1],
    lunch: false,
    allowCheckIn: false,
    address: '',
    phone: '',
  } satisfies Settings
  const slots: Visit[] = []
  const add = (start: number, length: number, chair: number, passages?: Passages) => {
    const offset = slots.length
    slots.push({
      id: 's' + offset,
      version: 1,
      patientId: 'p' + offset,
      practitionerId: host.id,
      kind: 'Rendez-vous',
      day,
      minute: 540 + start,
      length,
      chair,
      passages,
      remark: '',
      status: 'scheduled',
      arrivedAt: null,
      startedAt: null,
      endedAt: null,
    })
  }
  add(0, 40, 1, [
    { start: 0, end: 10 },
    { start: 30, end: 40 },
  ])
  add(0, 30, 2, [{ start: 10, end: 30 }])
  add(40, 20, 2)
  add(50, 40, 1, [{ start: 10, end: 30 }])
  add(80, 30, 2, [
    { start: 0, end: 15 },
    { start: 25, end: 30 },
  ])
  add(90, 20, 1, [{ start: 5, end: 15 }])
  add(115, 20, 1)
  add(125, 35, 2, [{ start: 10, end: 30 }])
  add(150, 30, 1, [{ start: 5, end: 30 }])
  // Keep the same people and practitioner time, but put the chair reservations
  // end to end to demonstrate the alternative in the public preview.
  if (chairs === 1) {
    let minute = 540
    for (const visit of slots) {
      visit.chair = 1
      visit.minute = minute
      minute += visit.length
    }
  }
  return roundsFor(slots, day, host.id, [host], settings)
}
