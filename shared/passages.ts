import { z } from 'zod'

// Half-open intervals relative to the start of the chair reservation, in minutes.
// An omitted pattern always means the entire session, including for legacy clients.
const step = z.number().int().min(0).max(960).multipleOf(5)
export const passagesSchema = z
  .array(z.object({ start: step, end: step }).strict())
  .min(1)
  .max(96)
  .refine(
    (p) => p.every(({ start, end }, i) => start < end && (!i || p[i - 1].end < start)),
    'Indiquez des passages de cinq minutes ou plus, dans l’ordre et sans chevauchement.',
  )
export type Passages = z.output<typeof passagesSchema>
export type Timing = { length: number; passages?: Passages | null }
export type Timed = Timing & { minute: number }
export const timingFits = ({ length, passages }: Timing) =>
  !passages || (length % 5 === 0 && passages.length > 0 && passages[passages.length - 1].end <= length)
export function timedParts({ length, passages }: Timing): Passages {
  return passages?.length ? passages : [{ start: 0, end: length }]
}
export function splitTime({ length, passages }: Timing) {
  return !!passages?.length && (passages.length > 1 || passages[0].start > 0 || passages[0].end < length)
}
export function doctorMinutes(timing: Timing) {
  return timedParts(timing).reduce((total, part) => total + part.end - part.start, 0)
}
export function doctorTimes(v: Timed) {
  return timedParts(v).map(({ start, end }) => ({ start: v.minute + start, end: v.minute + end }))
}
// The offsets are already sorted. This also handles historical start times
// that do not fall on a multiple of five minutes.
export function doctorOverlap(a: Timed, b: Timed) {
  if (!splitTime(a) && !splitTime(b))
    return a.minute < b.minute + b.length && b.minute < a.minute + a.length
  const aa = timedParts(a),
    bb = timedParts(b)
  let i = 0,
    j = 0
  while (i < aa.length && j < bb.length) {
    if (a.minute + aa[i].end <= b.minute + bb[j].start) i++
    else if (b.minute + bb[j].end <= a.minute + aa[i].start) j++
    else return true
  }
  return false
}
// Candidate [t+a,t+b) overlaps [x,y) iff x-b < t < y-a.
// The weekly sweep uses half-open ranges of *integer start minutes*.
export function blockedStarts(existing: Timed, requested: Timing) {
  const ranges = timedParts(requested)
  return doctorTimes(existing).flatMap(({ start, end }) =>
    ranges.map((p) => ({ start: start - p.end + 1, end: end - p.start })),
  )
}
export function sameTiming(a: Timing, b: Timing) {
  if (a.length !== b.length) return false
  const aa = timedParts(a),
    bb = timedParts(b)
  return aa.length === bb.length && aa.every((p, i) => p.start === bb[i].start && p.end === bb[i].end)
}
export function combineSteps(active: boolean[]): Passages {
  const ranges: Passages = []
  for (let i = 0; i < active.length; i++) {
    if (!active[i]) continue
    if (i > 0 && active[i - 1]) ranges[ranges.length - 1].end += 5
    else ranges.push({ start: i * 5, end: i * 5 + 5 })
  }
  return ranges
}
