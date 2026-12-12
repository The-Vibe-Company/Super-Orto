import { z } from 'zod'
import { versionSchema } from './models.ts'
export const steps = { open: 'Ouverture', close: 'Fermeture' } as const
export type Moment = keyof typeof steps
export const routineLinks = {
  none: ['Sans raccourci', ''],
  agenda: ['Agenda', '/app/agenda?vue=jour'],
  stock: ['Stock', '/app/stock?vue=low'],
  lab: ['Laboratoire', '/app/laboratoire?vue=check'],
  room: ['Salle d’attente', '/app/accueil'],
  tasks: ['Tâches', '/app/taches'],
  recalls: ['Patients à rappeler', '/app/taches?vue=recall'],
  coverage: ['Prise en charge', '/app/accords?vue=due'],
  finance: ['Échéances', '/app/finances?vue=dues'],
  cash: ['Caisse', '/app/finances?vue=cash'],
} as const
// Keys are a closed set of internal destinations, never external URLs.
export const targets = Object.keys(routineLinks) as (keyof typeof routineLinks)[]
const keySchema = z.union([z.uuid(), z.string().regex(/^[oc][1-5]$/)])
const task = z
  .object({
    key: keySchema,
    label: z.string().trim().min(1).max(130),
    moment: z.enum(['open', 'close']),
    target: z.enum(targets),
  })
  .strict()
export type RoutineItem = z.output<typeof task>
export const templateSchema = z
  .object({
    version: versionSchema,
    items: z.array(task).min(1).max(36),
  })
  .strict()
  .refine(({ items }) => new Set(items.map((i) => i.key)).size === items.length, {
    message: 'Deux étapes portent le même identifiant.',
  })
export const routineEditSchema = z
  .object({
    day: z.iso.date(),
    version: versionSchema,
    key: keySchema,
    previous: z.iso.datetime().nullable(),
    done: z.boolean(),
  })
  .strict()
export type RoutineDay = {
  day: string
  version: number
  items: RoutineItem[]
  checks: Record<string, { user: string; time: string }>
}
export const suggested: RoutineItem[] = [
  {
    key: 'o1',
    label: 'Revoir les rendez-vous et les changements du jour',
    moment: 'open',
    target: 'agenda',
  },
  {
    key: 'o2',
    label: 'Vérifier les livraisons attendues avant les séances',
    moment: 'open',
    target: 'lab',
  },
  { key: 'o3', label: 'Contrôler les fournitures et les salles', moment: 'open', target: 'stock' },
  { key: 'o4', label: 'Répartir les priorités avec l’équipe', moment: 'open', target: 'tasks' },
  { key: 'c1', label: 'Renseigner les présences et les absences', moment: 'close', target: 'agenda' },
  {
    key: 'c2',
    label: 'Organiser les rappels et les suites de soins',
    moment: 'close',
    target: 'recalls',
  },
  { key: 'c3', label: 'Revoir les demandes d’accord à suivre', moment: 'close', target: 'coverage' },
  { key: 'c4', label: 'Pointer les règlements et vérifier la caisse', moment: 'close', target: 'cash' },
  {
    key: 'c5',
    label: 'Préparer les consignes pour la prochaine ouverture',
    moment: 'close',
    target: 'tasks',
  },
]
