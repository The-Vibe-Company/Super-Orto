import { plannedPassages, reasonFor, reasonNames } from '../../shared/reasons'
import { PassageInfo, PassagePicker } from './PassagePicker'
import { duringAbsence } from '../../shared/hours'
import { SlotSearch } from './SlotSearch'
import type { TaskRef } from '../../shared/offers'
import { MessagesSquare, PackageCheck, ArrowRight } from 'lucide-react'
import { useLab } from './useCabinet'
import { labOpen, labStates } from '../../shared/operations'
import '../styles/operations.css'
import { VisitSession } from './SessionForm'
import { useState, Suspense, type FormEvent } from 'react'
import { VisitCards, VisitPalette } from './screens'
import { futureVisits } from '../../shared/departures'
import { Link } from 'react-router-dom'
import {
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock3,
  Download,
  FileText,
  Hourglass,
  MapPin,
  Ticket,
  Pencil,
  Plus,
  UserCheck,
  UserRound,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { at, capitalize, dateLabel, formatDay, today } from '../../shared/dates'
import { patientName, type PatientSummary } from '../../shared/models'
import {
  inOpeningHours,
  isFree,
  isSkipped,
  isUpcoming,
  states,
  suggestSlots,
  seriesDays,
  timeText,
  timeValue,
  type EventDraft,
  type Slot,
  type Visit,
  type VisitStatus,
} from '../../shared/planning'
import { Avatar, Confirm, Empty, ErrorBox, Modal } from '../components/Controls'
import { calendarFile } from '../lib/calendarFile'
import { useWorkspace, useAction, useWrite } from './context'
import { PatientPicker } from './PatientPicker'
import { useVisits } from './usePlanning'

type VisitFormProps = {
  fixedPatient?: boolean
  requestId?: string
  task?: TaskRef
  draft: EventDraft
  onClose: () => void
  onSaved?: (visit: Visit) => void
}
export function VisitForm({
  draft,
  onClose,
  onSaved,
  requestId,
  task,
  fixedPatient = false,
}: VisitFormProps) {
  const { clinic } = useWorkspace()
  const { settings } = clinic
  const { visits } = useVisits()
  const { busy, run, error, setError } = useAction()
  const write = useWrite()
  const edit = draft.visit
  const [values, set] = useState<Slot>(() => {
    const kind = draft.kind ?? edit?.kind ?? 'Consultation'
    const base: Slot = {
      patientId: draft.patientId ?? edit?.patientId ?? null,
      practitionerId:
        draft.practitionerId === undefined ? (edit?.practitionerId ?? null) : draft.practitionerId,
      kind,
      minute: draft.minute ?? edit?.minute ?? settings.open * 60,
      day: draft.day ?? edit?.day ?? today(),
      length: draft.length ?? edit?.length ?? reasonFor(settings, kind).length,
      chair: draft.chair ?? edit?.chair ?? 1,
      remark: draft.remark ?? edit?.remark ?? '',
    }
    if (base.practitionerId && kind !== 'Indisponibilité') {
      base.passages =
        draft.passages !== undefined
          ? draft.passages
          : edit
            ? edit.passages
            : plannedPassages(settings, kind, base.length)
    }
    if (!edit && draft.minute === undefined) {
      return (
        suggestSlots(
          base,
          visits,
          settings,
          undefined,
          draft.day ?? today(),
          draft.day && draft.day !== today() ? 0 : undefined,
          { oneChair: draft.chair !== undefined },
        )[0] ?? base
      )
    }
    return base
  })
  const [count, setCount] = useState(1),
    [interval, setInterval] = useState(4)
  const update = (patch: Partial<Slot>) => {
    set((v) => {
      const next = { ...v, ...patch }
      if (!next.practitionerId || next.kind === 'Indisponibilité') next.passages = null
      else if (v.kind !== next.kind || (!v.practitionerId && !edit))
        next.passages = plannedPassages(settings, next.kind, next.length)
      else if (next.length !== v.length) next.passages = null
      return next
    })
    setError('')
  }
  const block = values.kind === 'Indisponibilité'
  const series = new Set(seriesDays(values.day, count, interval))
  const overlap = visits.find(
    (v) => v.id !== edit?.id && series.has(v.day) && !isFree({ ...values, day: v.day }, v),
  )
  const validTime = Number.isFinite(values.minute)
  const tooLate = values.minute + values.length > 1320
  const absence = !block && [...series].find((day) => duringAbsence(settings, { ...values, day }))
  const unusual = validTime && [...series].find((day) => !inOpeningHours({ ...values, day }, settings))
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (absence || overlap || tooLate) return
    if (!block && !values.patientId) {
      setError('Sélectionnez un patient.')
      return
    }
    void run(async () => {
      const slot = block ? { ...values, patientId: null, passages: null } : values
      const first = edit
        ? await write<Visit>('/visits/' + edit.id, 'PUT', { slot, version: edit.version, requestId })
        : (await write<Visit[]>('/visits', 'POST', { slot, count, interval, task }))[0]
      toast.success(
        edit
          ? 'Planning mis à jour'
          : block
            ? 'Plage réservée'
            : count > 1
              ? count + ' rendez-vous créés'
              : 'Rendez-vous créé',
      )
      onClose()
      onSaved?.(first)
    })
  }
  return (
    <Modal
      title={edit ? 'Modifier le créneau' : block ? 'Bloquer une plage' : 'Nouveau rendez-vous'}
      onClose={onClose}
      icon={CalendarPlus}
      wide
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Fermer
          </button>
          <button
            className="btn"
            form="visit-form"
            disabled={busy || !!overlap || tooLate || !!absence}
            type="submit"
          >
            <Check size={17} />
            {edit
              ? 'Enregistrer'
              : block
                ? 'Bloquer la plage'
                : count > 1
                  ? 'Créer les ' + count + ' rendez-vous'
                  : 'Planifier'}
          </button>
        </>
      }
    >
      <form className="form-grid visit-form" id="visit-form" onSubmit={save}>
        {!block && (
          <PatientPicker
            value={values.patientId}
            choose={(patientId) => update({ patientId })}
            disabled={!!edit || !!task || fixedPatient}
          />
        )}
        <label className="field">
          Motif
          <select
            value={values.kind}
            onChange={(e) => {
              const kind = e.target.value as Slot['kind']
              update({ kind, length: reasonFor(settings, kind).length })
            }}
          >
            {[...reasonNames(settings, values.kind), 'Indisponibilité']
              .filter((k) => (!task && !fixedPatient) || k !== 'Indisponibilité')
              .filter((k) => !edit || (k === 'Indisponibilité') === !edit.patientId)
              .map((k) => (
                <option key={k}>{k}</option>
              ))}
          </select>
        </label>
        <label className="field">
          Praticien
          <select
            value={values.practitionerId ?? ''}
            onChange={(e) => update({ practitionerId: e.target.value || null })}
          >
            <option value="">Non attribué</option>
            {clinic.members
              .filter((m) => m.role !== 'assistant')
              .map((m) => (
                <option value={m.id} key={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          Date
          <input
            type="date"
            name="day"
            required
            min="1900-01-01"
            max="2100-12-31"
            value={values.day}
            onChange={(e) => update({ day: e.target.value })}
          />
        </label>
        <div className="split-fields">
          <label className="field">
            Heure
            <input
              type="time"
              required
              min="06:00"
              max="21:50"
              value={validTime ? timeText(values.minute) : ''}
              onChange={(e) => update({ minute: timeValue(e.target.value) })}
            />
          </label>
          <label className="field">
            Durée (min)
            <input
              type="number"
              min={10}
              max={block ? 960 : 480}
              step={(draft.length ?? edit?.length ?? 0) % 5 !== 0 ? 1 : 5}
              required
              value={values.length || ''}
              onChange={(e) => update({ length: Number(e.target.value) })}
            />
          </label>
        </div>
        <label className="field">
          Fauteuil
          <select value={values.chair} onChange={(e) => update({ chair: +e.target.value })}>
            {Array.from({ length: settings.chairs }, (_, i) => (
              <option value={i + 1} key={i}>
                Fauteuil {i + 1}
              </option>
            ))}
          </select>
        </label>
        {task && <p className="hint full">Cette réservation terminera la tâche associée.</p>}
        {!edit && !task && (
          <div className={count > 1 ? 'split-fields' : ''}>
            <label className="field">
              Répétition
              <select value={count} onChange={(e) => setCount(+e.target.value)}>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i === 0 ? 'Une seule fois' : i + 1 + ' fois'}
                  </option>
                ))}
              </select>
            </label>
            {count > 1 && (
              <label className="field">
                Intervalle
                <select value={interval} onChange={(e) => setInterval(+e.target.value)}>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16, 24, 26, 52].map((n) => (
                    <option value={n} key={n}>
                      {n} sem.
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
        {!block && values.practitionerId && (
          <PassagePicker
            value={values}
            minute={values.minute}
            template={plannedPassages(settings, values.kind, values.length)}
            change={(passages) => update({ passages })}
          />
        )}
        {overlap || tooLate || absence ? (
          <div className="full">
            <ErrorBox
              error={
                absence
                  ? 'Absence du praticien le ' +
                    formatDay(absence) +
                    '. Choisissez un autre créneau ou un autre praticien.'
                  : overlap
                    ? 'Créneau déjà pris le ' +
                      formatDay(overlap.day) +
                      (overlap.patientId && overlap.patientId === values.patientId
                        ? ' pour ce patient.'
                        : overlap.chair === values.chair
                          ? ' pour ce fauteuil.'
                          : ' pour ce praticien. Vérifiez les heures de passage.')
                    : 'Le créneau doit se terminer à 22 h au plus tard.'
              }
            />
          </div>
        ) : (
          unusual && (
            <p className="warning-line full">
              <Clock3 size={16} />
              Créneau du {formatDay(unusual)} en dehors des horaires habituels{' '}
              {values.practitionerId ? 'du cabinet ou du praticien' : 'du cabinet'}.
            </p>
          )
        )}
        {!block && (
          <SlotSearch
            value={values}
            skipId={edit?.id}
            count={count}
            interval={interval}
            onChange={update}
          />
        )}
        <label className="field full">
          {block ? 'Libellé' : 'Commentaire (facultatif)'}
          <input
            value={values.remark}
            maxLength={800}
            onChange={(e) => update({ remark: e.target.value })}
            placeholder={
              block ? 'Réunion d’équipe, congés…' : 'Informations pratiques pour le secrétariat'
            }
          />
        </label>
        {count > 1 && values.day && (
          <p className="hint full">
            Dernier créneau le{' '}
            {formatDay(
              at(values.day)
                .plus({ weeks: (count - 1) * interval })
                .toISODate()!,
            )}
            . En cas de conflit, aucun rendez-vous de la série ne sera enregistré.
          </p>
        )}
        {error && (
          <div className="full">
            <ErrorBox error={error} />
          </div>
        )}
      </form>
    </Modal>
  )
}

export function VisitBadge({ status }: { status: VisitStatus }) {
  return (
    <span className={'badge status-' + status}>
      <i />
      {states[status]}
    </span>
  )
}
function VisitLab({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const { orders } = useLab()
  const relevant = orders.filter((o) => o.visitId === visit.id && labOpen(o))
  return relevant.length ? (
    <div className="visit-lab">
      {relevant.map((o) => (
        <Link
          onClick={onClose}
          className={o.status === 'received' ? 'inline-icon' : 'warning-line'}
          key={o.id}
          to={'/app/patients/' + o.patientId + '?onglet=laboratoire'}
        >
          <PackageCheck size={17} />
          {o.product} · {labStates[o.status]}
          <ArrowRight size={15} />
        </Link>
      ))}
    </div>
  ) : null
}
export function VisitDetails({
  item,
  onClose,
  onSaved,
}: {
  item: Visit
  onClose: () => void
  onSaved?: (v: Visit) => void
}) {
  const { clinic } = useWorkspace()
  const { visits, people } = useVisits()
  const { run, busy, error } = useAction()
  const write = useWrite()
  const v = visits.find((v) => v.id === item.id) ?? item
  const p = v.patientId ? people.get(v.patientId) : null
  const [draft, setDraft] = useState<EventDraft>()
  const [cancel, setCancel] = useState(false)
  const [weeks, setWeeks] = useState(6)
  const [session, setSession] = useState(false)
  const [cards, showCards] = useState<Visit[]>()
  const [next, setNext] = useState('')
  const day = today()
  const past = v.day < day
  const active = !isSkipped(v) && v.status !== 'done'
  const practitioner = clinic.members.find((m) => m.id === v.practitionerId)
  const upcoming = p ? futureVisits([v], p.id) : []
  const setStatus = async (status: VisitStatus) => {
    await write('/visits/' + v.id + '/status', 'PATCH', { status, version: v.version })
    toast.success('Planning mis à jour · ' + states[status])
    if (status !== 'done') onClose()
  }
  if (session) return <VisitSession visit={v} onClose={() => setSession(false)} onSaved={setNext} />
  if (draft) return <VisitForm draft={draft} onClose={onClose} onSaved={onSaved} />
  function action(status: VisitStatus, label: string) {
    return (
      <button className="btn" disabled={busy} onClick={() => run(() => setStatus(status))}>
        <Check size={17} />
        {label}
      </button>
    )
  }
  if (cancel)
    return (
      <Confirm
        title={p ? 'Annuler ce rendez-vous ?' : 'Libérer cette plage ?'}
        label={p ? 'Annuler le rendez-vous' : 'Libérer'}
        danger
        onClose={() => setCancel(false)}
        onConfirm={() => setStatus('cancelled')}
      >
        Le créneau du {formatDay(v.day)} à {timeText(v.minute)} sera de nouveau disponible. Aucun message
        ne sera envoyé.
      </Confirm>
    )
  return (
    <Modal title={p ? 'Rendez-vous' : 'Indisponibilité'} onClose={onClose} icon={CalendarDays}>
      <div className="stack appointment-detail">
        {p && (
          <Link className="person" onClick={onClose} to={'/app/patients/' + p.id}>
            <Avatar name={patientName(p)} size={45} portrait={p.portrait} color={p.number} />
            <div>
              <b>{patientName(p)}</b>
              <small>Ouvrir le dossier</small>
            </div>
            <ChevronRight size={17} />
          </Link>
        )}
        <div className="section-title">
          <h3>{p ? v.kind : v.remark || v.kind}</h3>
          <VisitBadge status={v.status} />
        </div>
        <div className="visit-meta">
          <span>
            <CalendarDays size={17} />
            {capitalize(formatDay(v.day, 'cccc d LLLL yyyy'))}
          </span>
          <span>
            <Clock3 size={17} />
            {timeText(v.minute)} – {timeText(v.minute + v.length)} · {v.length} min
          </span>
          <span>
            <MapPin size={17} />
            Fauteuil {v.chair}
          </span>
          {practitioner && (
            <span>
              <UserRound size={17} />
              {practitioner.name}
            </span>
          )}
          {p && v.remark && (
            <span>
              <FileText size={17} />
              {v.remark}
            </span>
          )}
        </div>
        {p && practitioner && <PassageInfo value={v} minute={v.minute} />}
        {p && <VisitLab visit={v} onClose={onClose} />}
        <ErrorBox error={error} />
        {!p?.archivedAt && (
          <>
            {active && p && (
              <div className="button-row">
                {v.status === 'scheduled' && !past && (
                  <button
                    className="btn light"
                    disabled={busy}
                    onClick={() => run(() => setStatus('confirmed'))}
                  >
                    <UserCheck size={16} />
                    Confirmer
                  </button>
                )}
                {v.day === day &&
                  ['scheduled', 'confirmed'].includes(v.status) &&
                  action('waiting', 'Signaler l’arrivée')}
                {v.status === 'waiting' && v.day === day && action('seated', 'Installer au fauteuil')}
                {v.status === 'seated' && clinic.role !== 'assistant' && (
                  <button className="btn light" onClick={() => setSession(true)}>
                    <FileText size={16} />
                    Fiche de séance
                  </button>
                )}
                {(v.status === 'seated' || past) && action('done', 'Terminer la séance')}
                {!past && v.status === 'seated' && (
                  <button
                    className="btn light"
                    disabled={busy}
                    onClick={() => run(() => setStatus('waiting'))}
                  >
                    <Hourglass size={16} />
                    Remettre en attente
                  </button>
                )}
                {v.day <= day && ['scheduled', 'confirmed', 'waiting'].includes(v.status) && (
                  <button
                    className="btn light"
                    disabled={busy}
                    onClick={() => run(() => setStatus('missed'))}
                  >
                    Absent
                  </button>
                )}
              </div>
            )}
            {v.status === 'done' && p && (
              <div className="visit-follow">
                <h4>Prochain contrôle</h4>
                {next && <p className="hint">À partir du {formatDay(next)} selon la fiche de séance.</p>}
                <div className="button-row">
                  {[4, 6, 8, 12, 24].map((n) => (
                    <button
                      className={'btn sm' + (!next && n === weeks ? '' : ' light')}
                      key={n}
                      onClick={() => {
                        setNext('')
                        setWeeks(n)
                      }}
                    >
                      {n} sem.
                    </button>
                  ))}
                </div>
                <button
                  className="btn"
                  onClick={() =>
                    setDraft({
                      patientId: v.patientId,
                      kind: 'Contrôle',
                      day: next || at(v.day).plus({ weeks }).toISODate()!,
                      chair: v.chair,
                      practitionerId: v.practitionerId,
                    })
                  }
                >
                  <CalendarPlus size={17} />
                  Choisir un créneau
                </button>
              </div>
            )}
            <div className="button-row visit-links">
              {clinic.role !== 'assistant' && p && !p.archivedAt && active && !past && (
                <Suspense fallback={null}>
                  <VisitPalette patient={p} visit={v} />
                </Suspense>
              )}
              {v.status === 'done' && v.endedAt && p && !p.archivedAt && v.day <= day && (
                <Link
                  className="btn light sm"
                  to={'/app/departs?date=' + v.day}
                  state={{ visit: v.id }}
                  onClick={onClose}
                >
                  <Ticket size={16} />
                  Passer à l’accueil
                </Link>
              )}
              {p && upcoming.some((n) => n.id === v.id) && (
                <button type="button" className="btn plain sm" onClick={() => showCards([v])}>
                  <Ticket size={15} />
                  Carte de rendez-vous
                </button>
              )}
              {p && cards && (
                <Suspense>
                  <VisitCards patientId={p.id} slots={cards} onClose={() => showCards(undefined)} />
                </Suspense>
              )}
              {!['seated', 'waiting', 'done'].includes(v.status) && (
                <button className="btn plain sm" onClick={() => setDraft({ visit: v })}>
                  <Pencil size={15} />
                  {isSkipped(v) ? 'Reprogrammer' : 'Modifier'}
                </button>
              )}
              {active && p && (
                <button className="btn plain sm" onClick={() => calendarFile(v)}>
                  <Download size={15} />
                  Calendrier
                </button>
              )}
              {p && active && (
                <Link
                  className="btn plain sm"
                  to={'/app/patients/' + p.id + '?onglet=famille'}
                  onClick={onClose}
                >
                  <MessagesSquare size={15} />
                  Famille
                </Link>
              )}
              {active && v.status !== 'seated' && (
                <button className="btn plain sm danger-link" onClick={() => setCancel(true)}>
                  <XCircle size={15} />
                  {p ? 'Annuler' : 'Libérer'}
                </button>
              )}
              {['done', 'waiting'].includes(v.status) && (
                <button
                  className="btn plain sm"
                  disabled={busy}
                  onClick={() => run(() => setStatus('scheduled'))}
                >
                  Remettre au planning
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
export function PatientVisits({
  patient,
  compact = false,
}: {
  patient: PatientSummary
  compact?: boolean
}) {
  const { visits, error } = useVisits()
  const {
    clinic: { settings },
  } = useWorkspace()
  const mine = visits.filter((v) => v.patientId === patient.id)
  const ordered = [...mine.filter((v) => isUpcoming(v)), ...mine.filter((v) => !isUpcoming(v)).reverse()]
  const [selected, select] = useState<Visit>()
  const [add, setAdd] = useState(false)
  return (
    <section className="panel pad">
      <div className="section-title">
        <h2>
          <CalendarClock size={18} />
          {compact ? 'Prochain rendez-vous' : 'Rendez-vous'}
        </h2>
        {!patient.archivedAt && (
          <button className="btn light sm" onClick={() => setAdd(true)}>
            <Plus size={16} />
            Planifier
          </button>
        )}
      </div>
      <ErrorBox error={error} />
      {!ordered.length || (compact && !ordered.some((v) => isUpcoming(v))) ? (
        compact ? (
          <p className="hint">Aucun rendez-vous à venir.</p>
        ) : (
          <Empty icon={CalendarDays} title="Aucun rendez-vous" />
        )
      ) : (
        <div className="appointment-list">
          {ordered.slice(0, compact ? 1 : undefined).map((v) => (
            <button key={v.id} onClick={() => select(v)}>
              <span className={'date-box ' + reasonFor(settings, v.kind).color}>
                <b>{at(v.day).day}</b>
                {formatDay(v.day, 'LLL')}
              </span>
              <span>
                <b>{v.kind}</b>
                <small>
                  {dateLabel(v.day)} à {timeText(v.minute)} · {v.length} min
                </small>
              </span>
              {!compact && <VisitBadge status={v.status} />}
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      )}
      {selected && <VisitDetails item={selected} onClose={() => select(undefined)} />}
      {add && (
        <VisitForm
          draft={{
            patientId: patient.id,
            kind: patient.stage === 'consultation' ? 'Premier bilan' : 'Contrôle',
            day: patient.nextCheck > today() ? patient.nextCheck : undefined,
          }}
          onClose={() => setAdd(false)}
        />
      )}
    </section>
  )
}
