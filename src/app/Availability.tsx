import { reasonFor, reasonNames, allowedReason, plannedPassages } from '../../shared/reasons'
import type { Passages } from '../../shared/passages'
import { PassagePicker, PassageInfo } from './PassagePicker'
import { useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  AlarmClock,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock3,
  Send,
  UserRound,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { at, capitalize, dateLabel, formatDay } from '../../shared/dates'
import { patientName, type PatientSummary } from '../../shared/models'
import { standardAvailability } from '../../shared/offers'
import {
  availabilitySchema,
  isFree,
  timeText,
  type Slot,
  type Task,
  type Visit,
} from '../../shared/planning'
import {
  asChoice,
  finalDay,
  matchQueue,
  sameRoom,
  sameStart,
  stillOpen,
  vacancyWeek,
  type Picked,
  type Start,
} from '../../shared/vacancies'
import { Avatar, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useWorkspace } from './context'
import { useNow, useTasks, useVisits } from './usePlanning'
import { availabilityLabel, OfferModal, useOffers } from './Offers'
import { VisitForm } from './Visits'
import { PatientPicker } from './PatientPicker'
import { Dial, VacancyGrid } from './VacancyGrid'
import '../styles/availability.css'

type Intent =
  | { type: 'book'; slot: Slot; task?: Task }
  | { type: 'share'; patient: PatientSummary; slots: Slot[]; task?: Task }
const periods = [
  { name: 'Journée', earliest: 360, latest: 1320 },
  { name: 'Matin', earliest: 360, latest: 720 },
  { name: 'Après 16 h', earliest: 960, latest: 1320 },
]
const dayLink = (day: string) => '/app/agenda?vue=jour&date=' + day
const durations = Array.from({ length: 47 }, (_, i) => 10 + i * 5)
const validDay = (day: string | null, today: string) =>
  day && day >= today && day <= finalDay && /^\d{4}-\d\d-\d\d$/.test(day) && at(day).isValid
    ? day
    : today

export default function Availability() {
  const { clinic } = useWorkspace()
  const queue = useTasks()
  const { state, key, search } = useLocation()
  const request = state?.waiting
  if (request && queue.isPending) return <Working />
  if (request && queue.error) return <ErrorBox error={queue.error} />
  const task = queue.tasks.find(
    (t) => t.id === request && t.category === 'Liste d’attente' && t.patientId && !t.doneAt,
  )
  const parsed = availabilitySchema.safeParse({
    ...standardAvailability,
    kind: state?.kind,
    length: state?.length,
    earliest: state?.earliest,
    latest: state?.latest,
  })
  return (
    <Explorer
      key={clinic.id + key}
      requested={!!request}
      initial={task}
      tasks={queue.tasks}
      initialDay={new URLSearchParams(search).get('date')}
      taskError={queue.error}
      initialChair={Number.isInteger(state?.chair) ? state.chair : 0}
      initialDoctor={typeof state?.doctor === 'string' ? state.doctor : ''}
      preset={parsed.data && allowedReason(clinic.settings, parsed.data.kind) ? parsed.data : undefined}
      initialPatient={typeof state?.patientId === 'string' ? state.patientId : null}
    />
  )
}
function Explorer({
  tasks,
  taskError,
  requested,
  initial,
  initialDay,
  initialChair,
  initialDoctor,
  initialPatient,
  preset,
}: {
  tasks: Task[]
  taskError: Error | null
  requested: boolean
  initial?: Task
  initialDay: string | null
  initialChair: number
  initialDoctor: string
  initialPatient: string | null
  preset?: typeof standardAvailability
}) {
  const { clinic } = useWorkspace()
  const { settings } = clinic
  const { visits, people, isPending, error } = useVisits()
  const offers = useOffers()
  const stamp = useNow(),
    today = stamp.toISODate()!,
    minute = stamp.hour * 60 + stamp.minute
  const team = useMemo(() => clinic.members.filter((m) => m.role !== 'assistant'), [clinic.members])
  const ids = useMemo(() => team.map((m) => m.id), [team])
  const [patientPicker, showPicker] = useState(false)
  const [intent, setIntent] = useState<Intent>()
  const [saved, setSaved] = useState<Visit>()
  const [linked, link] = useState(requested)
  const [request] = useState(initial)
  const task = linked ? request : undefined
  const [patientId, choosePatient] = useState<string | null>(initial?.patientId ?? initialPatient)
  const patient = patientId ? people.get(patientId) : undefined
  const [kind, setKind] = useState<Slot['kind']>(
    initial?.availability?.kind || preset?.kind || 'Contrôle',
  )
  const [length, resize] = useState<number>(
    initial?.availability?.length ?? preset?.length ?? reasonFor(settings, kind).length,
  )
  const [passages, choosePassages] = useState<Passages | null>(
    () => plannedPassages(settings, kind, length) ?? null,
  )
  const [chair, setChair] = useState(initialChair)
  const [doctor, setDoctor] = useState(initial?.availability?.practitionerId || initialDoctor)
  const ranges =
    preset && !periods.some((p) => p.earliest === preset.earliest && p.latest === preset.latest)
      ? [
          ...periods,
          {
            name: timeText(preset.earliest) + ' – ' + timeText(preset.latest),
            earliest: preset.earliest,
            latest: preset.latest,
          },
        ]
      : periods
  const [period, choosePeriod] = useState(() =>
    Math.max(
      0,
      ranges.findIndex((p) => p.earliest === preset?.earliest && p.latest === preset?.latest),
    ),
  )
  const [first, move] = useState(() => validDay(initial?.availability?.from || initialDay, today))
  const day = first < today ? today : first
  const [chosen, select] = useState<Picked>()
  const [basket, retain] = useState<Slot[]>([])
  const detail = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const staleTask =
    linked && (!task || !tasks.some((t) => t.id === task.id && t.version === task.version && !t.doneAt))
  const stalePatient = !!patientId && (!patient || !!patient.archivedAt)
  const stale = staleTask || stalePatient
  const limits = task?.availability ?? standardAvailability
  const earliest = Math.max(limits.earliest, ranges[period].earliest)
  const latest = Math.min(limits.latest, ranges[period].latest)
  const results = useMemo(() => {
    const query = {
      ...limits,
      earliest,
      latest,
      length,
      passages,
      patientId,
      chair,
      doctors: doctor ? ids.filter((id) => id === doctor) : ids,
    }
    const week = vacancyWeek(day, query, settings, visits, today, minute)
    const start = week.find((d) => d.starts.length)?.starts[0]
    let next = ''
    if (
      !start &&
      !stale &&
      query.doctors.length &&
      chair <= settings.chairs &&
      latest - earliest >= length
    ) {
      // Look past a full week or a closure without making the visitor page through it.
      for (let offset = 7; offset <= 98; offset += 7) {
        const date = at(day).plus({ days: offset }).toISODate()!
        if (date > finalDay || (limits.until && date > limits.until)) break
        const batch = vacancyWeek(date, query, settings, visits, today, minute)
        const found = batch.find((d) => d.starts.length)
        if (found) {
          next = found.day
          break
        }
      }
    }
    const startHour = Math.max(settings.open, Math.floor(earliest / 60))
    const endHour = Math.min(settings.close, Math.ceil(latest / 60))
    const hours = Array.from({ length: Math.max(0, endHour - startHour) }, (_, i) => startHour + i)
    return { week, start, hours, next }
  }, [
    limits,
    earliest,
    latest,
    length,
    passages,
    patientId,
    chair,
    doctor,
    ids,
    day,
    settings,
    visits,
    today,
    minute,
    stale,
  ])
  const { week, start, hours, next } = results
  const pick = chosen ?? (start ? asChoice(start) : undefined)
  const dayChoices = week.find((d) => d.day === pick?.day)?.starts ?? []
  const active =
    pick && dayChoices.find((s) => sameStart(s, pick) && s.options.some((o) => sameRoom(pick, o)))
  const slot: Slot | undefined =
    pick && active && !stale ? { ...pick, kind, length, passages, patientId, remark: '' } : undefined
  const times = active
    ? dayChoices.filter((t) => Math.floor(t.minute / 60) === Math.floor(active.minute / 60))
    : []
  const waiting =
    slot && !linked
      ? matchQueue(slot, tasks, visits).filter((t) => {
          const p = people.get(t.patientId!)
          return p && !p.archivedAt
        })
      : []
  const open = (offers.data ?? []).filter(
    (o) => o.status === 'open' && Date.parse(o.expiresAt) > stamp.toMillis(),
  )
  const pending = (id: string) => open.some((o) => o.patientId === id)
  const proposed =
    slot && open.some((o) => o.choices.some((c) => !isFree(slot, { ...c, status: 'scheduled' })))
  const retained = slot && basket.some((s) => sameStart(s, slot))
  const expired = basket.filter((s) => !stillOpen(s, settings, ids, visits, today, minute))
  const unavailable = !!chosen && !slot && !stale
  const datesValid = day >= today && day <= finalDay
  const free = !!slot && !!patient && !pending(patient.id)
  function clearChoice() {
    select(undefined)
    setSaved(undefined)
  }
  function resetShelf() {
    if (basket.length) toast('La sélection d’horaires a été effacée.')
    retain([])
    clearChoice()
  }
  function changePatient(id: string | null) {
    resetShelf()
    // Choosing a record from the time card must not jump to a different
    // appointment, even if the patient is busy at that time.
    if (id && slot) select(pick)
    showPicker(false)
    link(false)
    choosePatient(id)
    if (task) {
      setDoctor('')
      choosePeriod(0)
    }
  }
  function go(date: string) {
    move(validDay(date, today))
    clearChoice()
  }
  function choose(start: Start, focus: boolean) {
    select(asChoice(start, pick))
    setSaved(undefined)
    if (
      focus &&
      detail.current &&
      grid.current &&
      detail.current.getBoundingClientRect().top >= grid.current.getBoundingClientRect().bottom - 1
    ) {
      detail.current.focus({ preventScroll: true })
      detail.current.scrollIntoView({ block: 'start' })
    }
  }
  function back() {
    const cell = grid.current?.querySelector<HTMLButtonElement>('[data-cell][tabindex="0"]')
    if (cell) cell.focus({ preventScroll: true })
    grid.current?.scrollIntoView({ block: 'start' })
  }
  function afterSave(v: Visit) {
    changePatient(null)
    setSaved(v)
  }
  const offer = (slots: Slot[], person: PatientSummary, waiting?: Task) =>
    setIntent({ type: 'share', slots, patient: person, task: waiting })
  const book = (s: Slot, waiting?: Task) => setIntent({ type: 'book', slot: s, task: waiting })
  const remove = (slot: Slot) => retain(basket.filter((s) => !sameStart(s, slot)))
  const person = patient && !stalePatient ? patientName(patient) : ''
  const range = week.at(-1)?.day
  const showChoices = datesValid && !isPending && !error && !stale
  return (
    <>
      <header className="page-title vacancies-title">
        <div>
          <h1>Disponibilités</h1>
          <p>Les sept prochains jours à partir de la date choisie · Heure de Paris</p>
        </div>
        <div className="button-row">
          <Link className="btn light" to={dayLink(slot?.day || day)}>
            <ArrowLeft size={16} />
            Agenda
          </Link>
          <Link className="btn light" to="/app/taches?vue=waiting">
            <AlarmClock size={16} />
            Liste d’attente
          </Link>
        </div>
      </header>
      <div className="vacancies">
        <div className="panel vacancy-filters">
          <label className="field">
            Motif
            <select
              disabled={!!task}
              value={kind}
              onChange={(e) => {
                const value = e.target.value as Slot['kind']
                setKind(value)
                resize(reasonFor(settings, value).length)
                choosePassages(
                  plannedPassages(settings, value, reasonFor(settings, value).length) ?? null,
                )
                resetShelf()
              }}
            >
              {reasonNames(settings, kind).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Durée
            <select
              disabled={!!task}
              value={length}
              onChange={(e) => {
                resize(+e.target.value)
                choosePassages(null)
                resetShelf()
              }}
            >
              {(durations.includes(length) ? durations : [length, ...durations]).map((n) => (
                <option key={n} value={n}>
                  {n} min
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Praticien
            <select
              disabled={!!task?.availability?.practitionerId}
              value={doctor}
              onChange={(e) => {
                setDoctor(e.target.value)
                clearChoice()
              }}
            >
              <option value="">Tous les praticiens</option>
              {doctor && !ids.includes(doctor) && <option value={doctor}>Indisponible</option>}
              {team.map((m) => (
                <option value={m.id} key={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Fauteuil
            <select
              value={chair}
              onChange={(e) => {
                setChair(+e.target.value)
                clearChoice()
              }}
            >
              <option value={0}>Tous</option>
              {chair > settings.chairs && <option value={chair}>Indisponible</option>}
              {Array.from({ length: settings.chairs }, (_, i) => (
                <option value={i + 1} key={i}>
                  Fauteuil {i + 1}
                </option>
              ))}
            </select>
          </label>
          <div className="vacancy-person">
            <span>Patient</span>
            {person && patient ? (
              <button title={person} aria-label="Retirer le patient" onClick={() => changePatient(null)}>
                <Avatar name={person} color={patient.number} portrait={patient.portrait} size={26} />
                <b>{person}</b>
                <X size={15} />
              </button>
            ) : (
              <button onClick={() => showPicker(true)}>
                <UserRound size={16} />
                Choisir un patient
              </button>
            )}
          </div>
          <PassagePicker
            value={{ length, passages }}
            template={plannedPassages(settings, kind, length)}
            change={(next) => {
              choosePassages(next)
              resetShelf()
            }}
          />
          {task && (
            <div className="vacancy-criteria">
              <AlarmClock size={16} />
              <div>
                <b>Liste d’attente</b> · {availabilityLabel(limits)}
              </div>
              <button className="link" onClick={() => changePatient(null)}>
                Retirer les critères
              </button>
            </div>
          )}
        </div>
        {saved && (
          <div className="vacancy-saved" role="status">
            <CalendarCheck size={19} />
            <span>
              Rendez-vous créé le {formatDay(saved.day)} à {timeText(saved.minute)} · Fauteuil{' '}
              {saved.chair}
            </span>
            <Link className="link inline-icon" to={dayLink(saved.day)}>
              Voir l’agenda <ArrowUpRight size={14} />
            </Link>
            <button
              className="icon-btn"
              onClick={() => setSaved(undefined)}
              aria-label="Masquer la confirmation"
            >
              <X size={15} />
            </button>
          </div>
        )}
        <div className="vacancy-pills">
          <div role="group" aria-label="Plage horaire">
            {ranges.map((p, i) => (
              <button
                key={p.name}
                data-exercise={p.earliest === 960 ? 'late' : undefined}
                aria-pressed={i === period}
                onClick={() => {
                  choosePeriod(i)
                  clearChoice()
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
          {showChoices && start && (
            <button className="vacancy-first" onClick={() => choose(start, true)}>
              <Clock3 size={15} />
              Premier créneau{' '}
              <b>
                {dateLabel(start.day)} · {timeText(start.minute)}
              </b>
              <ChevronRight size={14} />
            </button>
          )}
        </div>
        <ErrorBox error={error || offers.error || taskError} />
        {isPending ? (
          <Working />
        ) : stale ? (
          <div className="panel">
            <Empty
              title={stalePatient ? 'Ce patient n’est plus disponible' : 'La demande a changé'}
              icon={AlarmClock}
              action={
                <>
                  <Link to="/app/taches?vue=waiting" className="btn light">
                    Revoir la liste
                  </Link>
                  <button className="btn" onClick={() => changePatient(null)}>
                    Nouvelle recherche
                  </button>
                </>
              }
            >
              Reprenez la liste d’attente pour vérifier les dernières informations.
            </Empty>
          </div>
        ) : (
          showChoices && (
            <div className="vacancy-board">
              <div ref={grid} className="vacancy-main">
                <VacancyGrid
                  week={week}
                  hours={hours}
                  selection={slot ? pick : undefined}
                  pick={choose}
                  go={go}
                  today={today}
                />
                {!!start && (
                  <p className="hint vacancy-tip">
                    Les pauses, les absences et les rendez-vous existants sont pris en compte.{' '}
                    {patient
                      ? 'Les autres séances de ce patient sont exclues.'
                      : 'Pour éviter un conflit avec un autre rendez-vous du patient, choisissez son dossier.'}
                  </p>
                )}
              </div>
              <div tabIndex={-1} ref={detail} className="vacancy-side">
                {unavailable ? (
                  <div className="panel">
                    <Empty
                      icon={AlarmClock}
                      title="Créneau indisponible"
                      action={
                        start ? (
                          <button className="btn" onClick={clearChoice}>
                            Voir le prochain créneau
                          </button>
                        ) : (
                          <button className="btn" onClick={clearChoice}>
                            Revoir la semaine
                          </button>
                        )
                      }
                    >
                      L’horaire, le fauteuil ou le praticien choisi n’est plus disponible. Votre
                      sélection n’a pas été déplacée.
                    </Empty>
                  </div>
                ) : slot && active && pick ? (
                  <div className="panel vacancy-detail">
                    <div className="vacancy-banner" role="status">
                      <div>
                        <span>{capitalize(formatDay(slot.day, 'cccc d LLLL'))}</span>
                        <div>
                          <b>{timeText(slot.minute)}</b>
                          <em> — {timeText(slot.minute + length)}</em>
                        </div>
                        <small>
                          {kind} · {length} min
                        </small>
                      </div>
                      <Dial minute={slot.minute} />
                    </div>
                    <div className="vacancy-actions">
                      <PassageInfo value={slot} minute={slot.minute} />
                      <div className="vacancy-subtitle">
                        <h2>Choisir l’heure</h2>
                        <button className="link" onClick={back}>
                          <ArrowUp size={13} />
                          Semaine
                        </button>
                      </div>
                      <div className="vacancy-hours" role="group" aria-label="Heures de départ">
                        {times.map((t) => (
                          <button
                            key={t.minute}
                            aria-pressed={t.minute === slot.minute}
                            onClick={() => choose(t, false)}
                          >
                            {timeText(t.minute)}
                          </button>
                        ))}
                      </div>
                      <label className="field">
                        Praticien et fauteuil disponibles
                        <select
                          value={active.options.findIndex((o) => sameRoom(o, pick))}
                          onChange={(e) => select({ ...pick, ...active.options[+e.target.value] })}
                        >
                          {active.options.map((o, i) => (
                            <option key={i} value={i}>
                              {team.find((m) => m.id === o.practitionerId)?.name} · Fauteuil {o.chair}
                            </option>
                          ))}
                        </select>
                      </label>
                      {proposed && (
                        <p className="warning-line">
                          Une proposition en cours concerne ce créneau. Il reste libre tant qu’aucune
                          réservation n’est confirmée.
                        </p>
                      )}
                      {task && (
                        <p className="hint">
                          La réservation terminera la demande de la liste d’attente.
                        </p>
                      )}
                      <button className="btn" onClick={() => book(slot, task)}>
                        <CalendarPlus size={17} />
                        Planifier ce rendez-vous
                      </button>
                      {!patient ? (
                        <button className="link inline-icon" onClick={() => showPicker(true)}>
                          <UserRound size={15} />
                          Choisir un patient pour proposer
                        </button>
                      ) : free ? (
                        <div className="vacancy-hold">
                          <button
                            className="btn light sm"
                            disabled={!retained && basket.length >= 3}
                            aria-pressed={!!retained}
                            onClick={() => {
                              select(pick)
                              if (retained) remove(slot)
                              else retain([...basket, slot])
                            }}
                          >
                            {retained ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
                            {retained ? 'Retirer' : 'Retenir'}
                          </button>
                          {!basket.length ? (
                            <button
                              className="link inline-icon"
                              onClick={() => offer([slot], patient, task)}
                            >
                              <Send size={14} />
                              Proposer à la famille
                            </button>
                          ) : (
                            <span>{basket.length} sur 3 retenus</span>
                          )}
                        </div>
                      ) : (
                        <Link to="/app/familles?vue=offers" className="link">
                          Une proposition est déjà en cours <ArrowUpRight size={14} />
                        </Link>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="panel">
                    <Empty
                      icon={CalendarDays}
                      title="Aucun départ possible"
                      action={
                        next ? (
                          <button className="btn" onClick={() => go(next)}>
                            Voir le {formatDay(next, 'd LLLL')}
                          </button>
                        ) : (
                          <button
                            className="btn light"
                            onClick={() => {
                              changePatient(null)
                              setChair(0)
                              setDoctor('')
                              choosePeriod(0)
                              setKind('Contrôle')
                              resize(reasonFor(settings, 'Contrôle').length)
                              choosePassages(
                                plannedPassages(
                                  settings,
                                  'Contrôle',
                                  reasonFor(settings, 'Contrôle').length,
                                ) ?? null,
                              )
                              go(today)
                            }}
                          >
                            Réinitialiser
                          </button>
                        )
                      }
                    >
                      {range
                        ? 'Du ' +
                          formatDay(day, 'dd/LL') +
                          ' au ' +
                          formatDay(range, 'dd/LL') +
                          ', aucun horaire ne convient. '
                        : ''}
                      {next
                        ? 'Prochaine disponibilité le ' + formatDay(next, 'cccc d LLLL') + '.'
                        : 'Modifiez les critères ou la période.'}
                    </Empty>
                  </div>
                )}
                {patient && !!basket.length && (
                  <div className="panel vacancy-basket">
                    <h2>
                      <BookmarkCheck size={18} />
                      Horaires retenus · {basket.length}/3
                    </h2>
                    <p className="hint">
                      Pour {person}. Ces horaires restent libres jusqu’à confirmation.
                    </p>
                    {basket.map((s) => (
                      <div key={s.day + '-' + s.minute} className="vacancy-item">
                        <div>
                          <b>
                            {capitalize(formatDay(s.day, 'ccc d LLL'))} · {timeText(s.minute)}
                          </b>
                          {expired.includes(s) ? (
                            <small className="expired">Plus disponible</small>
                          ) : (
                            <small>
                              {team.find((m) => m.id === s.practitionerId)?.name} · F{s.chair}
                            </small>
                          )}
                        </div>
                        <button
                          aria-label={'Retirer le ' + formatDay(s.day) + ' à ' + timeText(s.minute)}
                          className="icon-btn"
                          onClick={() => remove(s)}
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ))}
                    <button
                      disabled={pending(patient.id) || !!expired.length}
                      className="btn light"
                      onClick={() => offer(basket, patient, task)}
                    >
                      <Send size={15} />
                      Proposer {basket.length === 1 ? 'cet horaire' : 'ces horaires'}
                    </button>
                  </div>
                )}
                {slot && !!waiting.length && (
                  <div className="panel vacancy-waiting">
                    <h2>
                      <AlarmClock size={18} />
                      Liste d’attente · {waiting.length}
                    </h2>
                    <p className="hint">Ces demandes correspondent au créneau choisi.</p>
                    {waiting.map((t) => {
                      const p = people.get(t.patientId!)!
                      const candidate = { ...slot, patientId: p.id }
                      return (
                        <div key={t.id} className="vacancy-candidate">
                          <div className="person">
                            <Avatar
                              name={patientName(p)}
                              color={p.number}
                              portrait={p.portrait}
                              size={34}
                            />
                            <div>
                              <b>{patientName(p)}</b>
                              <small>{availabilityLabel(t.availability || standardAvailability)}</small>
                            </div>
                          </div>
                          <div className="button-row">
                            <button className="btn sm light" onClick={() => book(candidate, t)}>
                              <Check size={15} />
                              Réserver
                            </button>
                            {pending(p.id) ? (
                              <Link to="/app/familles?vue=offers" className="link">
                                Proposition en cours
                              </Link>
                            ) : (
                              <button
                                className="link inline-icon"
                                onClick={() => offer([candidate], p, t)}
                              >
                                <Send size={14} />
                                Proposer
                              </button>
                            )}
                            <Link className="link" to="/app/disponibilites" state={{ waiting: t.id }}>
                              Voir la semaine
                            </Link>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </div>
      {patientPicker && (
        <Modal title="Choisir un patient" icon={UserRound} onClose={() => showPicker(false)}>
          <PatientPicker
            value={null}
            choose={(id) => {
              if (id) changePatient(id)
            }}
          />
          <p className="hint">Les heures proposées tiendront compte de ses autres rendez-vous.</p>
        </Modal>
      )}
      {intent?.type === 'book' && (
        <VisitForm
          draft={intent.slot}
          task={intent.task ? { id: intent.task.id, version: intent.task.version } : undefined}
          onClose={() => setIntent(undefined)}
          onSaved={afterSave}
        />
      )}
      {intent?.type === 'share' && (
        <OfferModal
          patient={intent.patient}
          task={intent.task}
          initial={intent.slots}
          onClose={() => setIntent(undefined)}
          onPublished={() => retain([])}
        />
      )}
    </>
  )
}
