import { z } from 'zod'
import { at, today } from './dates.ts'
import { idSchema, optionalDate, versionSchema } from './models.ts'
import { isSkipped, type Visit } from './planning.ts'

export const labStates = {
  planned: 'À envoyer',
  ordered: 'En fabrication',
  retry: 'À reprendre',
  received: 'Au cabinet',
  delivered: 'Remis',
  cancelled: 'Annulé',
} as const
export type LabState = keyof typeof labStates
export const labKeys = Object.keys(labStates) as LabState[]
const text = (max: number) => z.string().trim().max(max).default('')
const title = (max: number) => z.string().trim().min(1).max(max)
const date = z.iso.date().refine((day) => day >= '1900-01-01' && day <= '2100-12-31')
export const labSchema = z
  .object({
    patientId: idSchema,
    visitId: idSchema.nullable().default(null),
    product: title(150),
    supplier: title(130),
    reference: text(90),
    tracking: text(100),
    lot: text(90),
    serial: text(100),
    due: date,
    status: z.enum(labKeys),
    comment: text(1500),
  })
  .strict()
export type LabInput = z.output<typeof labSchema>
export type LabOrder = LabInput & {
  id: string
  version: number
  createdAt: string
  updatedAt: string
  author: string | null
}
export const labOpen = (o: LabInput) => !['cancelled', 'delivered'].includes(o.status)
export function labInfo(order: LabInput, visits: Visit[], day = today()) {
  const linked = order.visitId ? visits.find((v) => v.id === order.visitId) : undefined
  const lost = !!order.visitId && (!linked || isSkipped(linked))
  const appointment = lost ? undefined : linked
  let warning = ''
  if (labOpen(order)) {
    if (lost) warning = 'Rendez-vous à reprogrammer'
    else if (order.status !== 'received') {
      if (appointment && appointment.day < order.due) warning = 'Retour prévu après la séance'
      else if (order.due < day) warning = 'Retour en retard'
      else if (appointment && appointment.day <= at(day).plus({ days: 2 }).toISODate()!)
        warning = 'Séance proche · réception à vérifier'
      else if (order.due === day) warning = 'Retour prévu aujourd’hui'
    }
  }
  return { appointment, warning, lost }
}
export const stockSchema = z
  .object({
    label: title(140),
    code: text(70),
    supplier: text(120),
    lot: text(90),
    location: text(90),
    expiry: optionalDate.refine((d) => !d || (d >= '1900-01-01' && d <= '2100-12-31')),
    unit: title(30),
    minimum: z.number().int().min(0).max(1000000),
  })
  .strict()
export type StockInput = z.output<typeof stockSchema>
export type Supply = StockInput & {
  id: string
  quantity: number
  archived: boolean
  version: number
  isExample: boolean
}
export const movementSchema = z
  .object({
    version: versionSchema,
    delta: z
      .number()
      .int()
      .min(-1000000)
      .max(1000000)
      .refine((n) => n !== 0),
    memo: text(300),
    patientId: idSchema.nullable().default(null),
  })
  .strict()
  .refine((d) => !d.patientId || d.delta < 0, {
    message: 'Seules les sorties peuvent être associées à un patient.',
  })
export type StockMovement = {
  snapshot: StockInput
  id: string
  supplyId: string
  patientId: string | null
  author: string | null
  memo: string
  delta: number
  balance: number
  createdAt: string
}
export type Inventory = { supplies: Supply[]; history: StockMovement[] }
export function supplyWarnings(s: Supply, day = today()) {
  const warnings = []
  if (s.archived) return []
  if (s.quantity <= s.minimum) warnings.push(s.quantity === 0 ? 'Épuisé' : 'Seuil atteint')
  if (s.expiry && s.quantity > 0) {
    if (s.expiry < day) warnings.push('Date dépassée')
    else if (s.expiry <= at(day).plus({ days: 30 }).toISODate()!) warnings.push('Échéance sous 30 jours')
  }
  return warnings
}

export const countSchema = z
  .object({
    memo: text(300),
    entries: z
      .array(
        z
          .object({ id: idSchema, version: versionSchema, actual: z.number().int().min(0).max(1000000) })
          .strict(),
      )
      .min(1)
      .max(500)
      .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length),
  })
  .strict()
export type CountLine = StockInput & { id: string; expected: number; actual: number }
export type InventoryCount = {
  id: string
  number: number
  memo: string
  createdAt: string
  author: string | null
  entries: CountLine[]
}
export const countNumber = (n: number) => 'I-' + String(n).padStart(5, '0')
export function lotCode(s: Pick<Supply, 'id'>) {
  return 'SO-' + s.id.slice(0, 8).toUpperCase()
}
export function stockLink(id: string, clinicId: string) {
  return '/app/stock?lot=' + id + '&cabinet=' + clinicId
}

export type LabChange = { version: number; data: LabInput; author: string | null; changedAt: string }
export const labShipment = z
  .object({
    orders: z
      .array(z.object({ id: idSchema, version: versionSchema }).strict())
      .min(1)
      .max(100)
      .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length),
    tracking: text(100),
  })
  .strict()
