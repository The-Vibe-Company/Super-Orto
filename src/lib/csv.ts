import Papa from 'papaparse'
import {
  stages,
  stagesKeys,
  plain,
  appliances,
  profileSchema,
  type Profile,
} from '../../shared/models.ts'
import { importMaximum, patientIndex, sourceRefSchema, type PatientKey } from '../../shared/transfer.ts'

import { columns, csv } from '../../shared/tabular.ts'
export { columns, keys, csv, exportProfiles, type ExportProfile } from '../../shared/tabular.ts'
export const profileColumns = { ...columns, sourceRef: 'Référence d’origine' }
export type ProfileKey = keyof typeof profileColumns
export type Grid<K extends string> = { header: string[]; rows: string[][]; mapping: (K | '')[] }
export type Parsed = Grid<ProfileKey>
export function sampleCsv() {
  return csv([
    [
      'Référence d’origine',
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
      'AZ-120',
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
    ['AZ-121', 'Jules', 'Fictif', '02/09/2013', '', '', 'Lille', 'Premier bilan', '', ''],
  ])
}
const aliases: Partial<Record<ProfileKey, string[]>> = {
  sourceRef: [
    'ancien numéro',
    'ancien n°',
    'référence source',
    'identifiant patient',
    'id patient',
    'numéro de dossier',
    'dossier',
    'code patient',
    'numéro patient',
    'n° patient',
  ],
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
export const normalize = (value: string) => plain(value).replace(/[^a-z0-9]/g, '')
export function readGrid<K extends string>(
  text: string,
  labels: Record<K, string>,
  aliases: Partial<Record<K, string[]>>,
): Grid<K> {
  const keys = Object.keys(labels) as K[]
  if (text.includes('\0')) throw new Error('Choisissez un CSV UTF-8 ou Windows-1252.')
  const result = Papa.parse<string[]>(text.replace(/^\ufeff/, ''), {
    skipEmptyLines: 'greedy',
    delimitersToGuess: [';', ',', '\t'],
    preview: importMaximum + 2,
  })
  const [header, ...rows] = result.data
  if (rows.length > importMaximum || result.meta.truncated)
    throw new Error('Choisissez un fichier de ' + importMaximum + ' lignes maximum.')
  if (!header || header.length < 2 || !rows.length || result.errors.length || header.length > 80)
    throw new Error(
      'Format non reconnu. Vérifiez la ligne d’en-tête et le séparateur (point-virgule, virgule ou tabulation).',
    )
  const used = new Set<K>()
  const mapping = header.map((h) => {
    const match = keys.find(
      (k) =>
        !used.has(k) &&
        [k, labels[k], ...(aliases[k] || [])].some((label) => normalize(label) === normalize(h)),
    )
    if (match) used.add(match)
    return match ?? ''
  })
  return { header: header.map((s) => s.trim().slice(0, 120)), rows, mapping }
}
export function parseSheet(text: string): Parsed {
  const sheet = readGrid(text, profileColumns, aliases)
  if (!sheet.mapping.includes('sourceRef')) {
    const i = sheet.header.findIndex((h) => ['ndedossier', 'ndossier'].includes(normalize(h)))
    if (i >= 0) sheet.mapping[i] = 'sourceRef'
  }
  return sheet
}
export function normalizeDate(value: string) {
  const parts = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value)
  return parts ? parts[3] + '-' + parts[2].padStart(2, '0') + '-' + parts[1].padStart(2, '0') : value
}
export function cellText(v: string) {
  return v.trim().replace(/^'(?=[=+@-])/, '')
}
function normalizeValue(key: keyof Profile, v: string) {
  const value = cellText(v)
  if (!value) return undefined
  if (['birthDate', 'startDate', 'endDate', 'nextCheck'].includes(key)) return normalizeDate(value)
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
  const taken = new Set(existing.map((p) => p.sourceRef).filter(Boolean))
  const refIndex = sheet.mapping.indexOf('sourceRef')
  const sources = sheet.rows.map((row) => sourceRefSchema.safeParse(row[refIndex] ?? ''))
  const freq = new Map<string, number>()
  for (const s of sources) if (s.success && s.data) freq.set(s.data, (freq.get(s.data) ?? 0) + 1)
  const items = sheet.rows.map((row, i) => {
    const fields = Object.fromEntries(
      sheet.mapping.flatMap((k, j) =>
        k && k !== 'sourceRef' ? [[k, normalizeValue(k, row[j] ?? '')]] : [],
      ),
    )
    const name = String(fields.firstName ?? '') + ' ' + String(fields.lastName ?? '')
    const result = profileSchema.safeParse(fields)
    const source = sources[i]
    const sourceRef = source.data ?? ''
    const item = {
      line: i + 2,
      name,
      error: '',
      profile: null as Profile | null,
      sourceRef,
      detail: [sourceRef, fields.birthDate].filter(Boolean).join(' · '),
    }
    if (row.length !== sheet.header.length) item.error = 'Nombre de colonnes différent de l’en-tête'
    else if (!source.success)
      item.error =
        'Référence invalide · 64 caractères au maximum, lettres, chiffres et séparateurs simples'
    else if (sourceRef && taken.has(sourceRef))
      item.error = 'Cette référence existe déjà dans le cabinet'
    else if (sourceRef && (freq.get(sourceRef) ?? 0) > 1)
      item.error = 'Référence utilisée plusieurs fois dans ce fichier'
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
    references: items.filter((i) => i.profile).map((i) => i.sourceRef),
    profiles: items.flatMap((i) => (i.profile ? [i.profile] : [])),
    problems: items.filter((i) => i.error),
  }
}
