import { z } from 'zod'
import { at, today } from './dates.ts'
import { versionSchema, type Profile } from './models.ts'

const day = z.iso.date().refine((d) => d >= '1900-01-01' && d <= '2100-12-31', 'Vérifiez la date.')
const realDay = day.refine((d) => d <= today(), 'La réalisation ne peut pas être datée dans le futur.')
const step = z.number().int().min(1).max(999)
const memo = z.string().trim().max(800).default('')
const version = versionSchema
export const arches = ['Haut et bas', 'Haut', 'Bas'] as const
const plan = z
  .object({
    kind: z.literal('milestone'),
    version,
    day,
    memo,
    title: z.string().trim().min(1, 'Indiquez le nom de l’étape.').max(120),
    step: step.nullable(),
    count: z.number().int().min(1).max(120).default(1),
    interval: z.number().int().min(0).max(730).default(0),
  })
  .strict()
const delivery = z
  .object({
    kind: z.literal('delivery'),
    version,
    day: realDay,
    memo,
    first: step,
    last: step,
    arch: z.enum(arches),
    lot: z.string().trim().max(80).default(''),
  })
  .strict()
const change = z
  .object({
    kind: z.literal('progress'),
    version,
    day: realDay,
    memo,
    step: z.number().int().min(0).max(999),
    nextCheck: z.union([day, z.literal('')]),
  })
  .strict()
export const careSchema = z
  .discriminatedUnion('kind', [plan, delivery, change])
  .refine(
    (v) => v.kind !== 'milestone' || v.count === 1 || v.interval > 0,
    'Précisez le nombre de jours entre deux étapes.',
  )
  .refine(
    (v) => v.kind !== 'delivery' || v.first <= v.last,
    'Le premier numéro doit précéder le dernier.',
  )
export const changeItemSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('complete'),
      version,
      itemVersion: version,
      day: realDay,
      advance: z.boolean(),
    })
    .strict(),
  z
    .object({
      action: z.literal('withdraw'),
      version,
      itemVersion: version,
      series: z.boolean().default(false),
    })
    .strict(),
  z
    .object({
      action: z.literal('move'),
      version,
      itemVersion: version,
      day,
      series: z.boolean().default(false),
    })
    .strict(),
])
export type MilestoneInput = z.output<typeof plan>
export type DeliveryInput = z.output<typeof delivery>
export type CareInput = z.output<typeof careSchema>
export type CareChange = z.output<typeof changeItemSchema>
export type Treatment = Pick<
  Profile,
  'stage' | 'appliance' | 'step' | 'total' | 'startDate' | 'endDate' | 'nextCheck'
>
type EventInfo = {
  id: string
  day: string
  version: number
  series: string | null
  author: string | null
  createdAt: string
  doneOn: string | null
  doneBy: string | null
  withdrawnAt: string | null
  withdrawnBy: string | null
}
type Milestone = Pick<MilestoneInput, 'kind' | 'step' | 'title' | 'memo'> & { initialDay?: string }
type Delivery = Pick<DeliveryInput, 'kind' | 'first' | 'last' | 'arch' | 'lot' | 'memo'>
export type ChangeSource =
  'Import CSV' | 'Fiche de séance' | 'Progression' | 'Dossier' | 'Étape validée' | 'Début du suivi'
type Progress = {
  kind: 'progress'
  source: ChangeSource
  memo: string
  step: number
  stage: Profile['stage']
  nextCheck: string
}
export type CareData = (Milestone | Delivery | Progress) & Pick<Treatment, 'appliance' | 'total'>
export type CareItem = CareData & EventInfo
export type CareTask = Pick<EventInfo, 'id' | 'day'> & {
  patientId: string
  title: string
  step: number | null
  appliance: string
}
export function scheduledMilestones(input: MilestoneInput) {
  return Array.from({ length: input.count }, (_, i) => ({
    day: at(input.day)
      .plus({ days: input.interval * i })
      .toISODate()!,
    step: input.step === null ? null : input.step + i,
  }))
}
export function validateCare(input: CareInput, p: Treatment) {
  if (input.kind === 'milestone') {
    if (input.step !== null && input.step + input.count - 1 > p.total)
      return 'La dernière étape dépasse les ' + p.total + ' étapes du dossier.'
    const last = scheduledMilestones(input).at(-1)!
    if (!day.safeParse(last.day).success) return 'La série s’étend au-delà de 2100.'
  }
  if (input.kind === 'progress') {
    if (input.step > p.total) return 'Le numéro dépasse le nombre d’étapes du dossier.'
    if (input.nextCheck && input.nextCheck !== p.nextCheck && input.nextCheck < input.day)
      return 'Le prochain contrôle doit suivre la date saisie.'
    if (input.step === p.step && input.nextCheck === p.nextCheck && !input.memo)
      return 'Modifiez l’étape, la date de contrôle ou ajoutez une observation.'
  }
  if (input.kind === 'delivery') {
    if (p.appliance !== 'Aligneurs' || p.total === 0)
      return 'Renseignez le nombre d’aligneurs du dossier.'
    if (input.last > p.total) return 'Ce lot dépasse le nombre d’aligneurs du dossier.'
  }
  return ''
}
export const isPendingItem = (item: CareItem) =>
  item.kind === 'milestone' && !item.doneOn && !item.withdrawnAt
export function canAdvance(item: CareItem, p: Treatment) {
  return (
    item.kind === 'milestone' &&
    item.step !== null &&
    item.step > p.step &&
    item.step <= p.total &&
    item.appliance === p.appliance &&
    item.total === p.total
  )
}
export function distributed(items: CareItem[], p: Treatment) {
  const upper = new Set<number>(),
    lower = new Set<number>()
  for (const item of items) {
    if (
      item.kind !== 'delivery' ||
      item.withdrawnAt ||
      item.appliance !== p.appliance ||
      item.total !== p.total
    )
      continue
    for (let i = item.first; i <= item.last; i++) {
      if (item.arch !== 'Bas') upper.add(i)
      if (item.arch !== 'Haut') lower.add(i)
    }
  }
  return { upper, lower }
}
export const treatmentKeys = [
  'stage',
  'step',
  'total',
  'appliance',
  'nextCheck',
  'startDate',
  'endDate',
] as const
export const hasTreatmentChanged = (a: Treatment, b: Treatment) =>
  treatmentKeys.some((key) => a[key] !== b[key])
