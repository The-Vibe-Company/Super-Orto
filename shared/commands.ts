import { at, today } from './dates.ts'
import { plain, type PatientSummary } from './models.ts'
import type { Slot } from './planning.ts'
import { builtIn, reasonFor, reasonWords, type Reason } from './reasons.ts'

const days = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
const months = [
  'janvier',
  'fevrier',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'aout',
  'septembre',
  'octobre',
  'novembre',
  'decembre',
]
const normalize = (text: string) => plain(text).replace(/[’']/g, ' ').replace(/\s+/g, ' ')
const kinds: [RegExp, Slot['kind']][] = [
  [/\b(premier (?:bilan|rendez.vous)|bilan|premiere visite)\b/, 'Premier bilan'],
  [/\bcontroles?\b/, 'Contrôle'],
  [/\bdepose\b/, 'Dépose'],
  [/\b(pose|bagues?)\b/, 'Pose de bagues'],
  [/\baligneurs?\b/, 'Aligneurs'],
  [/\bcontention\b/, 'Contention'],
  [/\bempreintes?\b/, 'Empreintes'],
  [/\burgences?\b/, 'Urgence'],
  [/\bconsultations?\b/, 'Consultation'],
  [/\b(bloquer|blocage|indisponibilite)\b/, 'Indisponibilité'],
]
const sections: [RegExp, string][] = [
  [/\b(presenter|presentation)\b/, 'presentation'],
  [/\b(schema(?: dentaire)?|dents?|dentition|dentaire|odontogramme)\b/, 'schema'],
  [/\b(3d|stl|modele 3d)\b/, '3d'],
  [/\b(documents?|photos?|fichiers?|radio(?:graphie)?s?|imagerie)\b/, 'documents'],
  [/\b(courriers?|lettre?s?)\b/, 'courriers'],
  [/\b(traitements?|parcours|etapes?|aligneurs?)\b/, 'parcours'],
  [/\b(notes?|observations?)\b/, 'notes'],
  [/\b(accords?|dap)\b/, 'accords'],
  [/\b(devis|finances?|echeances?|factures?|paiements?|reglements?|solde)\b/, 'finances'],
  [/\b(familles?|parents?|questionnaires?)\b/, 'famille'],
  [/\b(labo|laboratoire)\b/, 'laboratoire'],
  [/\b(historique|histoire|chronologie|fil du dossier)\b/, 'historique'],
  [/\b(taches?|rappels?)\b/, 'taches'],
  [/\b(fiche|dossier|coordonnees|telephone|adresse)\b/, 'dossier'],
]
export function timing(text: string, base = today()) {
  const source = normalize(text)
  const ref = at(base)
  let day: string | undefined
  let issue = ''
  function setDate(d: number, m: number, y?: number) {
    let value = ref.set({ day: d, month: m, year: y ?? ref.year })
    if (!y && value.isValid && value < ref) value = ref.set({ day: d, month: m, year: ref.year + 1 })
    if (!value.isValid || value.day !== d || value.month !== m || value.year < 1900 || value.year > 2100)
      issue = 'Cette date n’existe pas. Essayez le format jour/mois/année.'
    else day = value.toISODate()!
  }
  const iso = source.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/)
  const regional = source.match(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/)
  const written = source.match(
    /\b(\d{1,2})(?:er)? (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)(?: (\d{4}))?\b/,
  )
  const relative = source.match(/\bdans (\d{1,3}) (jour|semaine)s?\b/)
  const weekday = source.match(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/)
  if (iso) setDate(+iso[3], +iso[2], +iso[1])
  else if (regional)
    setDate(
      +regional[1],
      +regional[2],
      regional[3] ? (regional[3].length === 2 ? 2000 : 0) + +regional[3] : undefined,
    )
  else if (written)
    setDate(+written[1], months.indexOf(written[2]) + 1, written[3] ? +written[3] : undefined)
  else if (relative)
    day = ref.plus({ days: +relative[1] * (relative[2] === 'semaine' ? 7 : 1) }).toISODate()!
  else if (/\bapres[ -]demain\b/.test(source)) day = ref.plus({ days: 2 }).toISODate()!
  else if (/\bdemain\b/.test(source)) day = ref.plus({ days: 1 }).toISODate()!
  else if (/\bhier\b/.test(source)) day = ref.minus({ days: 1 }).toISODate()!
  else if (/\baujourd ?hui\b/.test(source)) day = base
  else if (weekday) {
    const target = days.indexOf(weekday[1]) + 1
    const diff = target - ref.weekday
    const offset = source.includes('semaine prochaine') ? diff + 7 : (diff + 7) % 7 || 7
    day = ref.plus({ days: offset }).toISODate()!
  } else if (source.includes('semaine prochaine'))
    day = ref.plus({ weeks: 1 }).startOf('week').toISODate()!
  if (day && weekday && at(day).weekday !== days.indexOf(weekday[1]) + 1)
    issue = 'La date et le jour de semaine ne correspondent pas.'
  const time =
    source.match(/\b(\d{1,2})\s*(?:h(?:eures?)?|:)\s*(\d{1,2})?(?=\s|$|[.,?!])/) ??
    source.match(/\ba (\d{1,2})(?=\s|$|[.,?!])(?![/.]\d|\s*min)/)
  const minute = time ? Number(time[1]) * 60 + Number(time[2] || 0) : undefined
  if (time && (Number(time[1]) < 6 || Number(time[1]) > 21 || Number(time[2] || 0) > 59))
    issue = 'Précisez une heure comprise entre 6 h et 22 h.'
  const lengthMatch = source.match(/\b(\d{1,3})\s*(?:min(?:ute)?s?|mn)\b/)
  const duration = lengthMatch ? Number(lengthMatch[1]) : undefined
  if (duration !== undefined && (duration < 10 || duration > 240))
    issue = 'Choisissez une durée de 10 à 240 minutes.'
  const resource = source.match(/\b(?:fauteuil|f)\s*(\d{1,2})\b/)
  return { day, issue, minute, duration, chair: resource ? Number(resource[1]) : undefined }
}

const ignored = new Set(
  (
    'a aupres ce cet cette d dans de des du en et la le les l me moi mon ma un une pour par au aux sur aupres apres avant vers entre prochain prochaine prochaines prochains matin soir apres-midi midi semaine semaines jours jour aujourd hui hier demain heures heure h min minutes mn er ' +
    'est sont se passe comment quand cherche voir trouve trouver cherche chercher ouvre ouvrir montre afficher mes quel quelle quand numero suivi patient patiente faire programmer planifier prevoir booker prendre organiser reserver creer fixer nouveau nouvelle ajouter preparer faire ecrire rediger appeler contacter rappeler relancer rappel tache attente liste mettre rdv rendez vous seance planning agenda calendrier rendezvous creneau creneaux disponibilite disponibilites disponible disponibles dispo dispos place places libres libre fauteuil f pendant dans plutot apres ecole pose controle controles consultation bagues bague bilan premier premiere visite depose aligneurs aligneur contention empreinte empreintes urgence indisponibilite blocage bloquer avancer deplacer annuler modifier reporter prochain prochainement soir SMS'.toLowerCase()
  ).split(' '),
)
// Remove the matched practice label before looking for a time, patient or
// section. "Photos 3D" or "Suivi 30 min" can be labels in their own right.
function matchReason(source: string, motifs: Reason[]) {
  if (!motifs.length) return
  const tokens = [...source.matchAll(/[\p{L}\p{N}]+/gu)]
  const custom = motifs
    .filter((r) => !r.hidden && !builtIn(r.name))
    .map((r) => ({ name: r.name, words: reasonWords(r.name).split(' ') }))
    .sort((a, b) => b.words.length - a.words.length)
  for (const entry of custom) {
    const start = tokens.findIndex((_, i) => entry.words.every((w, j) => tokens[i + j]?.[0] === w))
    if (start < 0) continue
    const end = tokens[start + entry.words.length - 1]
    const rest = (
      source.slice(0, tokens[start].index) +
      ' ' +
      source.slice(end.index + end[0].length)
    ).trim()
    // A single, ambiguous word such as "Photos" should still open the
    // relevant record tab unless the user specifically asks for a slot.
    if (
      !/\b(rdv|rendez[ -]?vous|seance|planifier|programmer|reserver|fixer|prendre|creneaux?|disponibilites?|dispos?|liste d attente)\b/.test(
        rest,
      ) &&
      !/\b\d{1,2}\s*(?:h|:)/.test(rest)
    )
      continue
    return { name: entry.name, rest }
  }
}
export function parseCommand(text: string, base = today(), motifs: Reason[] = []) {
  const full = normalize(text)
  const custom = matchReason(full, motifs)
  const input = custom?.rest ?? full
  const { day, minute, duration, chair, issue } = timing(input, base)
  const kindMatch = custom?.name ?? kinds.find(([pattern]) => pattern.test(input))?.[1]
  const kind = kindMatch ?? (/\bliste d attente\b/.test(input) ? 'Contrôle' : 'Consultation')
  const sectionMatch = sections.find(([re]) => re.test(input))
  const section = sectionMatch?.[1]
  const booking = /\b(rdv|rendez[ -]?vous|seance|planifier|programmer|reserver|fixer|prendre)\b/.test(
    input,
  )
  const ask =
    /\b(quand|prochains?|quelle heure|deplacer|reporter|annuler|modifier|voir|montre|afficher)\b/.test(
      input,
    )
  const task =
    /\b(rappeler|appeler|contacter|relancer|rappel|liste d attente|nouvelle tache|creer une tache)\b/.test(
      input,
    )
  const slots = /\b(creneaux?|disponibilites?|places? libres?|dispos?|libres?)\b/.test(input)
  const calendar = /\b(planning|agenda|calendrier)\b/.test(input)
  const create = /\b(creer|preparer|ecrire|rediger|nouveau|nouvelle|faire|ajouter)\b/.test(input)
  const changing = /\b(annuler|deplacer|reporter|modifier|avancer)\b/.test(input)
  const action =
    changing && booking
      ? 'lookup'
      : task
        ? 'task'
        : section === 'courriers' && create
          ? 'letter'
          : section === 'finances' && create && /\bdevis\b/.test(input)
            ? 'quote'
            : slots
              ? 'slots'
              : calendar && !kindMatch
                ? 'agenda'
                : (booking || kindMatch) && ask && minute === undefined && !day
                  ? 'lookup'
                  : (booking || kindMatch || (!!day && minute !== undefined)) &&
                      !(section && ask && !booking)
                    ? 'book'
                    : section
                      ? 'section'
                      : day
                        ? 'agenda'
                        : ''
  const length = duration ?? reasonFor({ motifs }, kind).length
  const error =
    issue ||
    (minute !== undefined && minute + length > 1320
      ? 'La séance doit se terminer à 22 h au plus tard.'
      : '')
  return {
    input,
    action,
    section,
    kind,
    day,
    minute,
    length,
    chair,
    error,
    afternoon: /\b(apres[ -]midi|soir)\b/.test(input),
    afterSchool: /\b(apres l ecole|fin de journee)\b/.test(input),
    morning: /\bmatin\b/.test(input),
    waiting: /\bliste d attente\b/.test(input),
  }
}

const words = (s: string) =>
  normalize(s)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
export function commandPatients(text: string, patients: PatientSummary[]) {
  const input = normalize(text)
  const id = input.match(/\bp-0*(\d{1,9})\b/)
  if (id) return patients.filter((p) => p.number === Number(id[1]))
  let remaining = input.replace(/\b\d+(?:h\d*|min|mn|er)|\bf\d+\b/g, ' ')
  for (const [re] of sections) remaining = remaining.replace(re, ' ')
  const tokens = words(remaining).filter(
    (w) =>
      w.length >= 2 && !ignored.has(w) && !days.includes(w) && !months.includes(w) && !/^\d+$/.test(w),
  )
  if (!tokens.length) return []
  const matches = patients.flatMap((person) => {
    const names = words(person.firstName + ' ' + person.lastName)
    if (!tokens.every((w) => names.some((n) => n === w || (w.length >= 3 && n.startsWith(w))))) return []
    const score = tokens.reduce((s, w) => s + (names.includes(w) ? 2 : 1), 0)
    return [{ score, person }]
  })
  const best = matches.reduce((v, m) => Math.max(v, m.score), 0)
  return matches
    .filter((m) => m.score === best)
    .map((m) => m.person)
    .slice(0, 7)
}
