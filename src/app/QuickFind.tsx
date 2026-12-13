import { DictationButton } from '../components/Dictation'
import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BookHeart,
  Box,
  CalendarCheck,
  CalendarPlus,
  ChevronRight,
  CircleHelp,
  Clock3,
  Route,
  ClipboardList,
  CreditCard,
  Database,
  FilePlus2,
  FileText,
  ListPlus,
  Mail,
  MessageSquare,
  Palette,
  Presentation,
  ReceiptText,
  Ticket,
  Search,
  Sparkles,
  UserPlus,
  UsersRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { commandPatients, parseCommand } from '../../shared/commands'
import { matchesPatient, patientName, plain, reference, type PatientSummary } from '../../shared/models'
import { formatDay, today } from '../../shared/dates'
import {
  currentMinute,
  isFree,
  isUpcoming,
  inOpeningHours,
  suggestSlots,
  timeText,
  type EventDraft,
  type Slot,
  type Visit,
} from '../../shared/planning'
import { Modal, Avatar } from '../components/Controls'
import { useWorkspace } from './context'
import { useVisits } from './usePlanning'
import { availableSections } from './PatientSections'
import { VisitForm, VisitDetails } from './Visits'
import { TaskForm } from './Tasks'
import { QuoteForm } from './QuoteForm'
import { LetterForm } from './LetterForm'
import '../styles/commands.css'

type Action =
  | { type: 'book'; draft: EventDraft }
  | { type: 'task'; draft: React.ComponentProps<typeof TaskForm>['draft'] }
  | { type: 'visit'; item: Visit }
  | { type: 'letter' | 'quote'; patientId?: string }
type Option = {
  icon: LucideIcon
  label: string
  detail?: string
  person?: PatientSummary
  group?: string
  go: () => void
}
type PageInfo = { label: string; icon: LucideIcon; to: string }
const identity = (p: PatientSummary) =>
  reference(p.number) +
  (p.birthDate ? ' · ' + formatDay(p.birthDate) : '') +
  (p.archivedAt ? ' · Archivé' : '')
const dateText = (day: string) => formatDay(day, 'ccc d LLL yyyy')
const dayLink = (day: string) => '/app/agenda?vue=jour&date=' + day
const patientLink = (id: string, section = 'dossier') =>
  '/app/patients/' + id + (section === 'dossier' ? '' : '?onglet=' + section)
const appointmentText = (v: Slot) =>
  dateText(v.day) + ' à ' + timeText(v.minute) + ' · ' + v.length + ' min · Fauteuil ' + v.chair

export function QuickFind({ navigation, onClose }: { navigation: PageInfo[]; onClose: () => void }) {
  const { patients, clinic, newPatient, identity: account } = useWorkspace()
  const { visits } = useVisits()
  const [text, change] = useState('')
  const [index, focus] = useState(0)
  const [picked, choose] = useState(false)
  const [action, open] = useState<Action>()
  const field = useRef<HTMLInputElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const pro = clinic.role !== 'assistant'
  const search = plain(text)
  const day = today()
  const token = parseCommand(text, day, clinic.settings.motifs)
  const found = patients
    .filter((p) => matchesPatient(p, search) && (!p.archivedAt || search))
    .slice(0, search ? 7 : 4)
  const matched = token.action ? commandPatients(token.input, patients) : []
  const active = matched.filter((p) => !p.archivedAt)
  const example = patients.find((p) => p.isExample && !p.archivedAt && p.firstName === 'Louise')
  const name = example ? 'Louise' : ''
  const examples = name
    ? [
        'Contrôle Louise mardi à 14 h',
        'Photos de Louise',
        ...(pro ? ['Présenter Louise'] : []),
        'Rappeler Louise demain',
        'Créneaux après l’école',
      ]
    : ['Planning demain', 'Places libres mardi', 'Liste d’attente', 'Caisse']
  function link(path: string) {
    return () => {
      onClose()
      navigate(path)
    }
  }
  const actions: Option[] = [
    {
      label: 'Nouveau patient',
      icon: UserPlus,
      go: () => {
        onClose()
        newPatient()
      },
    },
    { label: 'Nouveau rendez-vous', icon: CalendarPlus, go: () => open({ type: 'book', draft: {} }) },
    { label: 'Nouvelle tâche', icon: ListPlus, go: () => open({ type: 'task', draft: {} }) },
    ...(pro ? [{ label: 'Nouveau devis', icon: FilePlus2, go: () => open({ type: 'quote' }) }] : []),
    { label: 'Cabinet en 3D · Plan et fauteuils', icon: Box, go: link('/app/plan') },
    {
      label: 'Passages du praticien · Temps entre les fauteuils',
      icon: Route,
      go: link('/app/passages'),
    },
    { label: 'Briefing d’équipe · Préparer la journée', icon: ClipboardList, go: link('/app/briefing') },
    {
      label: 'Départs · Sortie du fauteuil et passage à l’accueil',
      icon: Ticket,
      go: link('/app/departs'),
    },
    { label: 'Centre d’aide · Guides et raccourcis', icon: CircleHelp, go: link('/app/aide') },
    { label: 'Cahier de liaison', icon: BookHeart, go: link('/app/liaison') },
    {
      label: 'Premières visites en ligne',
      icon: CalendarPlus,
      go: link('/app/familles/premiere-visite'),
    },
    { label: 'Liste d’attente', icon: Clock3, go: link('/app/taches?vue=waiting') },
    {
      label: 'Présences et absences de l’équipe',
      icon: UsersRound,
      go: link('/app/horaires?vue=equipe'),
    },
    { label: 'Horaires d’ouverture du cabinet', icon: Clock3, go: link('/app/horaires') },
    { label: 'Patients du jour', icon: UsersRound, go: link('/app/patients?groupe=jour') },
    { label: 'Questionnaires', icon: ClipboardList, go: link('/app/familles?vue=forms') },
    { label: 'Foyers et fratries', icon: MessageSquare, go: link('/app/familles?vue=homes') },
    { label: 'Liens famille', icon: MessageSquare, go: link('/app/familles?vue=links') },
    ...(pro
      ? [
          {
            label: 'Atelier des couleurs · palettes des élastiques',
            icon: Palette,
            go: link('/app/familles?vue=couleurs'),
          },
        ]
      : []),
    ...(pro
      ? [
          {
            label: 'Catalogue de modèles de devis',
            icon: ReceiptText,
            go: link('/app/finances?vue=catalogue'),
          },
        ]
      : []),
    {
      label: 'Comptes patients et relevés familiaux',
      icon: ReceiptText,
      go: link('/app/finances?vue=accounts'),
    },
    { label: 'Achats et livraisons fournisseurs', icon: ReceiptText, go: link('/app/stock?vue=orders') },
    { label: 'Comptages de stock', icon: ReceiptText, go: link('/app/stock?vue=counts') },
    { label: 'Factures et avoirs', icon: ReceiptText, go: link('/app/finances?vue=bills') },
    { label: 'Caisse', icon: Wallet, go: link('/app/finances?vue=cash') },
    { label: 'Échéances en retard', icon: ReceiptText, go: link('/app/finances?vue=late') },
    { label: 'Échéances', icon: CreditCard, go: link('/app/finances?vue=dues') },
    {
      label: 'Relances et confirmations des rendez-vous',
      icon: Clock3,
      go: link('/app/taches?vue=reminders'),
    },
    { label: 'Patients à rappeler', icon: UsersRound, go: link('/app/taches?vue=recall') },
    ...(pro
      ? [
          { label: 'Courriers', icon: Mail, go: link('/app/correspondants/courriers') },
          { label: 'Modèles de notes', icon: FileText, go: link('/app/parametres?onglet=modeles') },
        ]
      : []),
    ...(clinic.role === 'owner'
      ? [
          {
            label: 'Remises et rapprochements bancaires',
            icon: Wallet,
            go: link('/app/finances?vue=deposits'),
          },
          { label: 'Assistant de reprise · Import CSV', icon: Database, go: link('/app/reprise') },
          {
            label: 'Reprise des documents · ZIP, photos, PDF et modèles STL',
            icon: FileText,
            go: link('/app/reprise?vue=files'),
          },
          {
            label: 'Motifs, durées et couleurs de l’agenda',
            icon: CalendarPlus,
            go: link('/app/parametres?onglet=motifs'),
          },
          { label: 'Trésorerie', icon: Wallet, go: link('/app/finances?vue=treasury') },
          {
            label: 'Récupérer mes données · Export ZIP',
            icon: Database,
            go: link('/app/parametres?onglet=donnees'),
          },
          { label: 'Journal du cabinet', icon: Database, go: link('/app/parametres?onglet=journal') },
        ]
      : []),
    ...(!account.user.demoUntil
      ? [{ label: 'Mon équipe', icon: UsersRound, go: link('/app/parametres?onglet=equipe') }]
      : []),
    ...navigation.map((n) => ({ ...n, go: link(n.to) })),
  ]
  const choices: Option[] = []
  const suggest = (option: Option) => choices.push({ group: 'Suggestion', ...option })
  let hint = ''
  if (token.error && token.action) hint = token.error
  else if (token.action === 'agenda') {
    const date = token.day || day
    if (token.day)
      suggest({
        label: 'Ouvrir le planning',
        detail: dateText(date),
        icon: CalendarCheck,
        go: link(dayLink(date)),
      })
  } else if (token.action === 'lookup') {
    const ids = new Map(matched.map((p) => [p.id, p]))
    const next = visits
      .filter(
        (v) =>
          v.patientId && ids.has(v.patientId) && isUpcoming(v) && (!token.day || v.day === token.day),
      )
      .slice(0, 5)
    for (const v of next) {
      const patient = ids.get(v.patientId!)!
      suggest({
        label: patientName(patient) + ' · ' + v.kind,
        detail: appointmentText(v),
        icon: CalendarCheck,
        person: patient,
        go: () => open({ type: 'visit', item: v }),
      })
    }
    if (!next.length && matched.length) hint = 'Aucune prochaine séance trouvée pour cette recherche.'
  } else if (/^(dispos?|disponibilites?)$/.test(search)) {
    suggest({
      label: 'Disponibilités · Créneaux libres sur 7 jours',
      icon: CalendarCheck,
      go: link('/app/disponibilites'),
    })
  } else if (token.action === 'book' || token.action === 'slots') {
    const { chair, minute, length, kind } = token
    const block = kind === 'Indisponibilité'
    const candidates = block || !active.length ? [undefined] : active
    const requested = token.day ?? day
    if (chair !== undefined && (chair > clinic.settings.chairs || chair < 1)) {
      hint = 'Ce fauteuil ne figure pas dans les paramètres du cabinet.'
    } else if (requested < day) {
      hint = 'Cette date est passée. Vous pouvez consulter les séances de cette journée.'
      suggest({
        label: 'Ouvrir le planning',
        icon: CalendarCheck,
        detail: dateText(requested),
        go: link(dayLink(requested)),
      })
    } else
      for (const person of candidates) {
        const who = person ? ' · ' + patientName(person) : ''
        const slot: Slot = {
          patientId: person?.id ?? null,
          day: requested,
          minute: minute ?? clinic.settings.open * 60,
          length,
          kind,
          chair: chair ?? 1,
          practitionerId: null,
          remark: '',
        }
        let exact = false
        if (minute !== undefined && token.action === 'book') {
          const chairs = chair
            ? [chair]
            : Array.from({ length: clinic.settings.chairs }, (_, i) => i + 1)
          const available = chairs.find((n) => visits.every((v) => isFree({ ...slot, chair: n }, v)))
          if (available) slot.chair = available
          const elapsed = requested === day && minute < currentMinute()
          const inHours = inOpeningHours(slot, clinic.settings)
          exact = !!available && inHours && !elapsed
          suggest({
            label: kind + who,
            detail:
              appointmentText(slot) +
              (person && candidates.length > 1 ? ' · ' + identity(person) : '') +
              (exact
                ? ''
                : !available
                  ? ' · Conflit'
                  : elapsed
                    ? ' · Heure passée'
                    : ' · Hors horaires'),
            person,
            icon: CalendarPlus,
            go: () => open({ type: 'book', draft: slot }),
          })
        }
        if (!exact) {
          const suggestions = suggestSlots(slot, visits, clinic.settings, undefined, day, undefined, {
            oneChair: !!chair,
            limit: candidates.length === 1 ? 3 : 1,
            byDay: 2,
            earliest: minute ?? (token.afterSchool ? 16 * 60 : token.afternoon ? 14 * 60 : undefined),
            latest: token.morning ? 12 * 60 : undefined,
          })
          for (const v of suggestions)
            suggest({
              group: minute === undefined ? 'Créneaux disponibles' : 'Autres horaires disponibles',
              label: v.kind + who,
              detail:
                appointmentText(v) + (person && candidates.length > 1 ? ' · ' + identity(person) : ''),
              icon: Clock3,
              person,
              go: () => open({ type: 'book', draft: v }),
            })
          if (!suggestions.length && minute === undefined)
            hint = 'Aucun créneau disponible dans cette plage. Essayez une heure ou un jour différent.'
        }
        if (token.action === 'slots' && !block) {
          suggest({
            label: 'Comparer les disponibilités sur 7 jours' + who,
            detail: dateText(requested) + ' · ' + kind + ' · ' + length + ' min',
            icon: CalendarCheck,
            person,
            go: () => {
              onClose()
              navigate('/app/disponibilites?date=' + requested, {
                state: {
                  chair,
                  patientId: person?.id,
                  kind,
                  length,
                  earliest: minute ?? (token.afterSchool ? 960 : token.afternoon ? 840 : 360),
                  latest: token.morning ? 720 : 1320,
                },
              })
            },
          })
        }
        if (!person && !block && choices.length)
          hint = 'Choisissez le patient dans le formulaire avant de confirmer.'
      }
  } else if (
    ['task', 'quote', 'letter'].includes(token.action) &&
    (active.length ||
      token.action !== 'task' ||
      /\b(rappeler|appeler|relancer|contacter)\b/.test(search))
  ) {
    for (const p of active.length ? active : [undefined]) {
      const suffix = p ? ' · ' + patientName(p) : ''
      const who = p ? identity(p) : 'Patient à choisir'
      if (token.action === 'quote' && pro)
        suggest({
          label: 'Préparer un devis' + suffix,
          detail: who,
          icon: FilePlus2,
          person: p,
          go: () => open({ type: 'quote', patientId: p?.id }),
        })
      else if (token.action === 'letter' && pro)
        suggest({
          label: 'Rédiger un courrier' + suffix,
          detail: who,
          icon: Mail,
          person: p,
          go: () => open({ type: 'letter', patientId: p?.id }),
        })
      else if (token.action === 'task') {
        const dueOn = token.day || day
        const title = token.waiting
          ? 'Proposer un rendez-vous'
          : p
            ? 'Rappeler ' + patientName(p)
            : text.trim()
        suggest({
          label: token.waiting ? 'Liste d’attente' + suffix : title,
          detail: dateText(dueOn) + ' · ' + who,
          icon: ListPlus,
          person: p,
          go: () =>
            open({
              type: 'task',
              draft: {
                patientId: p?.id,
                title,
                dueOn,
                preference:
                  token.waiting && token.kind !== 'Indisponibilité'
                    ? { kind: token.kind, length: token.length }
                    : undefined,
                category: token.waiting ? 'Liste d’attente' : 'Rappel',
              },
            }),
        })
      }
    }
  }
  if (token.section === 'presentation' && pro) {
    for (const p of active)
      suggest({
        label: 'Présenter le suivi · ' + patientName(p),
        icon: Presentation,
        person: p,
        detail: identity(p),
        go: link(patientLink(p.id) + '?vue=presentation'),
      })
  } else if (token.section && matched.length) {
    const target = token.section === '3d' ? 'documents' : token.section
    const section = availableSections(clinic.role).find((s) => s.id === target)
    const model = pro && token.section === '3d'
    const diagram = pro && token.section === 'schema' && /\b3d\b/.test(token.input)
    if (section)
      for (const p of matched) {
        suggest({
          label:
            (model ? 'Modèle 3D' : diagram ? 'Schéma dentaire 3D' : section.title) +
            ' · ' +
            patientName(p),
          icon: section.icon,
          detail: identity(p),
          person: p,
          go: link(patientLink(p.id, target) + (model || diagram ? '&vue=3d' : '')),
        })
      }
  }
  if (
    /\b(impayes?|retard|relances?)\b/.test(search) &&
    /\b(devis|reglements?|echeances?|paiements?|soldes?)\b/.test(search)
  ) {
    suggest({
      label: 'Suivre les échéances en retard',
      icon: ReceiptText,
      go: link('/app/finances?vue=late'),
    })
  }
  const exactPatients = [...new Map([...found, ...matched].map((p) => [p.id, p])).values()]
  const patientChoices = exactPatients.map((p) => ({
    icon: UsersRound,
    group: 'Patients',
    label: patientName(p),
    person: p,
    detail: identity(p),
    go: link(patientLink(p.id)),
  }))
  const matches = actions.filter(
    (a) => !search || search.split(/\s+/).every((word) => plain(a.label).includes(word)),
  )
  const links = matches.map((a) => ({ ...a, group: 'Actions et rubriques' }))
  choices.push(
    ...(search
      ? [...patientChoices, ...links]
      : [...links.slice(0, 4), ...patientChoices, ...links.slice(4)]),
  )
  if (action) {
    if (action.type === 'book') return <VisitForm draft={action.draft} onClose={onClose} />
    if (action.type === 'visit') return <VisitDetails item={action.item} onClose={onClose} />
    if (action.type === 'task') return <TaskForm draft={action.draft} onClose={onClose} />
    if (action.type === 'letter')
      return (
        <LetterForm
          draft={{ patientId: action.patientId }}
          onClose={onClose}
          onSaved={(l) => navigate(patientLink(l.patientId, 'courriers'))}
        />
      )
    if (action.type === 'quote')
      return (
        <QuoteForm
          patientId={action.patientId}
          onClose={onClose}
          onSaved={(q) => navigate(patientLink(q.patientId, 'finances'))}
        />
      )
  }
  function fill(s: string) {
    change(s)
    choose(false)
    focus(0)
    field.current?.focus()
    if (scroll.current) scroll.current.scrollTop = 0
  }
  const ambiguous = matched.length > 1
  if (ambiguous && !hint)
    hint = 'Plusieurs patients correspondent. Choisissez un dossier ou précisez le nom.'
  const selected = ambiguous && !picked ? -1 : index < choices.length ? index : 0
  return (
    <Modal title="Recherche rapide" wide onClose={onClose} icon={Sparkles}>
      <div className="command-box">
        <div className="command-input">
          <Search size={20} />
          <input
            ref={field}
            data-focus
            placeholder="Un patient, une action ou une phrase…"
            autoComplete="off"
            maxLength={220}
            aria-label="Recherche rapide"
            value={text}
            onChange={(e) => fill(e.target.value)}
            onKeyDown={(e) => {
              if (!choices.length || e.nativeEvent.isComposing) return
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                choose(true)
                const n =
                  selected < 0
                    ? e.key === 'ArrowDown'
                      ? 0
                      : choices.length - 1
                    : (selected + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length
                focus(n)
                document
                  .getElementById('choice-' + n)
                  ?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
              } else if (e.key === 'Enter') {
                e.preventDefault()
                choices[selected]?.go()
              }
            }}
          />
          <DictationButton
            name="Dicter la recherche"
            compact
            limit={220}
            onInsert={(v) => fill(v.replaceAll(/\s+/g, ' '))}
          />
          {text && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Effacer la recherche"
              onClick={() => fill('')}
            >
              <X size={15} />
            </button>
          )}
        </div>
        {!search && (
          <div className="command-samples">
            <p>Essayez une phrase</p>
            <div>
              {examples.map((e) => (
                <button type="button" key={e} onClick={() => fill(e)}>
                  {e}
                  <ChevronRight size={13} />
                </button>
              ))}
            </div>
          </div>
        )}
        {hint && (
          <p role="status" className={token.error ? 'warning-line' : 'command-hint'}>
            {hint}
          </p>
        )}
        <div ref={scroll} className="quick-results">
          {!choices.length && !hint && (
            <p className="hint">Aucun résultat. Essayez un nom, une rubrique ou « planning demain ».</p>
          )}
          {choices.map(({ label, group, person: p, icon: Icon, detail, go }, i) => (
            <div key={i}>
              {(i === 0 || choices[i - 1].group !== group) && <h3>{group}</h3>}
              <button
                type="button"
                id={'choice-' + i}
                className={selected === i ? 'on' : ''}
                onClick={go}
                onPointerMove={() => {
                  choose(true)
                  focus(i)
                }}
              >
                {p ? (
                  <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={36} />
                ) : (
                  <span className="command-icon">
                    <Icon size={18} />
                  </span>
                )}
                <span>
                  {label}
                  {detail && <small>{detail}</small>}
                </span>
                {i === selected && <ArrowRight size={16} />}
              </button>
            </div>
          ))}
        </div>
        <footer>
          <span>
            <Sparkles size={14} />
            Interprétation sur cet appareil
          </span>
          <span>↑ ↓ Choisir · Entrée pour ouvrir</span>
        </footer>
      </div>
    </Modal>
  )
}
