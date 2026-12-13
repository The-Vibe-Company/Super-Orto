import { z } from 'zod'
import { at, formatDay, today } from './dates.ts'
import { idSchema, versionSchema } from './models.ts'
import { timeText } from './planning.ts'
import type { Due } from './finance.ts'

export const subjects = {
  visit: 'Confirmation',
  debt: 'Échéance en retard',
  quote: 'Devis remis',
} as const
export const reminderChannels = {
  phone: 'Téléphone',
  sms: 'SMS',
  email: 'E-mail',
  paper: 'Courrier',
} as const
export const reminderActions = {
  portal: 'Confirmation demandée dans l’espace famille',
  manual: 'Contact consigné',
  later: 'Relance reportée',
  dismiss: 'Relance écartée',
  reopen: 'Relance réactivée',
} as const
export type Subject = keyof typeof subjects
export type Channel = keyof typeof reminderChannels
export type ReminderAction = keyof typeof reminderActions
export type Target = {
  source: string
  patientId: string
  version: number
  patientVersion: number
  kind: Subject
  day: string
  minute: number | null
  number: number | null
  amount: number | null
}
export type ReminderEvent = Omit<Target, 'patientVersion'> & {
  id: string
  ruleVersion: number
  action: ReminderAction
  channel: Channel | null
  recipient: 'patient' | 'guardian' | null
  linkId: string | null
  linkActive: boolean
  next: string | null
  createdAt: string
  author: string | null
}
export type ReminderRule = { patientId: string; version: number; paused: boolean }
export type ReminderDesk = { targets: Target[]; rules: ReminderRule[]; events: ReminderEvent[] }
export type ReminderState = 'ready' | 'waiting' | 'later' | 'dismissed' | 'paused'
export type ReminderRow = Target & {
  previous: ReminderEvent | null
  ruleVersion: number
  state: ReminderState
}

const checkedDay = z.iso
  .date()
  .refine(
    (d) => d > today() && d <= at(today()).plus({ days: 90 }).toISODate()!,
    'Choisissez une date entre demain et dans 90 jours.',
  )
const actions = z.discriminatedUnion('action', [
  z.object({ action: z.literal('portal'), linkId: idSchema }).strict(),
  z
    .object({
      action: z.literal('manual'),
      channel: z.enum(['phone', 'sms', 'email', 'paper']),
      recipient: z.enum(['patient', 'guardian']),
      next: checkedDay.nullable(),
    })
    .strict(),
  z.object({ action: z.literal('later'), next: checkedDay }).strict(),
  z.object({ action: z.literal('dismiss') }).strict(),
  z.object({ action: z.literal('reopen') }).strict(),
])
export type Decision = z.output<typeof actions>
export const reminderSchema = z
  .object({
    patientId: idSchema,
    patientVersion: versionSchema,
    source: idSchema,
    version: versionSchema,
    kind: z.enum(['visit', 'debt', 'quote']),
    day: z.iso.date(),
    amount: z.number().int().positive().nullable(),
    ruleVersion: z.number().int().min(0),
    previous: idSchema.nullable(),
    decision: actions,
  })
  .strict()
export function reminderBody(row: ReminderRow, decision: Decision): z.input<typeof reminderSchema> {
  const { patientId, patientVersion, source, version, kind, day, amount, ruleVersion, previous } = row
  return {
    patientId,
    patientVersion,
    source,
    version,
    kind,
    day,
    amount,
    ruleVersion,
    previous: previous?.id ?? null,
    decision,
  }
}
export const ruleSchema = z
  .object({ paused: z.boolean(), version: z.number().int().min(0), patientVersion: versionSchema })
  .strict()

export function overdue(schedule: Due[], paid: number, day: string) {
  let late = 0,
    from = ''
  for (const entry of schedule) {
    if (entry.date >= day) break
    const used = Math.min(entry.amount, paid)
    paid -= used
    if (used < entry.amount) {
      if (!from) from = entry.date
      late += entry.amount - used
    }
  }
  return late ? { day: from, amount: late } : null
}
export const reminderKey = (e: Pick<Target, 'source' | 'kind'>) => e.kind + '-' + e.source
export function sameReminder(item: Target, event: ReminderEvent) {
  return (
    item.patientId === event.patientId &&
    reminderKey(item) === reminderKey(event) &&
    item.day === event.day &&
    (item.kind !== 'visit' || (item.minute === event.minute && item.version === event.version))
  )
}
export function reminderRows(desk: ReminderDesk, day: string): ReminderRow[] {
  const rules = new Map(desk.rules.map((r) => [r.patientId, r]))
  const latest = new Map<string, ReminderEvent>()
  // Events come from the server with the most recent action first.
  for (const entry of desk.events)
    if (!latest.has(reminderKey(entry))) latest.set(reminderKey(entry), entry)
  return desk.targets.map((t) => {
    const rule = rules.get(t.patientId)
    const ruleVersion = rule?.version ?? 0
    const previous = latest.get(reminderKey(t)) ?? null
    let state: ReminderState = rule?.paused ? 'paused' : 'ready'
    if (!rule?.paused && previous && previous.ruleVersion === ruleVersion && sameReminder(t, previous)) {
      if (previous.action === 'dismiss') state = 'dismissed'
      if (previous.action === 'portal' && previous.linkActive) state = 'waiting'
      if (previous.action === 'manual' && (!previous.next || previous.next > day)) state = 'waiting'
      if (previous.action === 'later' && previous.next && previous.next > day) state = 'later'
    }
    return { ...t, ruleVersion, previous, state }
  })
}
export function neutralText(target: Target, clinic: { name: string; settings: { phone: string } }) {
  const phone = clinic.settings.phone.trim()
  const call = phone ? 'au ' + phone : 'au cabinet'
  const body =
    target.kind === 'visit'
      ? 'Pouvez-vous confirmer votre présence le ' +
        formatDay(target.day, 'cccc d LLLL') +
        ' à ' +
        timeText(target.minute!) +
        ' ? En cas d’empêchement, merci de nous prévenir ' +
        call +
        '.'
      : 'Nous aimerions faire le point avec vous. Pourriez-vous nous rappeler ' + call + ' ?'
  return ['Bonjour,', body, 'Merci,', clinic.name].join('\n')
}
