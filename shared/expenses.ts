import { z } from 'zod'
import { at, today } from './dates.ts'
import { versionSchema } from './models.ts'
import { paymentMethods, summarize, type Ledger } from './finance.ts'

export const expenseCategories = [
  'Laboratoire',
  'Fournitures',
  'Loyer et locaux',
  'Matériel',
  'Équipe',
  'Assurances',
  'Abonnements',
  'Déplacements',
  'Services',
  'Autre',
] as const
const day = z.iso.date().refine((v) => v >= '1900-01-01' && v <= '2100-12-31', 'Date hors période.')
const payment = z
  .object({
    paidOn: day.refine((d) => d <= today(), 'La date du paiement ne peut pas être future.'),
    method: z.enum(paymentMethods),
  })
  .strict()
export const expenseSchema = z
  .object({
    supplier: z.string().trim().min(1, 'Indiquez le fournisseur.').max(130),
    title: z.string().trim().min(1, 'Précisez le libellé.').max(150),
    category: z.enum(expenseCategories),
    amount: z.number().int().positive().max(100_000_000),
    reference: z.string().trim().max(80).default(''),
    dueOn: day,
    memo: z.string().trim().max(500).default(''),
  })
  .strict()
export const addExpenseSchema = z
  .object({
    expense: expenseSchema,
    payment: payment.nullable().default(null),
    count: z.number().int().min(1).max(36).default(1),
    months: z.union([z.literal(1), z.literal(3), z.literal(12)]).default(1),
  })
  .strict()
  .refine(
    (v) => at(v.expense.dueOn).plus({ months: (v.count - 1) * v.months }).year <= 2100,
    'La série dépasse l’année 2100.',
  )
export const expenseActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('pay'), version: versionSchema, payment }).strict(),
  z
    .object({
      action: z.literal('void'),
      version: versionSchema,
      reason: z.string().trim().min(1, 'Expliquez l’annulation.').max(300),
      following: z.boolean().default(false),
    })
    .strict(),
  z.object({ action: z.literal('edit'), version: versionSchema, expense: expenseSchema }).strict(),
])
export type ExpenseInput = z.output<typeof expenseSchema>
export type AddExpense = z.output<typeof addExpenseSchema>
export type Expense = ExpenseInput & {
  id: string
  version: number
  series: string | null
  sequence: number
  total: number
  paidOn: string | null
  method: string | null
  voidedAt: string | null
  reason: string
  author: string | null
  createdAt: string
  isExample: boolean
  size: number
  mime: string | null
}
export function recurring({ expense, count, months, payment }: AddExpense) {
  return Array.from({ length: count }, (_, i) => ({
    ...expense,
    dueOn: at(expense.dueOn)
      .plus({ months: i * months })
      .toISODate()!,
    payment: i === 0 ? payment : null,
  }))
}
export function expenseStatus(e: Expense, day = today()) {
  return e.voidedAt ? 'Annulée' : e.paidOn ? 'Payée' : e.dueOn < day ? 'En retard' : 'À payer'
}
export function forecast(ledger: Ledger, expenses: Expense[]) {
  const valid = expenses.filter((e) => !e.voidedAt)
  const open = summarize(ledger).lines.flatMap((line) =>
    line.balance > 0
      ? line.schedule
          .filter((d) => d.left > 0)
          .map((d) => ({ day: d.date, amount: d.left, quote: line.quote.number }))
      : [],
  )
  return (key: string) => {
    const recorded = ledger.payments.filter((p) => p.date.startsWith(key))
    const expected = open.filter((d) => d.day.startsWith(key))
    const paid = valid.filter((e) => e.paidOn?.startsWith(key))
    const unpaid = valid.filter((e) => !e.paidOn && e.dueOn.startsWith(key))
    const sum = (rows: { amount: number }[]) => rows.reduce((s, e) => s + e.amount, 0)
    const income = sum(recorded),
      spending = sum(paid),
      toCollect = sum(expected),
      toPay = sum(unpaid)
    return {
      key,
      recorded,
      expected,
      paid,
      unpaid,
      income,
      spending,
      toCollect,
      toPay,
      actual: income - spending,
      projected: income + toCollect - spending - toPay,
    }
  }
}
export type CashPeriod = ReturnType<ReturnType<typeof forecast>>
