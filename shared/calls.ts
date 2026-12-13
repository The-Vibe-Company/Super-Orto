import { z } from 'zod'
import { idSchema } from './models.ts'
import { at, today } from './dates.ts'
export const claimMinutes = 10
export const outcomes = {
  reached: 'Contact établi',
  unanswered: 'Sans réponse',
  voicemail: 'Message laissé',
  callback: 'Rappel demandé',
  incorrect: 'Numéro à corriger',
  resume: 'Relance réactivée',
} as const
export const targets = {
  patient: 'Patient',
  guardian: 'Responsable',
  other: 'Autre contact',
  none: 'Équipe',
} as const
export type Outcome = keyof typeof outcomes
export type CallTarget = keyof typeof targets
export const claimSchema = z.object({ previous: idSchema.nullable() }).strict()
export const callSchema = claimSchema
  .extend({
    outcome: z.enum(Object.keys(outcomes) as Outcome[]),
    target: z.enum(Object.keys(targets) as CallTarget[]),
    memo: z.string().trim().max(600).default(''),
    resumeOn: z.iso
      .date()
      .nullable()
      .refine(
        (value) => !value || (value > today() && value <= at(today()).plus({ years: 1 }).toISODate()!),
        { message: 'Choisissez une date entre demain et dans un an.' },
      ),
  })
  .strict()
  .refine((c) => (c.outcome === 'resume' ? c.target === 'none' && !c.resumeOn : c.target !== 'none'), {
    message: 'Vérifiez le contact et le résultat.',
  })
  .refine((c) => c.outcome !== 'callback' || !!c.resumeOn, {
    message: 'Indiquez à quel moment rappeler.',
  })
export type CallEvent = Omit<z.output<typeof callSchema>, 'previous'> & {
  id: string
  patientId: string
  author: string | null
  createdAt: string
}
export type CallClaim = { patientId: string; userId: string; expiresAt: string }
export type LastCall = Pick<CallEvent, 'id' | 'createdAt' | 'outcome' | 'resumeOn'>
