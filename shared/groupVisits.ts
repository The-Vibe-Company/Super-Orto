import { periodsOn, covers } from './hours.ts'
import { doctorOverlap } from './passages.ts'
import { plannedPassages } from './reasons.ts'
import { z } from 'zod'
import { at, today } from './dates.ts'
import type { Preference } from './family.ts'
import { versionSchema, type Settings } from './models.ts'
import { currentMinute, isFree, isSkipped, visitSchema, type Slot, type Visit } from './planning.ts'

export const groupSchema = z
  .object({
    version: versionSchema,
    mode: z.enum(['consecutive', 'parallel']),
    slots: z.array(visitSchema).min(2).max(6),
  })
  .strict()
  .refine(
    ({ slots }) =>
      slots.every((s) => s.patientId && s.practitionerId && s.length <= 240 && s.day === slots[0].day) &&
      new Set(slots.map((s) => s.patientId)).size === slots.length,
    { message: 'Choisissez des dossiers distincts, un praticien et une seule date.' },
  )
  .refine(
    ({ mode, slots }) =>
      mode === 'consecutive'
        ? slots.every(
            (s, i) =>
              s.chair === slots[0].chair &&
              s.practitionerId === slots[0].practitionerId &&
              (!i || s.minute === slots[i - 1].minute + slots[i - 1].length),
          )
        : slots.every((s) => s.minute === slots[0].minute) &&
          new Set(slots.map((s) => s.chair)).size === slots.length &&
          canRunTogether(slots),
    { message: 'Vérifiez les horaires, les fauteuils et les praticiens du groupe.' },
  )
export type GroupRequest = z.output<typeof groupSchema>
export type GroupMember = Pick<Slot, 'kind' | 'length' | 'passages'> & {
  patientId: string
  practitionerId: string
}
export function canRunTogether(members: Pick<Slot, 'length' | 'passages' | 'practitionerId'>[]) {
  return members.every((m, i) =>
    members
      .slice(0, i)
      .every(
        (other) =>
          m.practitionerId !== other.practitionerId ||
          !doctorOverlap({ ...m, minute: 0 }, { ...other, minute: 0 }),
      ),
  )
}
// For up to six people, try different practitioners first. Reuse an assigned
// practitioner only where the family has chosen compatible visit patterns.
export function distributeGroup(members: GroupMember[], practitioners: string[]) {
  if (members.length > 6) return null
  const ids = [...new Set(practitioners)].slice(0, members.length)
  const placed: GroupMember[] = []
  function assign(i: number): boolean {
    if (i === members.length) return true
    const assigned = new Set(placed.map((p) => p.practitionerId))
    const next = ids.find((id) => !assigned.has(id))
    for (const id of next ? [next, ...assigned] : assigned) {
      placed.push({ ...members[i], practitionerId: id })
      if (canRunTogether(placed) && assign(i + 1)) return true
      placed.pop()
    }
    return false
  }
  return assign(0) ? placed : null
}
export type GroupSearch = {
  from: string
  mode: GroupRequest['mode']
  preference: Preference
  weekday: number
  chair: number
}
export const groupTime = (members: Pick<GroupMember, 'length'>[], parallel: boolean) =>
  members.reduce((n, m) => (parallel ? Math.max(n, m.length) : n + m.length), 0)
export type GroupDay = { day: string; options: Slot[][] }

// A sequence shares its chair. Concurrent appointments start at the same time;
// any chair free for a longer slot also fits a shorter one, so place the longest first.
function fit(
  members: GroupMember[],
  parallel: boolean,
  available: number[],
  day: string,
  minute: number,
  busy: Visit[],
) {
  let cursor = minute
  const slots: Slot[] = members.map((member) => {
    const slot = { ...member, day, minute: cursor, chair: 0, remark: '' }
    if (!parallel) cursor += member.length
    return slot
  })
  if (!parallel) {
    const chair = available.find((c) =>
      slots.every((s) => busy.every((b) => isFree({ ...s, chair: c }, b))),
    )
    return chair ? slots.map((s) => ({ ...s, chair })) : null
  }
  const taken = new Set<number>()
  for (const slot of [...slots].sort((a, b) => b.length - a.length)) {
    const c = available.find((c) => !taken.has(c) && busy.every((b) => isFree({ ...slot, chair: c }, b)))
    if (!c) return null
    slot.chair = c
    taken.add(c)
  }
  return slots
}

export function groupDays(
  members: GroupMember[],
  search: GroupSearch,
  settings: Settings,
  all: Visit[],
  firstDay = today(),
  time = currentMinute(),
): GroupDay[] {
  const parallel = search.mode === 'parallel'
  members = members.map((m) =>
    m.passages === undefined ? { ...m, passages: plannedPassages(settings, m.kind, m.length) } : m,
  )
  const first = at(search.from < firstDay ? firstDay : search.from)
  const duration = groupTime(members, parallel)
  if (
    !search.from ||
    !first.isValid ||
    members.length < 2 ||
    members.length > 6 ||
    members.some(
      (m) => !m.practitionerId || !Number.isInteger(m.length) || m.length < 10 || m.length > 240,
    ) ||
    new Set(members.map((m) => m.patientId)).size !== members.length ||
    (parallel ? !canRunTogether(members) : new Set(members.map((m) => m.practitionerId)).size !== 1)
  )
    return []
  const chairs =
    search.chair && !parallel
      ? search.chair <= settings.chairs
        ? [search.chair]
        : []
      : Array.from({ length: settings.chairs }, (_, i) => i + 1)
  if (!chairs.length || (parallel && chairs.length < members.length)) return []
  const start = Math.max(
    settings.open * 60,
    search.preference === 'late' ? 960 : search.preference === 'pm' ? 720 : 0,
  )
  const end = Math.min(settings.close * 60, search.preference === 'am' ? 720 : 1320)
  if (start + duration > end) return []
  const busy = new Map<string, Visit[]>()
  for (const v of all) {
    if (v.day < firstDay || isSkipped(v)) continue
    if (!busy.has(v.day)) busy.set(v.day, [])
    busy.get(v.day)!.push(v)
  }
  const days: GroupDay[] = []
  for (let i = 0; i < 60 && days.length < 6; i++) {
    const date = first.plus({ days: i })
    const day = date.toISODate()!
    if (day > '2100-12-31') break
    if (!settings.workdays.includes(date.weekday) || (search.weekday && search.weekday !== date.weekday))
      continue
    const periods = (parallel ? members : members.slice(0, 1)).map((m) => ({
      times: periodsOn(settings, day, m.practitionerId),
      length: parallel ? m.length : duration,
    }))
    const list = busy.get(day) ?? []
    const earliest = day === firstDay ? Math.max(start, Math.ceil((time + 1) / 5) * 5) : start
    const options: Slot[][] = []
    for (let minute = earliest; minute + duration <= end; minute += 5) {
      if (!periods.every((p) => covers(p.times, minute, minute + p.length))) continue
      const slots = fit(members, parallel, chairs, day, minute, list)
      if (slots) options.push(slots)
    }
    if (options.length) days.push({ day, options })
  }
  return days
}
