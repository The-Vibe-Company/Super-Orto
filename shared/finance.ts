import { z } from 'zod'
import { at, today } from './dates.ts'
import { idSchema, versionSchema } from './models.ts'
export const quoteStates = {
  draft: 'Brouillon',
  sent: 'Remis',
  accepted: 'Accepté',
  declined: 'Refusé',
  cancelled: 'Annulé',
} as const
export type QuoteState = keyof typeof quoteStates
export const quoteTransitions: Record<QuoteState, QuoteState[]> = {
  draft: ['sent', 'accepted', 'cancelled'],
  sent: ['accepted', 'declined', 'cancelled'],
  accepted: ['cancelled'],
  declined: [],
  cancelled: [],
}
export const paymentMethods = [
  'Carte bancaire',
  'Chèque',
  'Espèces',
  'Virement',
  'Prélèvement',
  'Autre',
] as const
export type PaymentMethod = (typeof paymentMethods)[number]
export const payers = ['Patient ou famille', 'Assurance Maladie', 'Complémentaire', 'Autre'] as const
const cents = z.number().int().positive().max(100_000_000)
const day = z.iso.date().refine((d) => d >= '1900-01-01' && d <= '2100-12-31')
const pastOrNow = day.refine((d) => d <= today(), {
  message: 'Un règlement ne peut pas être enregistré dans le futur.',
})
const itemSchema = z
  .object({
    label: z.string().trim().min(1).max(170),
    price: cents,
    qty: z.number().int().min(1).max(999),
  })
  .strict()
const dueSchema = z.object({ date: day, amount: cents }).strict()
export type LineItem = z.output<typeof itemSchema>
export type Due = z.output<typeof dueSchema>
export function totalPrice(items: LineItem[]) {
  return items.reduce((sum, i) => sum + i.qty * i.price, 0)
}
export const quoteSchema = z
  .object({
    patientId: idSchema,
    title: z.string().trim().min(1).max(120),
    date: day,
    items: z.array(itemSchema).min(1).max(30),
    schedule: z.array(dueSchema).min(1).max(60),
    comment: z.string().trim().max(3000).default(''),
  })
  .strict()
  .refine((q) => totalPrice(q.items) <= 100_000_000, { message: 'Montant du devis trop élevé.' })
  .refine((q) => q.schedule.reduce((sum, d) => sum + d.amount, 0) === totalPrice(q.items), {
    message: 'La somme des échéances doit égaler le montant du devis.',
  })
  .refine((q) => q.schedule.every((d, i) => d.date >= (i ? q.schedule[i - 1].date : q.date)), {
    message: 'Vérifiez les dates des échéances et du devis.',
  })
export type QuoteInput = z.output<typeof quoteSchema>
export type Quote = QuoteInput & {
  id: string
  number: number
  version: number
  status: QuoteState
  createdAt: string
}
export const changeQuoteSchema = z
  .object({ status: z.enum(Object.keys(quoteStates) as QuoteState[]), version: versionSchema })
  .strict()
export const paymentSchema = z
  .object({
    version: versionSchema,
    date: pastOrNow,
    amount: cents,
    method: z.enum(paymentMethods),
    payer: z.enum(payers),
    memo: z.string().trim().max(300).default(''),
  })
  .strict()
export const reverseSchema = z
  .object({ version: versionSchema, reason: z.string().trim().min(1).max(300) })
  .strict()
export type PaymentInput = z.output<typeof paymentSchema>
export type Payment = Omit<PaymentInput, 'version'> & {
  id: string
  quoteId: string
  patientId: string
  number: number
  bundleId?: string | null
  reversalOf: string | null
  author: string | null
  createdAt: string
}
export const closureSchema = z
  .object({
    day: pastOrNow,
    expected: z.number().int(),
    count: z.number().int().min(0),
    cashCount: z.number().int().min(0).nullable(),
    note: z.string().trim().max(500).default(''),
  })
  .strict()
export type CashClosure = z.output<typeof closureSchema> & {
  id: string
  createdAt: string
  author: string | null
}
export type Ledger = { quotes: Quote[]; payments: Payment[]; closures: CashClosure[] }
const formatter = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
export const euros = (value: number) => formatter.format(value / 100)
export const moneyInput = (value: number) =>
  Number.isInteger(value) ? (value / 100).toFixed(2).replace('.', ',') : ''
export function parseMoney(raw: string) {
  const clean = raw
    .trim()
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(',', '.')
  const match = clean.match(/^(\d{1,9})(?:\.(\d{0,2}))?$/)
  if (!match) return NaN
  return Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'))
}
export const quoteNumber = (n: number) => 'D-' + String(n).padStart(5, '0')
export const paymentNumber = (n: number) => 'R-' + String(n).padStart(5, '0')
export function splitAmount(total: number, first: string, n: number, gap: number, deposit = 0): Due[] {
  if (
    !Number.isSafeInteger(total) ||
    !Number.isInteger(n) ||
    n < 1 ||
    n > 60 ||
    !at(first).isValid ||
    !Number.isInteger(deposit) ||
    deposit < 0 ||
    deposit >= total ||
    total - deposit < n
  )
    return []
  const output: Due[] = deposit ? [{ date: first, amount: deposit }] : []
  const regular = Math.floor((total - deposit) / n),
    remaining = total - deposit - regular * n
  for (let i = 0; i < n; i++)
    output.push({
      date: at(first)
        .plus({ months: gap * (i + (deposit ? 1 : 0)) })
        .toISODate()!,
      amount: regular + (i < remaining ? 1 : 0),
    })
  return output
}
export function net(payments: Payment[]) {
  return payments.reduce((sum, p) => sum + p.amount, 0)
}
export function accountFor(q: Quote, payments: Payment[], day = today()) {
  const relevant = payments.filter((p) => p.quoteId === q.id)
  const total = totalPrice(q.items),
    paid = net(relevant)
  let amount = paid,
    late = 0,
    due = 0
  const schedule = q.schedule.map((d) => {
    const allocated = Math.min(amount, d.amount)
    amount -= allocated
    const left = d.amount - allocated
    if (q.status === 'accepted' && d.date < day) late += left
    if (q.status === 'accepted' && d.date <= day) due += left
    return { ...d, paid: allocated, left }
  })
  const balance = q.status === 'accepted' ? total - paid : 0
  return {
    quote: q,
    payments: relevant,
    total,
    paid,
    balance,
    late,
    due,
    schedule,
    next: schedule.find((d) => d.left > 0),
  }
}
export type AccountLine = ReturnType<typeof accountFor>
export function summarize(ledger: Ledger, day = today()) {
  const byQuote = new Map<string, Payment[]>()
  for (const p of ledger.payments) {
    const rows = byQuote.get(p.quoteId) ?? []
    rows.push(p)
    byQuote.set(p.quoteId, rows)
  }
  const lines = ledger.quotes.map((q) => accountFor(q, byQuote.get(q.id) || [], day))
  const sum = (key: 'late' | 'balance' | 'due') => lines.reduce((n, r) => n + r[key], 0)
  const received = ledger.payments.filter((p) => p.date === day)
  return {
    lines,
    late: sum('late'),
    balance: sum('balance'),
    due: sum('due'),
    received,
    cash: net(received),
  }
}

export const quoteTemplateSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    items: z.array(itemSchema).min(1).max(30),
    comment: z.string().trim().max(3000).default(''),
    count: z.number().int().min(1).max(60),
    gap: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(6), z.literal(12)]),
    deposit: z.number().int().min(0).max(100_000_000),
  })
  .strict()
  .refine((s) => totalPrice(s.items) <= 100_000_000, { message: 'Montant du modèle trop élevé.' })
  .refine((s) => s.count + (s.deposit ? 1 : 0) <= 60 && s.deposit + s.count <= totalPrice(s.items), {
    message: 'Vérifiez l’acompte et le nombre d’échéances.',
  })
export type FeePlan = z.output<typeof quoteTemplateSchema>
export type QuoteTemplate = { id: string; spec: FeePlan; version: number; archived: boolean }

const partSchema = z.object({ quoteId: idSchema, amount: cents, version: versionSchema }).strict()
export const groupPaymentSchema = paymentSchema
  .omit({ version: true })
  .extend({
    parts: z.array(partSchema).min(1).max(40),
  })
  .strict()
  .refine((d) => new Set(d.parts.map((p) => p.quoteId)).size === d.parts.length, {
    message: 'Un devis ne peut apparaître qu’une seule fois.',
  })
  .refine((d) => d.parts.reduce((sum, p) => sum + p.amount, 0) === d.amount, {
    message: 'La répartition doit correspondre au montant reçu.',
  })
export type GroupPayment = z.output<typeof groupPaymentSchema>
export function bundleNumber(id: string) {
  return 'G-' + id.slice(0, 8).toUpperCase()
}
