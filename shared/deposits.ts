import { z } from 'zod'
import { idSchema, versionSchema } from './models.ts'
import { paymentMethods, type Payment, type PaymentMethod } from './finance.ts'
import { today } from './dates.ts'
const postedDate = z.iso.date().refine((day) => day >= '1900-01-01' && day <= today())
const amount = z.number().int().min(0).max(50000000000)
export const depositSchema = z
  .object({
    day: postedDate,
    method: z.enum(paymentMethods),
    reference: z.string().trim().max(100).default(''),
    expected: amount.min(1),
    receipts: z
      .array(idSchema)
      .min(1)
      .max(500)
      .refine((rows) => new Set(rows).size === rows.length),
  })
  .strict()
export const checkDeposit = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('match'),
      postedOn: postedDate,
      amount,
      version: versionSchema,
      note: z.string().trim().max(500).default(''),
    })
    .strict(),
  z.object({ action: z.literal('reopen'), version: versionSchema }).strict(),
  z
    .object({
      action: z.literal('cancel'),
      version: versionSchema,
      reason: z.string().trim().min(1).max(500),
    })
    .strict(),
])
export const depositLabels = {
  pending: 'À rapprocher',
  disputed: 'Écart à vérifier',
  matched: 'Rapprochée',
  cancelled: 'Annulée',
} as const
export type Deposit = z.output<typeof depositSchema> & {
  id: string
  number: number
  version: number
  status: keyof typeof depositLabels
  postedOn: string | null
  amount: number | null
  note: string
  cancellation: string
  author: string | null
  createdAt: string
}
export const depositNumber = (n: number) => 'B-' + String(n).padStart(5, '0')
export type EntryGroup = {
  id: string
  day: string
  method: PaymentMethod
  amount: number
  payments: Payment[]
}
export function readyToDeposit(payments: Payment[], deposits: Deposit[]) {
  const unavailable = new Set(
    deposits.filter((d) => d.status !== 'cancelled').flatMap((d) => d.receipts),
  )
  for (const p of payments) if (p.reversalOf) unavailable.add(p.reversalOf)
  const entries = new Map<string, EntryGroup>()
  for (const p of payments) {
    if (p.reversalOf || unavailable.has(p.id)) continue
    const key = p.bundleId || p.id
    const item: EntryGroup = entries.get(key) ?? {
      id: key,
      day: p.date,
      method: p.method,
      amount: 0,
      payments: [],
    }
    item.amount += p.amount
    item.payments.push(p)
    entries.set(key, item)
  }
  return [...entries.values()]
}
