import Papa from 'papaparse'
import {
  stages,
  stagesKeys,
  plain,
  appliances,
  profileSchema,
  type Profile,
} from '../../shared/models.ts'
import { importMaximum, patientIndex, type PatientKey } from '../../shared/transfer.ts'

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
export type Mapping = (keyof Profile | '')[]
export type Parsed = { header: string[]; rows: string[][]; mapping: Mapping }
export type ExportProfile = { profile: Profile; number: number; archived: boolean }
export function csv(rows: (string | number)[][]) {
  return (
    '\ufeff' +
    Papa.unparse(rows, { delimiter: ';', newline: '\r\n', escapeFormulae: /^[\s\uFEFF]*[=+@\-\t\r]/ })
  )
}
export function exportProfiles(rows: ExportProfile[]) {
  return csv([
    ['N° de dossier', ...keys.map((k) => columns[k]), 'Archivé'],
    ...rows.map((r) => [
      r.number,
      ...keys.map((k) => (k === 'stage' ? stages[r.profile.stage] : r.profile[k])),
      r.archived ? 'Oui' : 'Non',
    ]),
  ])
}
export function sampleCsv() {
  return csv([
    [
      'Prénom',
      'Nom',
      'Naissance',
      'Téléphone',
      'E-mail',
      'Ville',
      'Statut',
      'Appareillage',
      'Responsable',
    ],
    [
      'Lila',
      'Démo',
      '13/07/2011',
      '00 00 00 00 00',
      'lila@example.com',
      'Paris',
      'En traitement',
      'Aligneurs',
      'Dominique Démo',
    ],
    ['Jules', 'Fictif', '02/09/2013', '', '', 'Lille', 'Premier bilan', '', ''],
  ])
}
const aliases: Partial<Record<keyof Profile, string[]>> = {
  firstName: ['prénom patient', 'prenom du patient'],
  lastName: ['nom de famille', 'nom patient', 'nom de naissance', 'nom du patient'],
  birthDate: ['naissance', 'date naissance', 'né le', 'ddn'],
  gender: ['sexe'],
  email: ['mail', 'courriel', 'adresse mail', 'adresse électronique', 'email patient'],
  phone: [
    'tel',
    'mobile',
    'téléphone mobile',
    'telephone portable',
    'portable',
    'tél. patient',
    'numéro de téléphone',
    'gsm',
  ],
  zip: ['cp'],
  city: ['commune'],
  guardianName: ['parent', 'représentant légal', 'nom du contact', 'contact', 'tuteur'],
  guardianPhone: ['tél parent', 'téléphone du parent', 'telephone contact'],
  guardianEmail: ['mail du contact', 'email parent', 'email contact'],
  relationship: ['lien'],
  referrer: ['adresseur', 'dentiste traitant', 'praticien adresseur'],
  comment: ['commentaire', 'commentaires'],
  stage: ['statut', 'suivi', 'état du suivi'],
  appliance: ['appareil'],
  nextCheck: ['prochain contrôle'],
}
const normalize = (value: string) => plain(value).replace(/[^a-z0-9]/g, '')
export function parseSheet(text: string): Parsed {
  if (text.includes('\0')) throw new Error('Choisissez un CSV UTF-8 ou Windows-1252.')
  const result = Papa.parse<string[]>(text.replace(/^\ufeff/, ''), {
    skipEmptyLines: 'greedy',
    delimitersToGuess: [';', ',', '\t'],
    preview: importMaximum + 2,
  })
  const [header, ...rows] = result.data
  if (rows.length > importMaximum || result.meta.truncated)
    throw new Error('Choisissez un fichier de ' + importMaximum + ' dossiers maximum.')
  if (!header || header.length < 2 || !rows.length || result.errors.length || header.length > 80)
    throw new Error(
      'Format non reconnu. Vérifiez la ligne d’en-tête et le séparateur (point-virgule, virgule ou tabulation).',
    )
  const used = new Set<keyof Profile>()
  const mapping: Mapping = header.map((h) => {
    const match = keys.find(
      (k) =>
        !used.has(k) &&
        [k, columns[k], ...(aliases[k] || [])].some((label) => normalize(label) === normalize(h)),
    )
    if (match) used.add(match)
    return match ?? ''
  })
  return { header: header.map((s) => s.trim().slice(0, 120)), rows, mapping }
}
function normalizeValue(key: keyof Profile, v: string) {
  const value = v.trim().replace(/^'(?=[=+@-])/, '')
  if (!value) return undefined
  if (['birthDate', 'startDate', 'endDate', 'nextCheck'].includes(key)) {
    const parts = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value)
    return parts ? parts[3] + '-' + parts[2].padStart(2, '0') + '-' + parts[1].padStart(2, '0') : value
  }
  if (key === 'gender')
    return (
      (
        {
          f: 'F',
          femme: 'F',
          feminin: 'F',
          m: 'M',
          h: 'M',
          homme: 'M',
          masculin: 'M',
          autre: 'X',
          x: 'X',
        } as Record<string, string>
      )[normalize(value)] ?? value
    )
  if (key === 'stage')
    return stagesKeys.find((k) => k === value || normalize(stages[k]) === normalize(value)) ?? value
  if (key === 'appliance') return appliances.find((k) => normalize(k) === normalize(value)) ?? value
  if (key === 'step' || key === 'total' || key === 'portrait')
    return /^\d+$/.test(value) ? Number(value) : NaN
  return value
}
export function reviewSheet(sheet: Parsed, existing: PatientKey[]) {
  const check = patientIndex(existing)
  const items = sheet.rows.map((row, i) => {
    const fields = Object.fromEntries(
      sheet.mapping.flatMap((k, j) => (k ? [[k, normalizeValue(k, row[j] ?? '')]] : [])),
    )
    const name = String(fields.firstName ?? '') + ' ' + String(fields.lastName ?? '')
    const result = profileSchema.safeParse(fields)
    const item = { line: i + 2, name, error: '', profile: null as Profile | null }
    if (row.length !== sheet.header.length) item.error = 'Nombre de colonnes différent de l’en-tête'
    else if (!result.success) {
      const issue = result.error.issues[0]
      item.error =
        issue.code === 'custom'
          ? issue.message
          : 'Champ à corriger · ' + (columns[issue.path[0] as keyof Profile] || 'format')
    } else if (!check(result.data)) item.error = 'Doublon possible (nom et date de naissance)'
    else item.profile = result.data
    return item
  })
  return {
    items,
    profiles: items.flatMap((i) => (i.profile ? [i.profile] : [])),
    problems: items.filter((i) => i.error),
  }
}
