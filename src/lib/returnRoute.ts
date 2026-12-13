import { helpQuery } from './helpRoute.ts'
import { stockTarget } from './stockRoute.ts'

type Rule = RegExp | string[] | ((value: string) => boolean)
type Entry = { label: string; fields?: Record<string, Rule> }
function day(value: string) {
  if (!/^(19\d\d|20\d\d|2100)-\d\d-\d\d$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}
// Only public navigation vocabulary can pass through the sign-in form.
// No free text, absolute URL, histories, person identifiers or draft state.
const modules: Record<string, Entry> = {
  agenda: {
    label: 'Agenda',
    fields: { vue: ['jour', 'semaine', 'mois', 'liste'], date: day, par: ['praticien'] },
  },
  disponibilites: { label: 'Disponibilités', fields: { date: day } },
  passages: { label: 'Passages du praticien', fields: { date: day, exemple: ['1'] } },
  horaires: { label: 'Horaires', fields: { vue: ['equipe'] } },
  accueil: { label: 'Salle d’attente', fields: { fauteuil: /^[1-6]$/ } },
  plan: {
    label: 'Cabinet en 3D',
    fields: { piece: ['reception', 'attente', 'soins', 'laboratoire'], heure: ['jour', 'soir'] },
  },
  briefing: { label: 'Briefing', fields: { date: day } },
  departs: { label: 'Départs', fields: { date: day } },
  liaison: { label: 'Cahier de liaison' },
  taches: {
    label: 'Tâches',
    fields: { vue: ['board', 'todo', 'recall', 'reminders', 'waiting', 'finished'] },
  },
  familles: {
    label: 'Familles',
    fields: { vue: ['pending', 'homes', 'links', 'forms', 'offers', 'history', 'couleurs'] },
  },
  'familles/premiere-visite': { label: 'Premières visites' },
  'correspondants/courriers': { label: 'Courriers' },
  correspondants: { label: 'Correspondants' },
  finances: {
    label: 'Finances',
    fields: {
      vue: ['quotes', 'bills', 'dues', 'late', 'accounts', 'cash', 'deposits', 'catalogue', 'treasury'],
    },
  },
  accords: { label: 'Prise en charge' },
  laboratoire: {
    label: 'Laboratoire',
    fields: { vue: ['open', 'check', 'closed', 'received', 'incoming', 'send'] },
  },
  stock: { label: 'Stock', fields: { vue: ['active', 'low', 'all', 'archived', 'counts', 'orders'] } },
  activite: { label: 'Activité' },
  patients: {
    label: 'Patients',
    fields: { vue: ['archives', 'parcours'], groupe: ['jour', 'sans-rdv', 'rappel'] },
  },
  reprise: { label: 'Reprise', fields: { vue: ['profiles', 'notes', 'visits', 'files'] } },
  parametres: {
    label: 'Paramètres',
    fields: { onglet: ['compte', 'cabinet', 'motifs', 'equipe', 'modeles', 'donnees', 'journal'] },
  },
  aide: { label: 'Aide' },
}
type Destination = { suffix: string; path: string; label?: string }
const home: Destination = { suffix: '', path: '/app' }

function build(name: string, params: URLSearchParams): Destination {
  if (!Object.hasOwn(modules, name)) return home
  const { label, fields } = modules[name]
  const clean = new URLSearchParams()
  for (const [key, allowed] of Object.entries(fields ?? {})) {
    const value = params.get(key)
    if (!value) continue
    if (
      typeof allowed === 'function'
        ? allowed(value)
        : Array.isArray(allowed)
          ? allowed.includes(value)
          : allowed.test(value)
    )
      clean.set(key, value)
  }
  const path = '/app/' + name + (clean.size ? '?' + clean : '')
  const suffix = '?rubrique=' + encodeURIComponent(name) + (clean.size ? '&' + clean : '')
  return { suffix, path, label }
}
function lotPage(params: URLSearchParams) {
  const lot = stockTarget(params)
  return lot ? { suffix: lot.query, path: '/app/stock' + lot.query, label: 'Stock' } : undefined
}
function helpPage(params: URLSearchParams) {
  const suffix = helpQuery(params)
  return suffix ? { suffix, path: '/app/aide' + suffix, label: 'Aide' } : undefined
}
export function signInFor(pathname: string, search: string) {
  const params = new URLSearchParams(search)
  const name = pathname.startsWith('/app/patients/')
    ? 'patients'
    : pathname.startsWith('/app/')
      ? pathname.slice(5).replace(/\/$/, '')
      : ''
  const special = name === 'stock' ? lotPage(params) : name === 'aide' ? helpPage(params) : undefined
  const target =
    special ?? build(name, pathname.startsWith('/app/patients/') ? new URLSearchParams() : params)
  return '/connexion' + target.suffix
}
export function returnRoute(params: URLSearchParams): Destination {
  const invitation = params.get('invitation')
  if (invitation && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(invitation))
    return { suffix: '?invitation=' + invitation, path: '/invitation/' + invitation }
  return lotPage(params) ?? helpPage(params) ?? build(params.get('rubrique') ?? '', params)
}
