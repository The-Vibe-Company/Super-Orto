import { z } from 'zod'
import { idSchema, plain, type EntityVersion } from './models.ts'
export const fieldKinds = {
  text: 'Texte court',
  yesno: 'Oui ou non',
  single: 'Un choix',
  multiple: 'Plusieurs choix',
  date: 'Date',
} as const
const kinds = Object.keys(fieldKinds) as (keyof typeof fieldKinds)[]
export const controlSchema = z
  .object({
    label: z.string().trim().min(1).max(180),
    kind: z.enum(kinds),
    required: z.boolean(),
    options: z.array(z.string().trim().min(1).max(80)).max(8),
  })
  .strict()
  .refine(
    (c) =>
      c.kind === 'single' || c.kind === 'multiple'
        ? c.options.length >= 2 && new Set(c.options.map(plain)).size === c.options.length
        : !c.options.length,
    { message: 'Chaque liste doit proposer de 2 à 8 réponses différentes.' },
  )
export const formSchema = z
  .object({
    title: z.string().trim().min(1).max(90),
    description: z.string().trim().max(450).default(''),
    clinical: z.boolean(),
    fields: z.array(controlSchema).min(1).max(12),
  })
  .strict()
export type Question = z.output<typeof controlSchema>
export type FormSpec = z.output<typeof formSchema>
export type FormTemplate = EntityVersion & { spec: FormSpec }
export const examples: FormTemplate[] = [
  {
    id: 'welcome',
    version: 1,
    spec: {
      title: 'Préparer ma première visite',
      clinical: false,
      description: 'Quelques questions pratiques pour organiser votre accueil au cabinet.',
      fields: [
        {
          kind: 'single',
          label: 'Comment avez-vous connu le cabinet ?',
          required: true,
          options: ['Un professionnel de santé', 'Un proche', 'Internet', 'Autre'],
        },
        {
          kind: 'multiple',
          label: 'Quelles plages horaires vous conviennent ?',
          required: true,
          options: ['Matin', 'Midi', 'Après-midi', 'Après 16 h', 'À préciser ensemble'],
        },
        {
          kind: 'yesno',
          label: 'Souhaitez-vous que le secrétariat vous rappelle ?',
          options: [],
          required: true,
        },
        { kind: 'text', label: 'Une précision sur votre accueil ?', required: false, options: [] },
      ],
    },
  },
  {
    id: 'followup',
    version: 1,
    spec: {
      title: 'Préparer mon contrôle',
      clinical: true,
      description:
        'Vos réponses seront relues par un praticien. Ce formulaire de démonstration ne permet pas de gérer une urgence.',
      fields: [
        {
          kind: 'single',
          label: 'Quel point aimeriez-vous aborder en premier ?',
          required: true,
          options: ['Mon confort', 'Mon appareil', 'Les prochaines étapes', 'Autre'],
        },
        {
          kind: 'yesno',
          label: 'Avez-vous rencontré une difficulté depuis votre dernière visite ?',
          required: true,
          options: [],
        },
        {
          kind: 'text',
          label: 'Qu’aimeriez-vous expliquer au praticien ?',
          required: false,
          options: [],
        },
        {
          kind: 'text',
          label: 'Quelles questions souhaitez-vous poser pendant la séance ?',
          required: false,
          options: [],
        },
      ],
    },
  },
  {
    id: 'history',
    version: 1,
    spec: {
      title: 'Informations pour le praticien',
      clinical: true,
      description:
        'Réponses fictives pour préparer l’entretien au cabinet. Le praticien vérifiera les informations avec vous.',
      fields: [
        {
          kind: 'yesno',
          label: 'Y a-t-il des allergies à signaler au praticien ?',
          required: true,
          options: [],
        },
        {
          kind: 'yesno',
          label: 'Y a-t-il un traitement en cours à évoquer ?',
          required: true,
          options: [],
        },
        {
          kind: 'yesno',
          label: 'Avez-vous déjà eu un traitement orthodontique ?',
          required: true,
          options: [],
        },
        {
          kind: 'text',
          label: 'Quelles précisions souhaitez-vous apporter ?',
          required: false,
          options: [],
        },
      ],
    },
  },
]
export const issueSchema = z
  .object({
    patientId: idSchema,
    templateId: z.union([idSchema, z.enum(['welcome', 'followup', 'history'])]),
    templateVersion: z.number().int().positive(),
    days: z.union([z.literal(1), z.literal(7), z.literal(30)]),
    linkId: idSchema.nullable(),
  })
  .strict()
export const answersSchema = z
  .array(z.array(z.string().trim().max(500)).max(8))
  .min(1)
  .max(12)
export type Answers = z.output<typeof answersSchema>
export const choicesFor = (question: Question) =>
  question.kind === 'yesno' ? ['Oui', 'Non', 'À préciser au cabinet'] : question.options
export function invalidAnswer(q: Question, answer: string[] | undefined) {
  if (!answer) return true
  if (!answer.length) return q.required
  if (answer.some((a) => !a || a.length > 500 || a !== a.trim())) return true
  if (q.kind !== 'multiple' && answer.length !== 1) return true
  if (q.kind === 'date')
    return (
      !z.iso.date().safeParse(answer[0]).success || answer[0] < '1900-01-01' || answer[0] > '2100-12-31'
    )
  if (q.kind === 'text') return false
  return new Set(answer).size !== answer.length || !answer.every((a) => choicesFor(q).includes(a))
}
export function accepts(spec: FormSpec, answers: Answers) {
  return (
    answers.length === spec.fields.length &&
    spec.fields.every((q, i) => !invalidAnswer(q, answers[i])) &&
    answers.some((a) => a.length > 0)
  )
}
export const formStates = {
  pending: 'À remplir',
  submitted: 'À relire',
  reviewed: 'Relu',
  cancelled: 'Retiré',
  expired: 'Expiré',
} as const
export type PublicForm = { id: string; spec: FormSpec; expiresAt: string }
export type FamilyForm = PublicForm & { ref: string }
export type FormRecord = PublicForm &
  EntityVersion & {
    patientId: string
    linkId: string | null
    status: keyof typeof formStates
    createdAt: string
    submittedAt: string | null
    reviewedAt: string | null
    answers: Answers | null
    reviewer: string | null
  }
