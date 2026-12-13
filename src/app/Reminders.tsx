import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowUpRight,
  Bell,
  BellOff,
  CalendarCheck,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  FileCheck2,
  HandCoins,
  History,
  Inbox,
  Link2,
  MailCheck,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { at, dateLabel, formatDay, today } from '../../shared/dates'
import { euros, quoteNumber } from '../../shared/finance'
import { matchesPatient, patientName, plain, reference, type PatientSummary } from '../../shared/models'
import { timeText } from '../../shared/planning'
import {
  neutralText,
  reminderActions,
  reminderBody,
  reminderChannels,
  reminderKey,
  reminderRows,
  subjects,
  type Channel,
  type Decision,
  type ReminderDesk,
  type ReminderEvent,
  type ReminderRow,
  type ReminderState,
  type Subject,
  type Target,
} from '../../shared/reminders'
import { Avatar, Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { FamilyShare } from './screens'
import { useFamilyDesk } from './useCabinet'
import { useNow, useVisits } from './usePlanning'
import '../styles/reminders.css'

const theme = { visit: CalendarCheck, debt: HandCoins, quote: FileCheck2 }
type Folder = Exclude<ReminderState, 'paused'> | 'journal' | 'paused'
const folders: { id: Folder; label: string; icon: typeof Bell }[] = [
  { id: 'ready', label: 'À préparer', icon: Bell },
  { id: 'waiting', label: 'En attente', icon: Inbox },
  { id: 'later', label: 'Reportées', icon: Clock3 },
  { id: 'dismissed', label: 'Écartées', icon: BellOff },
  { id: 'paused', label: 'En pause', icon: PauseCircle },
  { id: 'journal', label: 'Journal', icon: History },
]
const kinds = Object.keys(subjects) as Subject[]
const horizon = [
  ['0', 'Aujourd’hui'],
  ['1', 'D’ici demain'],
  ['3', 'D’ici 3 jours'],
  ['7', 'D’ici 7 jours'],
  ['14', 'D’ici 14 jours'],
  ['30', 'D’ici 30 jours'],
]
const details = (r: Pick<Target, 'day' | 'kind' | 'amount' | 'minute' | 'number'>) =>
  r.kind === 'visit'
    ? dateLabel(r.day) + ' · ' + timeText(r.minute!)
    : r.kind === 'debt'
      ? euros(r.amount!) + ' · depuis le ' + formatDay(r.day)
      : quoteNumber(r.number!) + ' · ' + formatDay(r.day)
const dossierLink = (id: string, kind?: Subject) =>
  '/app/patients/' + id + (kind ? '?onglet=' + (kind === 'visit' ? 'rdv' : 'finances') : '')
function eventLabel(e: ReminderEvent) {
  if (e.action !== 'manual') return reminderActions[e.action]
  return reminderChannels[e.channel!] + ' · ' + (e.recipient === 'guardian' ? 'responsable' : 'patient')
}

function HistoryLine({ entry: e, confirmed }: { entry: ReminderEvent; confirmed?: boolean }) {
  return (
    <div className="nudge-history-entry">
      <i>
        <History size={15} />
      </i>
      <div>
        <b>{eventLabel(e)}</b>
        <small>
          {formatDay(e.createdAt, 'dd LLL yyyy à HH:mm')} · {e.author || 'Compte supprimé'}
        </small>
        {!!e.next && <small>Reprise prévue le {formatDay(e.next)}</small>}
        {e.action === 'portal' && !e.linkActive && <small>Ce lien n’est plus actif.</small>}
      </div>
      {confirmed && <span className="badge status-confirmed">Confirmé</span>}
    </div>
  )
}

function RuleButton({
  person: p,
  version,
  paused,
  onChanged,
}: {
  person: PatientSummary
  version: number
  paused: boolean
  onChanged?: () => void
}) {
  const write = useWrite()
  const [confirm, ask] = useState(false)
  const Icon = paused ? PlayCircle : PauseCircle
  const label = paused ? 'Réactiver les relances' : 'Suspendre les relances'
  if (p.archivedAt) return null
  return (
    <>
      <button className="btn sm light" type="button" onClick={() => ask(true)}>
        <Icon size={16} />
        {label}
      </button>
      {confirm && (
        <Confirm
          title={label + ' du dossier ?'}
          label={paused ? 'Réactiver' : 'Suspendre'}
          danger={!paused}
          onClose={() => ask(false)}
          onConfirm={async () => {
            await write('/patients/' + p.id + '/reminder-rule', 'PUT', {
              version,
              paused: !paused,
              patientVersion: p.version,
            })
            toast.success(paused ? 'Relances réactivées' : 'Relances suspendues')
            onChanged?.()
          }}
        >
          {paused
            ? 'Les prochaines relances de ' +
              patientName(p) +
              ' pourront à nouveau être préparées. Les anciennes demandes de confirmation ne seront pas republiées.'
            : 'Les relances de ' +
              patientName(p) +
              ' seront mises en pause, y compris les demandes de confirmation déjà affichées aux familles.'}{' '}
          Les rendez-vous, les tâches et le journal d’appels restent inchangés.
        </Confirm>
      )}
    </>
  )
}

type Mode = 'manual' | 'portal' | 'later' | 'dismiss'
type PrepareProps = {
  initial: ReminderRow
  current?: ReminderRow
  person: PatientSummary
  events: ReminderEvent[]
  onClose: () => void
}
function Prepare({ initial: r, current, person: p, events, onClose }: PrepareProps) {
  const { clinic } = useWorkspace()
  const write = useWrite()
  const { run, error, busy } = useAction()
  const family = useFamilyDesk()
  const available = family.links.filter((l) => l.patients.some((a) => a.id === p.id))
  const [link, setLink] = useState('')
  const [creating, create] = useState(false)
  const [mode, choose] = useState<Mode>(r.kind === 'visit' ? 'portal' : 'manual')
  const [recipient, sendTo] = useState<'patient' | 'guardian'>('patient')
  const [channel, select] = useState<Channel>('phone')
  const [follow, toggle] = useState(false)
  const [checked, verify] = useState(false)
  const [manualCopy, highlight] = useState(false)
  const stamp = today()
  const [date, move] = useState(() => at(stamp).plus({ days: 1 }).toISODate()!)
  const ready = r.state === 'ready'
  const portal = ready && mode === 'portal'
  const max = r.kind === 'visit' ? r.day : at(stamp).plus({ days: 90 }).toISODate()!
  const min = at(stamp).plus({ days: 1 }).toISODate()!
  const allowLater = max >= min
  const stale =
    !current ||
    current.state !== r.state ||
    current.version !== r.version ||
    current.ruleVersion !== r.ruleVersion ||
    current.patientVersion !== r.patientVersion ||
    current.previous?.id !== r.previous?.id ||
    current.amount !== r.amount ||
    p.version !== r.patientVersion
  const message = neutralText(r, clinic)
  const chosen = available.find((l) => l.id === link)
  const needsDate = mode === 'later' || (mode === 'manual' && follow)
  const disabled =
    busy ||
    stale ||
    (ready &&
      ((portal && !chosen) ||
        (mode === 'manual' && !checked) ||
        (needsDate && (date < min || date > max))))
  const who = recipient === 'guardian' ? p.guardianName || 'Responsable' : patientName(p)
  const phone = recipient === 'guardian' ? p.guardianPhone : p.phone
  const modes: { id: Mode; name: string; show: boolean }[] = [
    { id: 'portal', name: 'Espace famille', show: r.kind === 'visit' },
    { id: 'manual', name: 'Contact manuel', show: true },
    { id: 'later', name: 'Reporter', show: allowLater },
    { id: 'dismiss', name: 'Écarter', show: true },
  ]
  const title = !ready
    ? 'Suivi de la relance'
    : r.kind === 'visit'
      ? 'Demander confirmation'
      : 'Préparer une relance'
  const submit = !ready
    ? r.previous?.action === 'portal'
      ? 'Retirer la demande'
      : 'Remettre à préparer'
    : portal
      ? 'Afficher dans l’espace famille'
      : mode === 'manual'
        ? 'Consigner le contact'
        : mode === 'later'
          ? 'Reporter la relance'
          : 'Écarter cette relance'
  async function save() {
    if (disabled) return
    const decision: Decision = !ready
      ? { action: 'reopen' }
      : mode === 'portal'
        ? { action: 'portal', linkId: link }
        : mode === 'manual'
          ? { action: 'manual', recipient, channel, next: follow ? date : null }
          : mode === 'later'
            ? { action: 'later', next: date }
            : { action: 'dismiss' }
    await write('/reminders', 'POST', reminderBody(r, decision))
    toast.success(!ready ? 'Relance à nouveau disponible' : reminderActions[decision.action])
    onClose()
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(message)
      toast.success('Texte copié')
    } catch {
      highlight(true)
    }
  }
  const close = () => {
    if (!busy) onClose()
  }
  if (creating)
    return <FamilyShare patient={p} onCreated={(l) => setLink(l.id)} onClose={() => create(false)} />
  return (
    <Modal
      title={title}
      icon={Bell}
      wide
      onClose={close}
      footer={
        <>
          <button type="button" onClick={close} disabled={busy} className="btn light">
            Fermer
          </button>
          <button type="button" className="btn" disabled={disabled} onClick={() => run(save)}>
            {!ready ? <RotateCcw size={16} /> : <Check size={16} />}
            {submit}
          </button>
        </>
      }
    >
      <div className="stack nudge-editor">
        <div className="nudge-target">
          <Link className="person" to={dossierLink(p.id, r.kind)} onClick={close}>
            <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={44} />
            <div>
              <b>{patientName(p)}</b>
              <small>
                {reference(p.number)}
                {r.number ? ' · ' + quoteNumber(r.number) : ''} <ArrowUpRight size={12} />
              </small>
            </div>
          </Link>
          <div>
            <small>{subjects[r.kind]}</small>
            <b>{details(r)}</b>
          </div>
        </div>
        {stale ? (
          <ErrorBox error="Cette relance a changé. Fermez la fenêtre pour consulter le suivi actualisé." />
        ) : ready ? (
          <>
            <div className="nudge-modes" role="group" aria-label="Mode de relance">
              {modes
                .filter((m) => m.show)
                .map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    aria-pressed={mode === m.id}
                    onClick={() => {
                      choose(m.id)
                      verify(false)
                    }}
                  >
                    {m.name}
                  </button>
                ))}
            </div>
            {portal && (
              <>
                <div className="nudge-sample">
                  <span>
                    <Bell size={16} />
                    Dans l’espace de la famille
                  </span>
                  <p>Le cabinet vous invite à confirmer votre présence.</p>
                  <strong>
                    {formatDay(r.day, 'cccc d LLLL')} · {timeText(r.minute!)}
                  </strong>
                </div>
                <p className="hint">
                  La demande s’affiche sur le rendez-vous du lien choisi. Elle est visible de toute
                  personne disposant de ce lien. Aucun e-mail ni SMS ne sera envoyé.
                </p>
                {family.error ? (
                  <ErrorBox error={family.error} />
                ) : family.isPending ? (
                  <Working />
                ) : available.length ? (
                  <fieldset className="nudge-links">
                    <legend>Choisir un lien actif</legend>
                    {available.map((l) => (
                      <label key={l.id}>
                        <input
                          type="radio"
                          name="family"
                          checked={l.id === link}
                          onChange={() => setLink(l.id)}
                        />
                        <span>
                          <b>{l.patients.map((a) => a.alias).join(' · ')}</b>
                          <small>
                            Créé le {formatDay(l.createdAt, 'dd/LL à HH:mm:ss')} · fin le{' '}
                            {formatDay(l.expiresAt, 'dd/LL à HH:mm')} · {l.id.slice(0, 6)}
                          </small>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  <p className="hint">Ce dossier n’a pas encore de lien famille actif.</p>
                )}
                <button type="button" className="btn light sm nudge-new" onClick={() => create(true)}>
                  <Link2 size={15} />
                  Créer un lien famille
                </button>
              </>
            )}
            {mode === 'manual' && (
              <>
                <div className="nudge-sample">
                  <span>
                    <MessageCircle size={16} />
                    Proposition de message
                  </span>
                  <p>{message}</p>
                  {manualCopy ? (
                    <textarea
                      readOnly
                      aria-label="Message à copier"
                      onFocus={(e) => e.target.select()}
                      value={message}
                    />
                  ) : (
                    <button
                      className="btn sm light"
                      disabled={stale}
                      type="button"
                      onClick={() => void copy()}
                    >
                      <Copy size={15} />
                      Copier le texte
                    </button>
                  )}
                </div>
                <p className="hint">
                  Aucun envoi depuis Super Orto. Vérifiez le destinataire et ses préférences avant de
                  simuler le contact.
                </p>
                <div className="form-grid">
                  <label className="field">
                    Contact
                    <select
                      value={recipient}
                      onChange={(e) => {
                        sendTo(e.target.value as 'patient' | 'guardian')
                        verify(false)
                      }}
                    >
                      <option value="patient">Patient</option>
                      <option value="guardian">Responsable</option>
                    </select>
                  </label>
                  <label className="field">
                    Canal
                    <select
                      value={channel}
                      onChange={(e) => {
                        select(e.target.value as Channel)
                        verify(false)
                      }}
                    >
                      {(Object.keys(reminderChannels) as Channel[]).map((c) => (
                        <option value={c} key={c}>
                          {reminderChannels[c]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="hint full">
                    {who}
                    {channel === 'phone' || channel === 'sms'
                      ? ' · ' + (phone || 'Téléphone à vérifier dans le dossier')
                      : channel === 'email' && recipient === 'patient' && p.email
                        ? ' · ' + p.email
                        : ' · Vérifiez les coordonnées dans le dossier.'}
                  </p>
                </div>
                <label className="check-line">
                  <input checked={checked} type="checkbox" onChange={(e) => verify(e.target.checked)} />
                  Je confirme le contact de démonstration par ce canal.
                </label>
                {allowLater && (
                  <label className="check-line">
                    <input type="checkbox" checked={follow} onChange={(e) => toggle(e.target.checked)} />
                    Me proposer une nouvelle relance si nécessaire
                  </label>
                )}
              </>
            )}
            {mode === 'dismiss' && (
              <p className="hint">
                Cette ligne sera mise de côté jusqu’à sa réactivation ou au changement de l’échéance ou
                du rendez-vous. Aucune autre relance de ce dossier ne sera affectée.
              </p>
            )}
            {needsDate && (
              <label className="field">
                Reprendre le
                <input
                  type="date"
                  min={min}
                  max={max}
                  value={date}
                  onChange={(e) => move(e.target.value)}
                />
              </label>
            )}
          </>
        ) : (
          <p className="hint">
            {r.previous?.action === 'portal'
              ? 'Retirer la demande effacera le rappel sur ce lien famille. La réservation restera inchangée.'
              : 'Réactivez cette ligne pour préparer une nouvelle relance. Le journal conserve les démarches précédentes.'}
          </p>
        )}
        <ErrorBox error={error} />
        {!!events.length && (
          <div className="nudge-log">
            <h3>Historique de cette {r.kind === 'visit' ? 'réservation' : 'démarche'}</h3>
            {events.map((e) => (
              <HistoryLine key={e.id} entry={e} />
            ))}
          </div>
        )}
        <div className="nudge-rule">
          <span>Tout le dossier</span>
          <RuleButton person={p} version={r.ruleVersion} paused={false} onChanged={onClose} />
        </div>
      </div>
    </Modal>
  )
}

function FlagArt() {
  return (
    <svg viewBox="0 0 220 140" aria-hidden="true" focusable="false" className="nudge-plane">
      <defs>
        <linearGradient id="plane-shine" x1="0%" y1="0%" x2="95%" y2="100%">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#c5e1ff" />
        </linearGradient>
        <linearGradient id="plane-wing" x1="100%" y1="35%" x2="0%" y2="70%">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#86b9ff" />
        </linearGradient>
      </defs>
      <path
        d="M-15 115C0 99 53 73 66 105s-42 19-17-10c10-11 20-12 38-15"
        stroke="#fff"
        opacity=".8"
        strokeWidth="1.7"
        fill="none"
        strokeLinecap="round"
        strokeDasharray="3 6"
      />
      <g transform="rotate(-9 115 76)">
        <path d="M98 74L190 21L99 115Z" fill="#6ba2fc" />
        <path d="M99 115L108 80L145 90Z" fill="#2254c3" />
        <path d="M45 45L190 21L98 74Z" fill="url(#plane-shine)" />
        <path d="M108 80L190 21L148 115Z" fill="url(#plane-wing)" />
        <path d="M98 74L190 21L108 80L99 115Z" fill="#74a2fc" />
        <path d="M108 80L190 21L148 115" stroke="#fff" fill="none" opacity=".75" />
      </g>
      <path
        d="M39 61v16M31 69h16M137 8v9M132.5 12.5h9M187 89v12M181 95h12"
        stroke="white"
        opacity=".75"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

export default function Reminders() {
  const { patients } = useWorkspace()
  const { visits } = useVisits()
  const [params, setParams] = useSearchParams()
  const patientId = params.get('dossier')
  const selected = patients.find((p) => p.id === patientId)
  const [search, find] = useState('')
  const [kind, pick] = useState<Subject | ''>(() => kinds.find((k) => k === params.get('type')) || '')
  const [folder, choose] = useState<Folder>('ready')
  const [span, setSpan] = useState(patientId ? '30' : '7')
  const [limit, more] = useState(40)
  const [active, open] = useState<ReminderRow>()
  const {
    data: desk,
    error,
    isPending,
  } = useLiveResource<ReminderDesk>('/reminders' + (selected ? '?patient=' + selected.id : ''), 20_000)
  const stamp = useNow(),
    day = stamp.toISODate()!,
    end = stamp.plus({ days: Number(span) }).toISODate()!
  const minute = stamp.hour * 60 + stamp.minute
  if (patientId && !selected)
    return (
      <section className="panel pad">
        <ErrorBox error="Ce dossier n’est plus disponible." />
        <Link className="link" to="/app/taches?vue=reminders">
          Toutes les relances
        </Link>
      </section>
    )
  if (isPending) return <Working />
  if (error || !desk) return <ErrorBox error={error} />
  const people = new Map(patients.map((p) => [p.id, p]))
  const appointments = new Map(visits.map((v) => [v.id, v]))
  const rules = new Map(desk.rules.map((r) => [r.patientId, r]))
  const hay = plain(search)
  const matches = (e: { patientId: string; number?: number | null }) => {
    const p = people.get(e.patientId)
    return (
      p && (!hay || matchesPatient(p, hay) || (!!e.number && plain(quoteNumber(e.number)).includes(hay)))
    )
  }
  const rows = reminderRows(desk, day).filter(
    (t) => t.kind !== 'visit' || t.day > day || (t.day === day && t.minute! > minute),
  )
  const possible = rows.filter((r) => r.kind !== 'visit' || r.day <= end)
  const due = possible.filter((r) => r.state === 'ready')
  const filtered = possible.filter((r) => (!kind || r.kind === kind) && matches(r))
  const journal = desk.events.filter((e) => (!kind || e.kind === kind) && matches(e))
  const muted = desk.rules.filter((r) => r.paused && matches(r) && !people.get(r.patientId)?.archivedAt)
  const currentCounts = (key: Folder) =>
    key === 'journal'
      ? journal.length
      : key === 'paused'
        ? muted.length
        : filtered.filter((r) => r.state === key).length
  const lines = filtered.filter((r) => r.state === folder)
  const current = active && rows.find((r) => reminderKey(r) === reminderKey(active))
  const subject = active && people.get(active.patientId)
  const show = (next: Folder) => {
    choose(next)
    more(40)
  }
  const category = (k: Subject | '') => {
    pick(k)
    show('ready')
    find('')
  }
  const rule = selected && rules.get(selected.id)
  const all = () => {
    setParams({ vue: 'reminders' }, { replace: true })
    category('')
  }
  return (
    <div className="nudges">
      {selected && (
        <div className="panel nudge-scope">
          <Link to={dossierLink(selected.id)} className="person">
            <Avatar
              name={patientName(selected)}
              color={selected.number}
              portrait={selected.portrait}
              size={38}
            />
            <div>
              <b>{patientName(selected)}</b>
              <small>
                {reference(selected.number)} · {rule?.paused ? 'En pause' : 'Relances du dossier'}
              </small>
            </div>
          </Link>
          <div className="button-row">
            <RuleButton person={selected} version={rule?.version || 0} paused={!!rule?.paused} />
            <button type="button" className="btn light sm" onClick={all}>
              <X size={15} />
              Tous les dossiers
            </button>
          </div>
        </div>
      )}
      <div className="nudge-intro">
        <button type="button" className="nudge-main" onClick={() => category('')}>
          <div>
            <small>À préparer</small>
            <strong>{due.length}</strong>
            <span>relance{due.length === 1 ? '' : 's'}</span>
          </div>
          <FlagArt />
        </button>
        <div className="panel nudge-counters">
          {kinds.map((k) => {
            const Icon = theme[k]
            return (
              <button
                key={k}
                className={'nudge-' + k}
                type="button"
                aria-pressed={kind === k && folder === 'ready'}
                onClick={() => category(k === kind && folder === 'ready' ? '' : k)}
              >
                <div>
                  <span>
                    <Icon size={17} />
                  </span>
                  <b>{due.filter((r) => r.kind === k).length}</b>
                </div>
                <strong>
                  {k === 'visit' ? 'Rendez-vous' : k === 'debt' ? 'Échéances' : 'Devis remis'}
                </strong>
                <small>
                  {k === 'visit' ? 'À confirmer' : k === 'debt' ? 'En retard' : 'Sans réponse'}
                </small>
              </button>
            )
          })}
        </div>
      </div>
      <section className="panel nudge-list">
        <div className="nudge-controls">
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label="Rechercher une relance"
              placeholder="Patient, dossier, devis…"
              type="search"
              value={search}
              onChange={(e) => {
                find(e.target.value)
                more(40)
              }}
            />
          </label>
          {folder !== 'paused' && (
            <select
              value={kind}
              aria-label="Motif de la relance"
              onChange={(e) => {
                pick(e.target.value as Subject | '')
                more(40)
              }}
            >
              <option value="">Tous les motifs</option>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {subjects[k]}
                </option>
              ))}
            </select>
          )}
          {folder !== 'journal' && folder !== 'paused' && (!kind || kind === 'visit') && (
            <label className="nudge-horizon">
              Rendez-vous
              <select
                value={span}
                aria-label="Horizon des rendez-vous"
                onChange={(e) => {
                  setSpan(e.target.value)
                  more(40)
                }}
              >
                {horizon.map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="nudge-folders" role="group" aria-label="Suivi des relances">
          {folders.map((f) => (
            <button type="button" aria-pressed={folder === f.id} key={f.id} onClick={() => show(f.id)}>
              <f.icon size={14} />
              {f.label}
              <small>{currentCounts(f.id)}</small>
            </button>
          ))}
        </div>
        <p className="hint nudge-guidance">
          {folder === 'journal'
            ? 'Historique de l’équipe, toutes dates confondues. Les démarches manuelles sont déclaratives.'
            : folder === 'paused'
              ? 'Les dossiers en pause sont exclus des relances pour tous les motifs.'
              : folder === 'waiting'
                ? 'Le contact a été consigné ou une demande est affichée dans l’espace famille. Aucun SMS ni e-mail automatique.'
                : folder === 'later'
                  ? 'Ces dossiers reviendront à la date choisie si la relance reste utile.'
                  : folder === 'dismissed'
                    ? 'Réactivez une ligne pour reprendre le suivi.'
                    : 'Préparez chaque contact individuellement. Les confirmations et les règlements mettent cette liste à jour.'}
        </p>
        {folder === 'journal'
          ? journal.slice(0, limit).map((e) => {
              const p = people.get(e.patientId)!
              const v = appointments.get(e.source)
              return (
                <article className="nudge-history-row" key={e.id}>
                  <Link className="person" to={dossierLink(p.id, e.kind)}>
                    <Avatar name={patientName(p)} size={38} color={p.number} portrait={p.portrait} />
                    <div>
                      <b>{patientName(p)}</b>
                      <small>
                        {subjects[e.kind]} · {details(e)}
                      </small>
                    </div>
                  </Link>
                  <HistoryLine
                    entry={e}
                    confirmed={v?.status === 'confirmed' && v.day === e.day && v.minute === e.minute}
                  />
                </article>
              )
            })
          : folder === 'paused'
            ? muted.slice(0, limit).map((rule) => {
                const p = people.get(rule.patientId)!
                return (
                  <div key={p.id} className="nudge-scope">
                    <Link to={dossierLink(p.id)} className="person">
                      <Avatar name={patientName(p)} color={p.number} portrait={p.portrait} size={38} />
                      <div>
                        <b>{patientName(p)}</b>
                        <small>{reference(p.number)}</small>
                      </div>
                    </Link>
                    <RuleButton person={p} version={rule.version} paused />
                  </div>
                )
              })
            : lines.slice(0, limit).map((r) => {
                const p = people.get(r.patientId)!
                const prev = r.previous
                return (
                  <div key={reminderKey(r)} className="nudge-row">
                    <Link className="person" to={dossierLink(p.id, r.kind)} title="Ouvrir le dossier">
                      <Avatar name={patientName(p)} size={40} color={p.number} portrait={p.portrait} />
                      <div>
                        <b>{patientName(p)}</b>
                        <small>
                          {reference(p.number)}
                          {r.number ? ' · ' + quoteNumber(r.number) : ''}
                        </small>
                      </div>
                    </Link>
                    <div className={'nudge-reason nudge-' + r.kind}>
                      <b>{subjects[r.kind]}</b>
                      <span>{details(r)}</span>
                    </div>
                    <div className="nudge-last">
                      {prev ? (
                        <>
                          <b>
                            {prev.next && prev.next > day && r.state !== 'ready'
                              ? 'Reprise le ' + formatDay(prev.next)
                              : prev.action === 'portal'
                                ? 'Espace famille'
                                : eventLabel(prev)}
                          </b>
                          <small>
                            {formatDay(prev.createdAt, 'dd LLL à HH:mm')} ·{' '}
                            {prev.author || 'Compte supprimé'}
                          </small>
                        </>
                      ) : (
                        <span>Premier contact</span>
                      )}
                    </div>
                    <button type="button" className="btn sm light" onClick={() => open(r)}>
                      {r.state === 'ready' ? 'Préparer' : 'Revoir'}
                      <ChevronRight size={14} />
                    </button>
                  </div>
                )
              })}
        {!currentCounts(folder) && (
          <Empty
            icon={MailCheck}
            title={
              search
                ? 'Aucune relance trouvée'
                : folder === 'journal'
                  ? 'Aucune démarche enregistrée'
                  : folder === 'paused'
                    ? 'Aucun dossier en pause'
                    : 'Rien dans cette liste'
            }
          >
            {folder === 'ready'
              ? 'Les visites déjà confirmées ou en cours de modification et les échéances soldées sortent de la liste.'
              : 'Vérifiez les filtres ou choisissez une autre rubrique.'}
          </Empty>
        )}
        {currentCounts(folder) > limit && (
          <button type="button" className="btn light sm" onClick={() => more(limit + 40)}>
            Afficher plus
          </button>
        )}
      </section>
      {active && subject && (
        <Prepare
          initial={active}
          current={current}
          person={subject}
          events={desk.events.filter((e) => reminderKey(e) === reminderKey(active))}
          onClose={() => open(undefined)}
        />
      )}
    </div>
  )
}
