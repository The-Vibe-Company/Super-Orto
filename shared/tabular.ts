import Papa from 'papaparse'
import { stages, type Profile } from './models.ts'
export const columns = {
  firstName: 'Prénom',
  lastName: 'Nom',
  birthDate: 'Date de naissance',
  gender: 'Genre',
  email: 'E-mail',
  phone: 'Téléphone',
  address: 'Adresse',
  zip: 'Code postal',
  city: 'Ville',
  guardianName: 'Responsable',
  guardianPhone: 'Téléphone du contact',
  guardianEmail: 'E-mail du contact',
  relationship: 'Lien du contact',
  referrer: 'Correspondant',
  comment: 'Informations administratives',
  stage: 'Statut du suivi',
  appliance: 'Appareillage',
  startDate: 'Début du traitement',
  endDate: 'Fin prévue',
  nextCheck: 'Contrôle à prévoir',
  step: 'Étape actuelle',
  total: 'Nombre d’étapes',
  alert: 'Vigilance',
  goals: 'Objectifs',
  plan: 'Plan de traitement',
  portrait: 'Illustration du dossier',
} as const satisfies Record<keyof Profile, string>
export const keys = Object.keys(columns) as (keyof Profile)[]
export type ExportProfile = {
  profile: Profile
  number: number
  archived: boolean
  sourceRef?: string | null
}
export function csv(rows: (string | number)[][]) {
  return (
    '\ufeff' +
    // Keep signed French amounts numeric in spreadsheets. Only the exact decimal format is exempt.
    Papa.unparse(rows, {
      delimiter: ';',
      newline: '\r\n',
      escapeFormulae: /^(?!-\d{1,15},\d{2}$)[\s\uFEFF]*[=+@\-\t\r]/,
    })
  )
}
export function profileRows(rows: ExportProfile[]) {
  return [
    ['N° de dossier', 'Référence d’origine', ...keys.map((k) => columns[k]), 'Archivé'],
    ...rows.map((r) => [
      r.number,
      r.sourceRef ?? '',
      ...keys.map((k) => (k === 'stage' ? stages[r.profile.stage] : r.profile[k])),
      r.archived ? 'Oui' : 'Non',
    ]),
  ]
}
export function exportProfiles(rows: ExportProfile[]) {
  return csv(profileRows(rows))
}
