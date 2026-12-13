import '../styles/mini-room.css'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Armchair,
  ArrowLeftRight,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardPenLine,
  Clock3,
  DoorOpen,
  Ticket,
  Eye,
  EyeOff,
  Hourglass,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { ScreenButton, CallTicket } from './Reception'
import { at, capitalize, formatDay } from '../../shared/dates'
import { patientName, matchesPatient, plain, type PatientSummary } from '../../shared/models'
import { isSkipped, states, timeText, type Visit, type VisitStatus } from '../../shared/planning'
import { callActive, chairBusy, otherChairStatus, ticketNumber } from '../../shared/reception'
import { Avatar, ErrorBox, Working, Modal } from '../components/Controls'
import { useWorkspace, useAction, useWrite, useLiveResource } from './context'
import type { Departure } from '../../shared/departures'
import { useToday } from './usePlanning'
import { VisitBadge, VisitForm, VisitDetails } from './Visits'
import { VisitSession } from './SessionForm'
import '../styles/room.css'

import {
  elapsedSince,
  readRoomSetting,
  saveRoomSetting,
  delayThreshold,
  thresholds,
} from '../lib/reception'
type Day = ReturnType<typeof useToday>
function privateLabel(v: Visit) {
  return v.status === 'waiting' && v.ticket
    ? 'Ticket ' + ticketNumber(v.ticket)
    : 'Passage de ' + timeText(v.minute)
}
function ChangeChair({
  visit,
  visits,
  onClose,
}: {
  visit: Visit
  visits: Visit[]
  onClose: () => void
}) {
  const { clinic } = useWorkspace()
  const { run, error, busy } = useAction()
  const write = useWrite()
  const [selected, select] = useState(0)
  const options = Array.from({ length: clinic.settings.chairs }, (_, i) => i + 1)
    .filter((c) => c !== visit.chair)
    .map((chair) => ({ chair, reason: otherChairStatus(visit, chair, visits) }))
  function move() {
    void run(async () => {
      await write('/visits/' + visit.id + '/chair', 'PATCH', { chair: selected, version: visit.version })
      toast.success('Passage déplacé vers le fauteuil ' + selected)
      onClose()
    })
  }
  return (
    <Modal
      title="Changer de fauteuil"
      onClose={() => {
        if (!busy) onClose()
      }}
      icon={ArrowLeftRight}
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={onClose}>
            Fermer
          </button>
          <button
            className="btn"
            type="button"
            disabled={!selected || busy || !!options.find((c) => c.chair === selected)?.reason}
            onClick={move}
          >
            Confirmer le transfert
          </button>
        </>
      }
    >
      <div className="stack">
        <p className="hint">
          {privateLabel(visit)} · {timeText(visit.minute)} · Fauteuil {visit.chair}. Le numéro, l’arrivée
          et l’horaire du rendez-vous sont conservés dans le cabinet.
        </p>
        <div className="chair-choices">
          {options.map(({ chair, reason }) => (
            <button
              key={chair}
              aria-pressed={selected === chair}
              disabled={!!reason}
              onClick={() => select(chair)}
            >
              <span className="glass-icon glass-2" aria-hidden="true" />
              <span>
                Fauteuil {chair}
                <small>{reason || 'Disponible'}</small>
              </span>
              {selected === chair && <Check size={18} />}
            </button>
          ))}
        </div>
        {options.every((c) => c.reason) && (
          <p className="warning-line">Aucun autre fauteuil n’est libre pour ce passage.</p>
        )}
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}

function Rooms({
  flow,
  chair,
  filter,
  mask,
}: {
  flow: Day
  chair: number
  filter: (id: number) => void
  mask: boolean
}) {
  const { clinic } = useWorkspace()
  const { stamp, people, waiting, seated, expected, list, done } = flow
  const n = clinic.settings.chairs
  const elapsed = waiting.map((v) => elapsedSince(stamp, v.arrivedAt))
  const average = elapsed.length ? Math.round(elapsed.reduce((a, b) => a + b, 0) / elapsed.length) : 0
  return (
    <div className="room-snapshot">
      <button
        className="reception-total panel"
        aria-pressed={!chair}

        onClick={() => filter(0)}
      >
        <i className="mini-room lobby" aria-hidden="true" />
        <span>
          <small>
            <span className="sr-only">Tous les fauteuils. </span>En salle d’attente
          </small>
          <strong>
            {waiting.length}
            <span> patient{waiting.length > 1 ? 's' : ''}</span>
          </strong>
          <span>
            {waiting.length
              ? 'Attente moyenne · ' + average + ' min'
              : done.length + ' sur ' + list.length + ' passages terminés'}
          </span>
        </span>
      </button>
      <div className={'chair-snapshot count-' + n}>
        {Array.from({ length: n }, (_, i) => i + 1).map((c) => {
          const busy = chairBusy([...seated, ...waiting], c, stamp.valueOf())
          const active = busy?.status === 'seated'
          const next = busy ?? waiting.find((v) => v.chair === c) ?? expected.find((v) => v.chair === c)
          const p = next?.patientId && people.get(next.patientId)
          const minutes = elapsedSince(stamp, busy?.startedAt ?? null)
          return (
            <button
              key={c}
              data-exercise={c === 1 ? 'chair' : undefined}
              className={'chair-filter panel ' + (active ? 'occupied' : busy ? 'calling' : 'available')}
              aria-pressed={chair === c}
              onClick={() => filter(chair === c ? 0 : c)}
            >
              <span className="chair-upper">
                <span>
                  <span className="sr-only">Filtrer le </span>Fauteuil {c}
                </span>
                <small>
                  <i />
                  {active ? 'En séance' : busy ? 'Appel en cours' : 'Libre'}
                </small>
              </span>
              <b>{next && p ? (mask ? privateLabel(next) : patientName(p)) : 'Disponible'}</b>
              <span className="chair-lower">
                {active
                  ? minutes + ' min sur ' + busy.length + ' min'
                  : next
                    ? busy
                      ? 'Ticket ' + ticketNumber(busy.ticket!)
                      : next.status === 'waiting'
                        ? 'En attente · ' + ticketNumber(next.ticket!)
                        : 'Prévu à ' + timeText(next.minute)
                    : 'Aucun passage prévu'}
              </span>
              {active && (
                <progress
                  value={Math.min(minutes, busy.length)}
                  max={busy.length}
                  aria-label="Temps de séance écoulé"
                />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

type CardProps = {
  visit: Visit
  patient: PatientSummary
  flow: Day
  open: (visit: Visit) => void
  mask: boolean
  threshold: number
  transfer: (visit: Visit) => void
  record: (visit: Visit) => void
}
function Arrival({ visit: v, patient: p, flow, open, mask, threshold, transfer, record }: CardProps) {
  const { busy, run, error } = useAction()
  const write = useWrite(),
    { clinic } = useWorkspace()
  const { stamp, list } = flow
  const waiting = v.status === 'waiting',
    seated = v.status === 'seated'
  const since = seated ? v.startedAt : v.arrivedAt
  const elapsed = elapsedSince(stamp, since)
  const late = stamp.hour * 60 + stamp.minute - v.minute
  const delay = waiting ? elapsed >= threshold : seated ? elapsed > v.length : late >= threshold
  const next: VisitStatus = waiting ? 'seated' : seated ? 'done' : 'waiting'
  const reserved = waiting ? chairBusy(list, v.chair, stamp.valueOf()) : undefined
  const blocked = reserved && reserved.id !== v.id
  const active = waiting && callActive(v.calledAt, stamp.valueOf())
  const label = mask ? privateLabel(v) : patientName(p)
  const act = () =>
    run(async () => {
      const changed = await write<Visit>('/visits/' + v.id + '/status', 'PATCH', {
        status: next,
        version: v.version,
      })
      toast.success(label + ' · ' + states[next])
      if (next === 'done' && !mask) open(changed)
    })
  const content = (
    <>
      {mask ? (
        <span className="ticket-clock">
          <Clock3 size={18} />
        </span>
      ) : (
        <Avatar portrait={p.portrait} color={p.number} name={patientName(p)} size={40} />
      )}
      <div>
        <b>{label}</b>
        <small>
          {!mask && v.kind + ' · '}Fauteuil {v.chair}
        </small>
      </div>
      {!mask && <ChevronRight size={16} />}
    </>
  )
  return (
    <article className={'queue-card panel stage-' + v.status + (active ? ' calling-now' : '')}>
      {!mask ? (
        <Link className="person" to={'/app/patients/' + p.id}>
          {content}
        </Link>
      ) : (
        <div className="person">{content}</div>
      )}
      <div className="queue-time">
        <span>
          <Clock3 size={14} />
          {timeText(v.minute)} · {v.length} min
        </span>
        {since ? (
          <span className={delay ? 'late' : ''}>
            {waiting ? 'Attente' : 'En séance'} · {elapsed} min
          </span>
        ) : delay ? (
          <span className="late">+ {late} min</span>
        ) : (
          <VisitBadge status={v.status} />
        )}
      </div>
      {seated && (
        <div className="chair-countdown">
          <progress max={v.length} value={Math.min(v.length, elapsed)} aria-label="Séance" />
          <small>
            {elapsed > v.length
              ? 'Dépassement de ' + (elapsed - v.length) + ' min'
              : 'Fin estimée à ' +
                (v.startedAt
                  ? at(v.startedAt).plus({ minutes: v.length }).toFormat('HH:mm')
                  : timeText(v.minute + v.length))}
          </small>
        </div>
      )}
      {!mask && v.remark && <p className="hint">{v.remark}</p>}
      {waiting && <CallTicket visit={v} blocked={!!blocked} />}
      {blocked && (
        <div className="chair-occupied">
          <Armchair size={15} />
          Fauteuil {v.chair} {reserved.status === 'seated' ? 'occupé' : 'réservé pour un appel'}
        </div>
      )}
      <ErrorBox error={error} />
      <div className="button-row">
        <button
          disabled={busy || !!blocked}
          className={'btn sm' + (seated ? ' light' : '')}
          onClick={act}
        >
          <Check size={15} />
          {waiting ? 'Installer' : seated ? 'Terminer' : 'Arrivé'}
        </button>
        {waiting && clinic.settings.chairs > 1 && !active && (
          <button
            className="icon-btn change-chair"
            aria-label={'Changer de fauteuil pour ' + label}
            title="Changer de fauteuil"
            onClick={() => transfer(v)}
          >
            <ArrowLeftRight size={16} />
          </button>
        )}
        {seated && clinic.role !== 'assistant' && !mask && (
          <button className="btn sm" title="Fiche de séance" onClick={() => record(v)}>
            <ClipboardPenLine size={15} />
            Fiche
          </button>
        )}
        {!mask && (
          <button className="btn plain sm" onClick={() => open(v)}>
            Détails
          </button>
        )}
      </div>
    </article>
  )
}

export function WaitingRoom() {
  const flow = useToday()
  const { stamp, day, dayVisits, people, error, isPending, waiting, seated, expected, done, visits } =
    flow
  const { clinic } = useWorkspace()
  const [selected, select] = useState<Visit>()
  const [add, setAdd] = useState(false)
  const [params] = useSearchParams()
  const [chair, filter] = useState(() => {
    const chair = params.get('fauteuil')
    return chair && /^[1-6]$/.test(chair) ? Number(chair) : 0
  })
  const [term, search] = useState('')
  const [settings, options] = useState(false)
  const [shift, transfer] = useState<Visit>()
  const [session, record] = useState<Visit>()
  const [provider, assign] = useState('')
  const [mask, hide] = useState(() => readRoomSetting('mask', 'no') === 'yes')
  const [threshold, choose] = useState(delayThreshold)
  const exits = useLiveResource<Departure[]>('/departures?date=' + day, 20_000)
  const remaining = exits.data?.filter((item) => item.action !== 'finish').length
  const reset = () => {
    filter(0)
    search('')
    assign('')
  }
  const targetChair = chair <= clinic.settings.chairs ? chair : 0
  function matches(v: Visit) {
    if (targetChair && v.chair !== targetChair) return false
    if (provider && (v.practitionerId ?? 'none') !== provider) return false
    if (!term.trim()) return true
    const p = v.patientId && people.get(v.patientId)
    return (
      (!mask && !!p && matchesPatient(p, term)) ||
      plain(
        [v.ticket ? ticketNumber(v.ticket) : '', timeText(v.minute), !mask ? v.kind : ''].join(' '),
      ).includes(plain(term))
    )
  }
  const columns = [
    { title: 'À venir', icon: DoorOpen, items: expected, empty: 'Plus d’arrivée prévue', tone: 'blue' },
    {
      title: 'En salle d’attente',
      icon: Hourglass,
      items: waiting,
      empty: 'Personne en attente',
      tone: 'apricot',
    },
    {
      title: 'Au fauteuil',
      icon: Armchair,
      items: seated,
      empty: 'Aucune séance en cours',
      tone: 'lilac',
    },
  ]
  const ended = dayVisits.filter((v) => (v.status === 'done' || isSkipped(v)) && matches(v))
  const filtered = !!(term || targetChair || provider)
  function toggle() {
    search('')
    hide(!mask)
    saveRoomSetting('mask', mask ? 'no' : 'yes')
  }
  return (
    <div className="waiting">
      <header className="page-title">
        <div>
          <h1>Salle d’attente</h1>
          <p>
            {capitalize(formatDay(day, 'cccc d LLLL'))} · {stamp.toFormat('HH:mm')} à Paris ·{' '}
            {done.length} séance{done.length === 1 ? ' terminée' : 's terminées'}
          </p>
        </div>
        <div className="button-row">
          <Link className="btn light" to="/app/departs">
            <Ticket size={17} />
            Départs
            {remaining ? (
              <>
                {' '}
                <span className="exit-pending">{remaining}</span>
                <span className="sr-only"> à traiter</span>
              </>
            ) : null}
          </Link>
          <ScreenButton />
          <Link className="btn light" to="/app/agenda?vue=jour">
            <CalendarDays size={16} />
            Agenda
          </Link>
          <button className="btn" onClick={() => setAdd(true)}>
            <Plus size={16} />
            Rendez-vous
          </button>
        </div>
      </header>
      <ErrorBox error={error} />
      {isPending ? (
        <Working />
      ) : (
        <>
          <Rooms flow={flow} mask={mask} chair={targetChair} filter={filter} />
          <div className="room-actions">
            <label className="search-field">
              <Search size={16} />
              <input
                type="search"
                aria-label="Filtrer les passages"
                placeholder={mask ? 'Ticket ou horaire…' : 'Patient, numéro, heure ou motif…'}
                value={term}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            {filtered && (
              <button className="link" onClick={reset}>
                Effacer les filtres
                <X size={14} />
              </button>
            )}
            <select
              aria-label="Filtrer par praticien"
              value={provider}
              onChange={(e) => assign(e.target.value)}
            >
              <option value="">Tous les praticiens</option>
              {clinic.members
                .filter((m) => m.role !== 'assistant')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              <option value="none">Non attribué</option>
            </select>
            <button
              className={'icon-btn options-button' + (mask ? ' on' : '')}
              aria-pressed={mask}
              onClick={toggle}
              aria-label={mask ? 'Afficher les noms' : 'Masquer les noms'}
              title={mask ? 'Afficher les noms' : 'Masquer les noms'}
            >
              {mask ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
            <button
              className="icon-btn options-button"
              onClick={() => options(true)}
              aria-label="Réglages de la salle"
              title="Réglages de la salle"
            >
              <SlidersHorizontal size={17} />
            </button>
          </div>
          {mask && (
            <p className="hint room-discreet">
              Mode discret actif. Pour la salle publique, utilisez l’écran d’appel dédié.
            </p>
          )}
          <div className="queue-board">
            {columns.map(({ title, icon: Icon, items, empty, tone }) => {
              const shown = items.filter(matches)
              return (
                <section key={title} className={'lane-' + tone}>
                  <h2>
                    <span className={'stat-symbol ' + tone}>
                      <Icon size={17} />
                    </span>
                    {title}
                    <b>{shown.length}</b>
                  </h2>
                  {!shown.length && (
                    <p className="empty-lane">{filtered ? 'Aucun passage correspondant' : empty}</p>
                  )}
                  {shown.map((v) => {
                    const p = people.get(v.patientId!)
                    return (
                      p && (
                        <Arrival
                          key={v.id}
                          patient={p}
                          visit={v}
                          flow={flow}
                          open={select}
                          mask={mask}
                          threshold={threshold}
                          transfer={transfer}
                          record={record}
                        />
                      )
                    )
                  })}
                </section>
              )
            })}
          </div>
          {!!ended.length && (
            <section className="panel pad completed-lane">
              <h2>Passages terminés, absences et annulations</h2>
              <div className="button-row">
                {ended.map((v) => {
                  const p = people.get(v.patientId!)
                  return (
                    p && (
                      <button
                        key={v.id}
                        className="btn light sm"
                        disabled={mask}
                        onClick={() => select(v)}
                      >
                        {mask ? privateLabel(v) : timeText(v.minute) + ' · ' + patientName(p)}{' '}
                        <VisitBadge status={v.status} />
                      </button>
                    )
                  )
                })}
              </div>
            </section>
          )}
        </>
      )}
      {settings && (
        <Modal title="Réglages de la salle" icon={SlidersHorizontal} onClose={() => options(false)}>
          <div className="stack">
            <label className="field">
              Signaler une attente ou une arrivée en retard après
              <select
                value={threshold}
                onChange={(e) => {
                  choose(Number(e.target.value))
                  saveRoomSetting('delay', e.target.value)
                }}
              >
                {thresholds.map((t) => (
                  <option value={t} key={t}>
                    {t} minutes
                  </option>
                ))}
              </select>
            </label>
            <label className="room-switch">
              <input type="checkbox" checked={mask} onChange={toggle} />
              Masquer les noms sur le tableau
            </label>
            <p className="hint">
              Les réglages restent sur cet appareil. Le mode discret masque les noms des patients, les
              motifs et les notes sur les cartes. Seul l’écran d’appel est prévu pour le public.
            </p>
            <button className="btn" onClick={() => options(false)}>
              Terminer
            </button>
          </div>
        </Modal>
      )}
      {shift && <ChangeChair visit={shift} visits={visits} onClose={() => transfer(undefined)} />}
      {session && <VisitSession visit={session} onClose={() => record(undefined)} />}
      {selected && <VisitDetails item={selected} onClose={() => select(undefined)} />}
      {add && (
        <VisitForm
          draft={{
            day,
            chair: targetChair || undefined,
            practitionerId: provider && provider !== 'none' ? provider : undefined,
            minute: Math.max(360, Math.min(1290, Math.ceil((stamp.hour * 60 + stamp.minute) / 5) * 5)),
          }}
          onClose={() => setAdd(false)}
        />
      )}
    </div>
  )
}
