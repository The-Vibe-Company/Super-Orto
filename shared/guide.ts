import type { PatientSummary } from './models.ts'

export const guestHours = 2

// These are the only destinations offered at the entrance to a temporary practice.
export const topics = [
  { slug: 'journee', label: 'Ma journée', group: 'Au quotidien', path: 'aujourdhui' },
  { slug: 'agenda', label: 'Agenda', group: 'Au quotidien', path: 'agenda?vue=jour' },
  { slug: 'disponibilites', label: 'Disponibilités', group: 'Au quotidien', path: 'disponibilites' },
  { slug: 'passages', label: 'Passages', group: 'Au quotidien', path: 'passages?exemple=1' },
  { slug: 'accueil', label: 'Salle d’attente', group: 'Au quotidien', path: 'accueil' },
  { slug: 'departs', label: 'Départs', group: 'Au quotidien', path: 'departs' },
  { slug: 'equipe', label: 'Tâches', group: 'Au quotidien', path: 'taches' },
  { slug: 'dossier', label: 'Dossier patient', group: 'Au fauteuil', path: 'patients/:example' },
  {
    slug: 'parcours',
    label: 'Traitement',
    group: 'Au fauteuil',
    path: 'patients/:example?onglet=parcours',
  },
  {
    slug: 'imagerie',
    label: 'Photos et 3D',
    group: 'Au fauteuil',
    path: 'patients/:example?onglet=documents&vue=3d',
  },
  {
    slug: 'schema',
    label: 'Schéma 3D',
    group: 'Au fauteuil',
    path: 'patients/:example?onglet=schema&vue=3d',
  },
  {
    slug: 'chronologie',
    label: 'Chronologie',
    group: 'Au fauteuil',
    path: 'patients/:example?onglet=historique',
  },
  {
    slug: 'consultation',
    label: 'Consultation',
    group: 'Au fauteuil',
    path: 'patients/:example?vue=presentation',
  },
  { slug: 'familles', label: 'Familles', group: 'Au fauteuil', path: 'familles?vue=homes' },
  { slug: 'couleurs', label: 'Couleurs', group: 'Au fauteuil', path: 'familles?vue=couleurs&exemple=1' },
  { slug: 'finances', label: 'Finances', group: 'Gestion', path: 'finances' },
  { slug: 'atelier', label: 'Laboratoire', group: 'Gestion', path: 'laboratoire' },
  { slug: 'stock', label: 'Stock', group: 'Gestion', path: 'stock' },
  { slug: 'reprise', label: 'Reprise', group: 'Gestion', path: 'reprise?vue=files&exemple=1' },
  { slug: 'bilan', label: 'Activité', group: 'Gestion', path: 'activite' },
] as const
export type Topic = (typeof topics)[number]
export const findTopic = (slug?: string | null) => topics.find((t) => t.slug === slug)
export function guidePath(topic: Topic, patients: PatientSummary[] = []) {
  const example = patients.find((p) => p.isExample && !p.archivedAt && p.firstName === 'Louise')
  if (topic.path.includes(':example') && !example) return '/app/patients'
  return '/app/' + topic.path.replace(':example', example?.id ?? '')
}
