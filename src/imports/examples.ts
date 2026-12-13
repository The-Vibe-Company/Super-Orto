import { today } from '../../shared/dates.ts'
import { csv } from '../../shared/tabular.ts'
import { reference, type PatientSummary } from '../../shared/models.ts'

// The generated sample contains no patient names or other profile fields.
export function sampleIndex(patients: PatientSummary[]) {
  const active = patients.filter((p) => !p.archivedAt)
  const example = active.filter((p) => p.isExample)
  const original = (ref: string) => active.find((p) => p.sourceRef === ref)
  const first = original('AZ-120') ?? example[0] ?? active[0]
  const second =
    original('AZ-121') ??
    example.find((p) => p.id !== first?.id) ??
    active.find((p) => p.id !== first?.id) ??
    first
  const keys = (p: PatientSummary | undefined, fallback: string) =>
    p
      ? [p.sourceRef === fallback ? fallback : '', p.sourceRef === fallback ? '' : reference(p.number)]
      : [fallback, '']
  const a = keys(first, 'AZ-120'),
    b = keys(second, 'AZ-121')
  return csv([
    ['Référence d’origine', 'N° Super Orto', 'Fichier', 'Date', 'Catégorie', 'Titre'],
    [...a, 'arcade.stl', today(), 'Modèle', 'Arcade supérieure · exemple'],
    [...a, 'aligneur.webp', today(), 'Photo', 'Présentation du modèle'],
    [...b, 'accueil.pdf', today(), 'Administratif', 'Guide du premier rendez-vous'],
  ])
}
