import { z } from 'zod'
import {
  idSchema,
  optionalDate,
  patientName,
  reference,
  versionSchema,
  type EntityVersion,
  type PatientSummary,
} from './models.ts'
import { formatDay, today } from './dates.ts'
import type { Contact } from './directory.ts'

export const letterStates = {
  draft: 'Brouillon',
  ready: 'Validé',
  delivered: 'Remis',
  answered: 'Réponse reçue',
  void: 'Annulé',
} as const
export const tags = {
  patient: 'Patient',
  prenom: 'Prénom',
  naissance: 'Naissance',
  numero: 'N° de dossier',
  correspondant: 'Correspondant',
  cabinet: 'Cabinet',
  praticien: 'Praticien',
  date: 'Date',
  prochain_rdv: 'Prochain rendez-vous',
}
type Tag = keyof typeof tags
type Variables = {
  patient: PatientSummary
  contact: Contact
  clinic: string
  doctor: string
  day: string
  next: string
}
export function personalize(
  text: string,
  { patient: p, contact: c, clinic, doctor, day, next }: Variables,
) {
  const values: Record<Tag, string> = {
    patient: patientName(p),
    prenom: p.firstName,
    naissance: p.birthDate ? formatDay(p.birthDate) : '{{naissance}}',
    numero: reference(p.number),
    correspondant: c.name,
    cabinet: clinic,
    praticien: doctor,
    date: formatDay(day, 'd LLLL yyyy'),
    prochain_rdv: next || '{{prochain_rdv}}',
  }
  return text.replace(/\{\{([^{}]+)\}\}/g, (token, key: string) =>
    Object.hasOwn(values, key.trim()) ? values[key.trim() as Tag] : token,
  )
}
export const unresolved = (text: string) => text.includes('{{') || text.includes('}}')
export const letterTemplateSchema = z
  .object({
    name: z.string().trim().min(1).max(85),
    subject: z.string().trim().min(1).max(130),
    body: z.string().trim().min(1).max(8000),
  })
  .strict()
  .refine(
    (m) =>
      !unresolved(
        (m.subject + ' ' + m.body).replace(/\{\{([^{}]+)\}\}/g, (token, key: string) =>
          Object.hasOwn(tags, key.trim()) ? '' : token,
        ),
      ),
    { message: 'Un champ de fusion est inconnu. Insérez les champs proposés.' },
  )
export type TemplateInput = z.output<typeof letterTemplateSchema>
export type LetterTemplate = TemplateInput & EntityVersion
export const samples: TemplateInput[] = [
  {
    name: 'Remerciement',
    subject: 'Merci pour votre confiance',
    body: 'Bonjour {{correspondant}},\n\nJe vous remercie de m’avoir adressé {{patient}}. Je reste à votre disposition pour échanger sur son suivi.\n\nBien cordialement,',
  },
  {
    name: 'Point de suivi',
    subject: 'Suivi de {{patient}}',
    body: 'Bonjour {{correspondant}},\n\nJe vous écris au sujet du suivi de {{patient}} au sein du cabinet {{cabinet}}.\n\nLe prochain rendez-vous est prévu le {{prochain_rdv}}.\n\nJe reste à votre disposition pour toute précision.\n\nBien cordialement,',
  },
  {
    name: 'Demande de retour',
    subject: 'Demande de retour pour {{patient}}',
    body: 'Bonjour {{correspondant}},\n\nPourriez-vous reprendre contact avec moi au sujet de {{patient}} afin que nous puissions coordonner nos prochains rendez-vous ?\n\nMerci par avance pour votre retour.\n\nBien cordialement,',
  },
]
export const letterSchema = z
  .object({
    patientId: idSchema,
    contactId: idSchema,
    subject: z.string().trim().min(1).max(130),
    body: z.string().trim().min(1).max(12000),
    date: z.iso.date().refine((d) => d >= '1900-01-01' && d <= today()),
    replyBy: optionalDate,
  })
  .strict()
  .refine((v) => !v.replyBy || (v.replyBy >= v.date && v.replyBy <= '2100-12-31'), {
    message: 'L’échéance de réponse doit suivre la date du courrier.',
  })
  .refine((v) => !unresolved(v.subject + v.body), {
    message: 'Complétez les champs entre doubles accolades avant de continuer.',
  })
export const letterActionSchema = z
  .object({
    version: versionSchema,
    to: z.enum(['ready', 'delivered', 'answered', 'void']),
    reason: z.string().trim().max(250).default(''),
  })
  .strict()
  .refine((v) => v.to !== 'void' || !!v.reason, { message: 'Indiquez le motif de l’annulation.' })
export type LetterInput = z.output<typeof letterSchema>
export type LetterDetails = Omit<LetterInput, 'patientId' | 'contactId'> & {
  recipient: string
  identity: string
  clinicName: string
  address: string
  phone: string
  author: string
}
export type Letter = EntityVersion & {
  patientId: string
  contactId: string | null
  status: keyof typeof letterStates
  info: LetterDetails
  updatedAt: string
  approvedAt: string | null
  approvedBy: string | null
  replyDue?: string | null
  copyId?: string | null
  deliveredAt: string | null
  answeredAt: string | null
  voidReason: string | null
}
export type LetterOverview = Omit<Letter, 'info'> & { info: Omit<LetterDetails, 'body'> }
export const lateLetter = (l: LetterOverview, day = today()) =>
  !!dueDay(l) && dueDay(l) <= day && l.status === 'delivered'
export function allowedLetterAction(before: Letter['status'], after: Letter['status']) {
  if (after === 'void') return before !== 'void'
  return (
    (before === 'draft' && after === 'ready') ||
    (before === 'ready' && after === 'delivered') ||
    (before === 'delivered' && after === 'answered')
  )
}

export const letterChannels = [
  'Non précisé',
  'Remise en main propre',
  'Courrier postal',
  'Messagerie',
  'Téléphone',
  'Autre',
] as const
export const letterUpdates = {
  delivered: 'Remise',
  followup: 'Relance',
  answered: 'Réponse reçue',
} as const
export const letterEventSchema = z
  .object({
    version: versionSchema,
    kind: z.enum(['delivered', 'followup', 'answered']),
    on: z.iso.date().refine((day) => day >= '1900-01-01' && day <= today(), {
      message: 'Choisissez une date passée ou le jour même.',
    }),
    channel: z.enum(letterChannels),
    memo: z.string().trim().max(2000).default(''),
    document: z.object({ id: idSchema, version: versionSchema }).strict().nullable().default(null),
    replyBy: optionalDate,
  })
  .strict()
  .refine(
    (v) => !v.replyBy || (v.kind === 'followup' && v.replyBy > v.on && v.replyBy <= '2100-12-31'),
    { message: 'La prochaine échéance doit être postérieure à la relance.' },
  )
  .refine((v) => v.kind !== 'followup' || !!v.replyBy, { message: 'Précisez la prochaine échéance.' })
  .refine((v) => v.kind === 'answered' || !v.document, {
    message: 'Le document doit être associé à une réponse.',
  })
  .refine((v) => v.kind !== 'delivered' || v.channel !== 'Téléphone', {
    message: 'Indiquez le mode de remise du courrier.',
  })
export type LetterEventInput = z.output<typeof letterEventSchema>
export type LetterEvent = Omit<LetterEventInput, 'version' | 'document'> & {
  id: string
  actor: string | null
  createdAt: string
  fileId: string | null
  fileTitle: string | null
}
export const dueDay = (l: LetterOverview) => l.replyDue || l.info.replyBy

export const letterBatchMax = 30
export const letterBatchSchema = z
  .object({
    items: z
      .array(z.object({ id: idSchema, version: versionSchema }).strict())
      .min(1)
      .max(letterBatchMax),
    action: z.enum(['print', 'labels', 'deliver']),
    day: optionalDate,
    channel: z.enum(letterChannels).default('Non précisé'),
    confirmed: z.boolean().default(false),
  })
  .strict()
  .refine(({ items }) => new Set(items.map((l) => l.id)).size === items.length, {
    message: 'Choisissez chaque courrier une seule fois.',
  })
  .refine(
    ({ action, day, confirmed, channel }) =>
      action !== 'deliver' || (confirmed && !!day && day <= today() && channel !== 'Téléphone'),
    { message: 'Précisez la date et confirmez la remise effective des documents.' },
  )
export type LetterBatchAction = z.output<typeof letterBatchSchema>['action']
