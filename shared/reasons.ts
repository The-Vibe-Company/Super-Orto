import { z } from 'zod'
import { passagesSchema, timingFits, splitTime } from './passages.ts'

// Appointment records keep their own label and duration. A catalogue change
// only supplies new defaults and a consistent tint for the whole practice.
export const visitKinds = {
  'Premier bilan': { length: 45, color: 'mint' },
  Contrôle: { length: 20, color: 'blue' },
  'Pose de bagues': { length: 60, color: 'lilac' },
  Dépose: { length: 40, color: 'lilac' },
  Aligneurs: { length: 30, color: 'apricot' },
  Contention: { length: 30, color: 'rose' },
  Empreintes: { length: 30, color: 'mint' },
  Urgence: { length: 15, color: 'coral' },
  Consultation: { length: 30, color: 'blue' },
  Indisponibilité: { length: 60, color: 'gray' },
} as const
export const kinds = Object.keys(visitKinds) as (keyof typeof visitKinds)[]
export const baseReasons = kinds.filter((k) => k !== 'Indisponibilité')
export const paints = {
  blue: 'Bleu',
  lilac: 'Lilas',
  mint: 'Menthe',
  apricot: 'Abricot',
  rose: 'Rose',
  coral: 'Corail',
  lagoon: 'Lagon',
  iris: 'Iris',
  pistachio: 'Pistache',
} as const
export type Paint = keyof typeof paints
export const reasonColors = Object.keys(paints) as Paint[]
export const customLimit = 60
export const reasonName = z
  .string()
  .trim()
  .min(2)
  .max(38)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} .()’'&+:/–-]*$/u, 'Utilisez un intitulé court, sur une ligne.')
  .refine(
    (n) => /\p{L}/u.test(n) && !n.includes('  '),
    'Précisez le nom du motif et enlevez les espaces en double.',
  )
export const reasonSchema = z
  .object({
    name: reasonName,
    length: z.number().int().min(10).max(240).multipleOf(5),
    color: z.enum(reasonColors),
    passages: passagesSchema.nullish(),
    hidden: z.boolean().default(false),
  })
  .strict()
  .refine(timingFits, 'Les passages doivent tenir dans la durée du rendez-vous.')
export type Reason = z.output<typeof reasonSchema>
type Preferences = { motifs?: Reason[] }
export const builtIn = (name: string): name is (typeof baseReasons)[number] =>
  name !== 'Indisponibilité' && Object.hasOwn(visitKinds, name)
export const reasonWords = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/œ/g, 'oe')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
export const reasonKey = (name: string) => reasonWords(name).replaceAll(' ', '')
export const catalogueSchema = z
  .array(reasonSchema)
  .max(customLimit + baseReasons.length)
  .superRefine((all, ctx) => {
    const seen = new Set<string>()
    const reserved = new Set(kinds.map(reasonKey))
    let count = 0
    for (const entry of all) {
      const key = reasonKey(entry.name)
      if (
        seen.has(key) ||
        !key ||
        (!builtIn(entry.name) && reserved.has(key)) ||
        entry.name === 'Indisponibilité'
      ) {
        ctx.addIssue({
          code: 'custom',
          message: 'Un motif porte déjà ce nom. Vérifiez aussi les motifs archivés.',
        })
      }
      if (!builtIn(entry.name)) count++
      else if (entry.hidden)
        ctx.addIssue({ code: 'custom', message: 'Les motifs de base doivent rester disponibles.' })
      seen.add(key)
    }
    if (count > customLimit)
      ctx.addIssue({ code: 'custom', message: 'Le catalogue contient déjà 60 motifs personnalisés.' })
  })
export function reasons({ motifs = [] }: Preferences): Reason[] {
  const changed = new Map(motifs.map((m) => [m.name, m]))
  const base = baseReasons.map(
    (name) => changed.get(name) ?? { name, ...visitKinds[name], hidden: false },
  )
  return [...base, ...motifs.filter((m) => !builtIn(m.name))]
}
export function reasonNames(prefs: Preferences, current?: string) {
  return reasons(prefs)
    .filter((r) => !r.hidden || r.name === current)
    .map((r) => r.name)
}
export function reasonFor({ motifs = [] }: Preferences, name: string) {
  return (
    motifs.find((m) => m.name === name) ??
    (Object.hasOwn(visitKinds, name)
      ? visitKinds[name as keyof typeof visitKinds]
      : visitKinds.Consultation)
  )
}
export function allowedReason({ motifs = [] }: Preferences, name: string, existing?: string) {
  return (
    builtIn(name) ||
    name === 'Indisponibilité' ||
    motifs.some((m) => m.name === name && (!m.hidden || m.name === existing))
  )
}
// A changed duration starts with a full reservation. Never stretch an existing
// pattern to fit a different interval or re-apply a new default to an old visit.
export function plannedPassages({ motifs }: Preferences, kind: string, length: number) {
  const item = motifs?.find((m) => m.name === kind && m.length === length)
  return item && splitTime(item) ? item.passages : undefined
}
// Only custom entries and changed defaults need storing.
export function updateCatalogue({ motifs = [] }: Preferences, next: Reason) {
  const rest = motifs.filter((m) => m.name !== next.name)
  if (
    builtIn(next.name) &&
    !next.hidden &&
    !splitTime(next) &&
    next.color === visitKinds[next.name].color &&
    next.length === visitKinds[next.name].length
  )
    return rest
  return motifs.some((r) => r.name === next.name)
    ? motifs.map((r) => (r.name === next.name ? next : r))
    : [...motifs, next]
}
