import { periodsOn } from '../../shared/hours.ts'
import type { Settings } from '../../shared/models.ts'
import { isSkipped, type Visit } from '../../shared/planning.ts'
import { chairBusy } from '../../shared/reception.ts'

export function chairPlan(
  settings: Settings,
  visits: Visit[],
  day: string,
  minute: number,
  instant: number,
) {
  const rows = visits
    .filter((v) => v.day === day && !isSkipped(v) && v.status !== 'done')
    .sort((a, b) => a.minute - b.minute || a.id.localeCompare(b.id))
  const open = periodsOn(settings, day).some((p) => minute >= p.start && minute < p.end)
  // A practice can remove a chair while earlier records still refer to it.
  // Keep today's remaining passages visible, even for an old chair number.
  const chairs = Array.from(
    new Set([
      ...Array.from({ length: settings.chairs }, (_, i) => i + 1),
      ...rows.filter((v) => v.patientId).map((v) => v.chair),
    ]),
  ).sort((a, b) => a - b)
  return chairs.map((chair) => {
    const assigned = rows.filter((v) => v.chair === chair)
    const patients = assigned.filter((v) => v.patientId)
    const active = chairBusy(patients, chair, instant)
    const blocked = assigned.find(
      (v) => !v.patientId && v.minute <= minute && minute < v.minute + v.length,
    )
    const waiting = patients
      .filter((v) => v.status === 'waiting' && v !== active)
      .sort((a, b) => (a.arrivedAt || '').localeCompare(b.arrivedAt || ''))
    const expected = patients.filter((v) => v.status === 'confirmed' || v.status === 'scheduled')
    return { chair, active, blocked, open: open && chair <= settings.chairs, waiting, expected }
  })
}
