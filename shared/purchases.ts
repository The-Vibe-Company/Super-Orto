import { z } from 'zod'
import { today } from './dates.ts'
import { optionalDate, versionSchema } from './models.ts'
import { stockSchema, type StockInput } from './operations.ts'

const article = stockSchema
  .pick({ label: true, code: true, unit: true, minimum: true, location: true })
  .extend({
    quantity: z.number().int().min(1).max(1000000),
    price: z.number().int().min(0).max(100000000).nullable(),
  })
  .strict()
export function purchaseTotal(items: { quantity: number; price: number | null }[]) {
  return items.reduce((sum, line) => sum + line.quantity * (line.price ?? 0), 0)
}
export const purchaseSchema = z
  .object({
    supplier: z.string().trim().min(1).max(120),
    expected: optionalDate.refine((d) => !d || (d >= '1900-01-01' && d <= '2100-12-31')),
    memo: z.string().trim().max(800).default(''),
    lines: z.array(article).min(1).max(30),
  })
  .strict()
  .refine((o) => purchaseTotal(o.lines) <= 100000000, { message: 'Montant total trop élevé.' })
export type PurchaseInput = z.output<typeof purchaseSchema>
export const deliverySchema = z
  .object({
    position: z.number().int().min(0).max(29),
    amount: z.number().int().min(1).max(1000000),
    lot: z.string().trim().min(1).max(90),
    expiry: stockSchema.shape.expiry,
    location: stockSchema.shape.location,
  })
  .strict()
export const changePurchase = z.discriminatedUnion('action', [
  z.object({ action: z.literal('edit'), version: versionSchema, spec: purchaseSchema }).strict(),
  z.object({ action: z.literal('order'), version: versionSchema }).strict(),
  z
    .object({
      action: z.literal('cancel'),
      version: versionSchema,
      reason: z.string().trim().min(1).max(500),
    })
    .strict(),
  z.object({ action: z.literal('receive'), version: versionSchema, delivery: deliverySchema }).strict(),
  z
    .object({
      action: z.literal('expense'),
      version: versionSchema,
      amount: z.number().int().min(1).max(100000000),
      dueOn: z.iso.date().refine((d) => d >= '1900-01-01' && d <= '2100-12-31'),
      reference: z.string().trim().max(80),
    })
    .strict(),
])
export type Delivery = z.output<typeof deliverySchema> & {
  id: string
  createdAt: string
  supplyId: string | null
  author: string | null
}
export type Purchase = PurchaseInput & {
  id: string
  version: number
  number: number
  author: string | null
  createdAt: string
  orderedAt: string | null
  cancelledAt: string | null
  cancellation: string
  expenseId: string | null
  deliveries: Delivery[]
}
export type PurchaseLine = PurchaseInput['lines'][number]
export const purchaseNumber = (n: number) => 'C-' + String(n).padStart(5, '0')
export const purchaseStates = {
  draft: 'À envoyer',
  ordered: 'En commande',
  partial: 'Livraison partielle',
  received: 'Reçue',
  cancelled: 'Annulée',
  closed: 'Reliquat annulé',
} as const
export function purchaseInfo(p: Purchase, day = today()) {
  const lines = p.lines.map((l, i) => {
    const received = p.deliveries.filter((d) => d.position === i).reduce((sum, d) => sum + d.amount, 0)
    return { ...l, received, left: l.quantity - received }
  })
  const complete = lines.every((l) => l.left === 0)
  const status: keyof typeof purchaseStates = p.cancelledAt
    ? p.deliveries.length
      ? 'closed'
      : 'cancelled'
    : !p.orderedAt
      ? 'draft'
      : complete
        ? 'received'
        : p.deliveries.length
          ? 'partial'
          : 'ordered'
  const active = !p.cancelledAt && !complete
  const total = purchaseTotal(lines)
  const delivered = purchaseTotal(lines.map((l) => ({ ...l, quantity: l.received })))
  const late = !!p.expected && active && !!p.orderedAt && p.expected < day
  const priced = lines.every((l) => l.price !== null)
  return { lines, status, active, total, delivered, late, priced }
}
export function supplyFromLine(
  line: PurchaseLine,
  supplier: string,
  incoming: z.output<typeof deliverySchema>,
): StockInput {
  return {
    label: line.label,
    code: line.code,
    unit: line.unit,
    minimum: line.minimum,
    supplier,
    location: incoming.location,
    expiry: incoming.expiry,
    lot: incoming.lot,
  }
}
