import { z } from 'zod'
import { idSchema, optionalDate } from './models.ts'
import { at, today } from './dates.ts'
export const coverageTypes = ['Première demande', 'Renouvellement', 'Réévaluation', 'Autre'] as const
export const forms = {
  S3150: {
    label: 'S3150 · Chirurgien-dentiste',
    url: 'https://www.ameli.fr/sites/default/files/formualires/226/s3150.pdf',
  },
  S3155: {
    label: 'S3155 · Médecin',
    url: 'https://www.ameli.fr/sites/default/files/formualires/227/s3155.pdf',
  },
}
export const ameliGuide =
  'https://www.ameli.fr/chirurgien-dentiste/exercice-liberal/facturation-remuneration/traitement-d-orthodontie-et-d-orthopedie-dentofaciale-demande-d-accord-prealable-et-facturation'
export const coverageStates = {
  prepare: 'À préparer',
  handed: 'Remise à la famille',
  sent: 'Envoi signalé',
  approved: 'Accord renseigné',
  declined: 'Refus renseigné',
  started: 'Soins commencés',
  closed: 'Clôturée',
} as const
export type CoverageState = keyof typeof coverageStates
export const coverageKeys = Object.keys(coverageStates) as CoverageState[]
const actual = optionalDate.refine((d) => !d || (d >= '1900-01-01' && d <= today()), {
  message: 'Ces dates ne peuvent pas être dans le futur.',
})
export const coverageSchema = z
  .object({
    patientId: idSchema,
    kind: z.enum(coverageTypes),
    form: z.enum(['S3150', 'S3155']),
    period: z.string().trim().min(1).max(85),
    state: z.enum(coverageKeys),
    handed: actual,
    sent: actual,
    decision: actual,
    started: actual,
    review: optionalDate.refine((d) => !d || (d >= '1900-01-01' && d <= '2100-12-31')),
    note: z.string().trim().max(800).default(''),
  })
  .strict()
  .refine((d) => d.state !== 'handed' || !!d.handed, { message: 'Indiquez la date de remise.' })
  .refine((d) => !['sent', 'approved', 'declined', 'started'].includes(d.state) || !!d.sent, {
    message: 'Indiquez la date d’envoi signalée.',
  })
  .refine((d) => !['approved', 'declined', 'started'].includes(d.state) || !!d.decision, {
    message: 'Indiquez la date d’accord ou de refus.',
  })
  .refine((d) => d.state !== 'started' || !!d.started, { message: 'Indiquez le début des soins.' })
  .refine(
    (d) => {
      const dates = [d.handed, d.sent, d.decision, d.started].filter(Boolean)
      return dates.every((day, i) => !i || day >= dates[i - 1])
    },
    { message: 'Vérifiez l’ordre des dates renseignées.' },
  )
export type CoverageInput = z.output<typeof coverageSchema>
export type Coverage = CoverageInput & {
  id: string
  version: number
  createdAt: string
  updatedAt: string
  author: string | null
}
export function reminder(c: CoverageInput) {
  if (['started', 'closed'].includes(c.state)) return ''
  if (c.review) return c.review
  if (c.sent && c.state === 'sent') return at(c.sent).plus({ days: 15 }).toISODate()!
  if (c.decision && c.state === 'approved') return at(c.decision).plus({ months: 6 }).toISODate()!
  return ''
}
