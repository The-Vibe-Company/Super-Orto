import { z } from 'zod'
import { today } from './dates.ts'
import { versionSchema, type Settings } from './models.ts'
import type { Due, LineItem, Quote } from './finance.ts'

const portionSchema = z
  .object({
    line: z.number().int().min(0).max(29),
    amount: z.number().int().positive().max(100_000_000),
  })
  .strict()
const portionsSchema = z
  .array(portionSchema)
  .min(1)
  .max(30)
  .refine(
    (rows) => new Set(rows.map((r) => r.line)).size === rows.length,
    'Une prestation ne peut figurer qu’une fois.',
  )
export const invoiceSchema = z
  .object({
    version: versionSchema,
    patientVersion: versionSchema,
    clinicVersion: versionSchema,
    performedOn: z.iso
      .date()
      .refine((d) => d >= '1900-01-01' && d <= today(), 'Vérifiez la date de prestation.'),
    recipient: z.string().trim().min(1).max(180),
    address: z.string().trim().max(450).default(''),
    note: z.string().trim().max(600).default(''),
    portions: portionsSchema,
  })
  .strict()
export const creditSchema = z
  .object({
    version: versionSchema,
    reason: z.string().trim().min(1).max(600),
    portions: portionsSchema,
  })
  .strict()
export type InvoiceInput = z.output<typeof invoiceSchema>
export type CreditInput = z.output<typeof creditSchema>
export type Portion = z.output<typeof portionSchema>
export type Bill = {
  id: string
  patientId: string
  quoteId: string
  number: number
  date: string
  parentId: string | null
  parentNumber: number | null
  amount: number
  portions: Portion[]
  patient: string
  patientNumber: number
  quoteNumber: number
  author: string
}
export type BillSnapshot = {
  clinic: { name: string; settings: Pick<Settings, 'address' | 'phone'> }
  patient: string
  patientNumber: number
  recipient: string
  address: string
  quoteNumber: number
  title: string
  quoteDate: string
  performedOn: string
  note: string
  author: string
  original: { number: number; date: string } | null
  lines: (Portion & LineItem)[]
}
export type BillRecord = Bill & { snapshot: BillSnapshot }

export const documentNumber = (n: number, credit = false) =>
  (credit ? 'A-' : 'F-') + String(n).padStart(6, '0')
export const billNumber = (document: Pick<Bill, 'number' | 'parentId'>) =>
  documentNumber(document.number, !!document.parentId)
export const addAmounts = (rows: readonly { amount: number }[]) =>
  rows.reduce((sum, p) => sum + p.amount, 0)
type Piece = Pick<Bill, 'id' | 'parentId' | 'quoteId' | 'portions'>
// The quote sets the limit for each line. A credit can only undo portions on its own invoice.
export function unbilled(quote: Pick<Quote, 'id' | 'items'>, records: Piece[]) {
  const values = quote.items.map((i) => i.qty * i.price)
  for (const record of records) {
    if (record.quoteId !== quote.id) continue
    for (const part of record.portions) values[part.line] += record.parentId ? part.amount : -part.amount
  }
  return values
}
export function creditable(parent: Piece, records: Piece[], count: number) {
  const values = Array<number>(count).fill(0)
  if (parent.parentId) return values
  for (const part of parent.portions) values[part.line] += part.amount
  for (const record of records) {
    if (record.parentId !== parent.id || record.quoteId !== parent.quoteId) continue
    for (const part of record.portions) values[part.line] -= part.amount
  }
  return values
}
export function portionsFit(portions: Portion[], limits: number[]) {
  return (
    portions.length > 0 &&
    new Set(portions.map((p) => p.line)).size === portions.length &&
    portions.every(
      (p) =>
        Number.isSafeInteger(p.amount) &&
        p.amount > 0 &&
        Number.isInteger(p.line) &&
        p.line >= 0 &&
        p.line < limits.length &&
        p.amount <= limits[p.line],
    )
  )
}
export function allocate(amount: number, limits: number[]) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > sumLines(limits)) return []
  const parts: Portion[] = []
  for (let i = 0; i < limits.length && amount > 0; i++) {
    const portion = Math.min(amount, limits[i])
    if (portion > 0) parts.push({ line: i, amount: portion })
    amount -= portion
  }
  return parts
}
export const sumLines = (values: number[]) => values.reduce((a, b) => a + b, 0)
export function nextInvoice(schedule: Due[], alreadyBilled: number) {
  for (const due of schedule) {
    if (alreadyBilled < due.amount) return { date: due.date, amount: due.amount - alreadyBilled }
    alreadyBilled -= due.amount
  }
  return null
}
export function billLines(items: LineItem[], portions: Portion[]) {
  return [...portions].sort((a, b) => a.line - b.line).map((p) => ({ ...items[p.line], ...p }))
}

export function invoiceCopy(
  clinic: { name: string; settings: Pick<Settings, 'address' | 'phone'> },
  patient: string,
  patientNumber: number,
  author: string,
  quote: Quote,
  input: InvoiceInput,
): BillSnapshot {
  const { address, phone } = clinic.settings
  return {
    clinic: { name: clinic.name, settings: { address: address || '', phone: phone || '' } },
    author,
    patient,
    patientNumber,
    recipient: input.recipient,
    address: input.address,
    quoteNumber: quote.number,
    title: quote.title,
    quoteDate: quote.date,
    performedOn: input.performedOn,
    note: input.note,
    original: null,
    lines: billLines(quote.items, input.portions),
  }
}
export function creditCopy(parent: BillRecord, author: string, input: CreditInput): BillSnapshot {
  return {
    ...parent.snapshot,
    author,
    note: input.reason,
    original: { number: parent.number, date: parent.date },
    lines: [...input.portions]
      .sort((a, b) => a.line - b.line)
      .map((p) => ({ ...parent.snapshot.lines.find((i) => i.line === p.line)!, ...p })),
  }
}
