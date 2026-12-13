import { reasonFor, reasonNames, plannedPassages } from '../../shared/reasons'
import { splitTime } from '../../shared/passages'
import { passageText } from '../lib/passageText'
import { useState, Suspense, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Ban,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock3,
  Link2,
  Plus,
  RefreshCw,
  Send,
} from 'lucide-react'
import { toast } from 'sonner'
import { dateLabel, formatDay, now, today } from '../../shared/dates'
import { type PatientSummary, matchesPatient, patientName } from '../../shared/models'
import {
  findOptions,
  offerStates,
  openings,
  standardAvailability,
  type VisitOffer,
} from '../../shared/offers'
import {
  availabilitySchema,
  inOpeningHours,
  isFree,
  timeText,
  timeValue,
  type Availability,
  type Slot,
  type Task,
} from '../../shared/planning'
import { Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { useTasks, useVisits } from './usePlanning'
import { useFamilyDesk } from './useCabinet'
import { FamilyShare } from './screens'
import { PatientPicker } from './PatientPicker'
import '../styles/offers.css'

const weekdays = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const slotLabel = (s: Slot) =>
  dateLabel(s.day) +
  ' · ' +
  timeText(s.minute) +
  ' · F' +
  s.chair +
  (splitTime(s) ? ' · Praticien ' + passageText(s, s.minute) : '')
const key = (s: Slot) => s.day + '-' + s.minute
const same = (a: Slot, b: Slot) => key(a) === key(b)
export function AvailabilityFields({
  value: a,
  onChange: set,
  simple = false,
}: {
  value: Availability
  onChange: (a: Availability) => void
  simple?: boolean
}) {
  const { clinic } = useWorkspace()
  function update(patch: Partial<Availability>) {
    set({ ...a, ...patch })
  }
  return (
    <div className="full availability">
      <div className="form-grid">
        <label className="field">
          Motif du rendez-vous
          <select
            value={a.kind}
            onChange={(e) => {
              const kind = e.target.value as Availability['kind']
              update({ kind, length: reasonFor(clinic.settings, kind).length })
            }}
          >
            {reasonNames(clinic.settings, a.kind).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Durée (min)
          <input
            type="number"
            min={10}
            max={240}
            value={a.length || ''}
            required
            onChange={(e) => update({ length: +e.target.value })}
          />
        </label>
        <label className="field">
          À partir du
          <input
            type="date"
            min="1900-01-01"
            max="2100-12-31"
            value={a.from}
            onChange={(e) => update({ from: e.target.value })}
          />
        </label>
        {!simple && (
          <label className="field">
            Jusqu’au
            <input
              type="date"
              min={a.from || '1900-01-01'}
              max="2100-12-31"
              value={a.until}
              onChange={(e) => update({ until: e.target.value })}
            />
          </label>
        )}
        <label className={'field' + (simple ? '' : ' full')}>
          Praticien
          <select
            value={a.practitionerId || ''}
            onChange={(e) => update({ practitionerId: e.target.value || null })}
          >
            <option value="">Sans préférence</option>
            {clinic.members
              .filter((m) => m.role !== 'assistant')
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
        {!simple && (
          <>
            <label className="field">
              Arrivée au plus tôt
              <input
                type="time"
                min="06:00"
                max="21:50"
                required
                value={Number.isFinite(a.earliest) ? timeText(a.earliest) : ''}
                onChange={(e) => update({ earliest: timeValue(e.target.value) })}
              />
            </label>
            <label className="field">
              Départ au plus tard
              <input
                type="time"
                min="06:10"
                max="22:00"
                required
                value={Number.isFinite(a.latest) ? timeText(a.latest) : ''}
                onChange={(e) => update({ latest: timeValue(e.target.value) })}
              />
            </label>
            <div className="field full">
              Jours possibles
              <div className="possible-days">
                {weekdays.map((d, i) => (
                  <button
                    type="button"
                    key={d}
                    aria-pressed={a.days.includes(i + 1)}
                    onClick={() =>
                      update({
                        days: a.days.includes(i + 1)
                          ? a.days.filter((n) => n !== i + 1)
                          : [...a.days, i + 1].sort(),
                      })
                    }
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
export function availabilityLabel(a: Availability) {
  return [
    a.kind,
    a.length + ' min',
    a.days.length === 7 ? 'Tous les jours' : a.days.map((d) => weekdays[d - 1]).join(', '),
    timeText(a.earliest) + ' – ' + timeText(a.latest),
    a.from ? 'du ' + formatDay(a.from) : '',
    a.until ? 'jusqu’au ' + formatDay(a.until) : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
export function useOffers() {
  return useLiveResource<VisitOffer[]>('/offers')
}
export function OfferModal({
  patient,
  task,
  initial,
  onPublished,
  onClose,
}: {
  patient?: PatientSummary
  task?: Task
  initial?: Slot | Slot[]
  onPublished?: () => void
  onClose: () => void
}) {
  const { clinic } = useWorkspace()
  const { visits, people } = useVisits()
  const { links, isPending, error: linkError } = useFamilyDesk()
  const { run, error, setError, busy } = useAction()
  const write = useWrite()
  const [selected, choose] = useState(patient?.id || task?.patientId || null)
  const selection = Array.isArray(initial) ? initial : initial ? [initial] : []
  const [a, update] = useState<Availability>(
    () =>
      task?.availability ||
      (selection.length && selection[0].kind !== 'Indisponibilité'
        ? {
            ...standardAvailability,
            kind: selection[0].kind,
            length: selection[0].length,
            practitionerId: selection.every((s) => s.practitionerId === selection[0].practitionerId)
              ? selection[0].practitionerId
              : null,
          }
        : {
            ...standardAvailability,
            length: reasonFor(clinic.settings, standardAvailability.kind).length,
          }),
  )
  const [link, setLink] = useState('')
  const [add, show] = useState(false)
  const [custom, setCustom] = useState<{ day: string; minute: number; chair: number }>({
    day: a.from || today(),
    minute: clinic.settings.open * 60,
    chair: 1,
  })
  const p = selected ? people.get(selected) : null
  const [slots, select] = useState<Slot[]>(selection)
  const [hours, setHours] = useState(24)
  const options = links.filter((l) => l.patients.some((m) => m.id === selected))
  const active = options.find((l) => l.id === link) || options[0]
  const valid = availabilitySchema.safeParse(a).success
  const suggestions = p && valid ? findOptions(p.id, a, visits, clinic.settings) : []
  const vacant = task ? openings(task, visits, clinic.settings).map((e) => e.slot) : []
  const list = [
    ...vacant.slice(0, 3),
    ...suggestions.filter((s) => !vacant.some((v) => same(v, s))),
  ].slice(0, 8)
  function toggle(s: Slot) {
    setError('')
    if (slots.some((x) => same(x, s))) {
      select(slots.filter((x) => !same(x, s)))
      return
    }
    if (slots.length >= 3) {
      setError('Choisissez au maximum trois horaires.')
      return
    }
    if (
      !inOpeningHours(s, clinic.settings) ||
      s.day < today() ||
      (s.day === today() && s.minute <= now().hour * 60 + now().minute)
    ) {
      setError('Choisissez un créneau à venir pendant les heures d’ouverture.')
      return
    }
    if (!visits.every((v) => isFree(s, v))) {
      setError('Ce créneau est déjà occupé.')
      return
    }
    select([...slots, s])
  }
  function save(e: FormEvent) {
    e.preventDefault()
    if (!p || !active || !slots.length) return
    void run(async () => {
      await write('/offers', 'POST', {
        linkId: active.id,
        patientId: p.id,
        task: task ? { id: task.id, version: task.version } : undefined,
        choices: slots,
        hours,
      })
      toast.success('Créneaux affichés dans l’espace famille')
      onPublished?.()
      onClose()
    })
  }
  return (
    <Modal
      title="Proposer des créneaux"
      icon={CalendarPlus}
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn light" onClick={onClose}>
            Fermer
          </button>
          <button
            type="submit"
            className="btn"
            form="new-offer"
            disabled={!active || !slots.length || busy || !valid}
          >
            <Send size={16} />
            Publier la proposition
          </button>
        </>
      }
    >
      <form className="stack" id="new-offer" onSubmit={save}>
        <PatientPicker
          value={selected}
          disabled={!!patient || !!task}
          choose={(id) => {
            choose(id)
            select([])
            setLink('')
          }}
        />
        {p && (
          <>
            {active && (
              <label className="field">
                Lien famille
                <select value={active.id} onChange={(e) => setLink(e.target.value)}>
                  {options.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.patients.map((p) => p.alias).join(', ')} · créé le{' '}
                      {formatDay(l.createdAt, 'dd/LL à HH:mm')}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!isPending && !active && (
              <p className="warning-line">
                Créez un accès famille pour y publier les horaires. Le QR code s’affiche une seule fois.
              </p>
            )}
            <button type="button" className="link inline-icon" onClick={() => show(true)}>
              <Link2 size={16} />
              Créer un lien famille
            </button>
            {task?.availability ? (
              <p className="hint">{availabilityLabel(task.availability)}</p>
            ) : (
              <AvailabilityFields
                simple
                value={a}
                onChange={(a) => {
                  update(a)
                  select([])
                }}
              />
            )}
            <div>
              <h3 className="offer-slots-title">Horaires disponibles · {slots.length}/3</h3>
              <div className="offer-slots">
                {list.map((s) => (
                  <button
                    type="button"
                    aria-pressed={slots.some((x) => same(x, s))}
                    key={key(s)}
                    onClick={() => toggle(s)}
                  >
                    {slots.some((x) => same(x, s)) ? <Check size={15} /> : <Plus size={15} />}
                    <span>
                      {slotLabel(s)}
                      {vacant.some((x) => same(s, x)) && <small>Créneau libéré</small>}
                    </span>
                  </button>
                ))}
              </div>
              {!list.length && (
                <p className="hint">Aucun horaire compatible trouvé dans les 100 prochains jours.</p>
              )}
            </div>
            <details className="custom-offer">
              <summary>Ajouter un autre horaire</summary>
              <div>
                <label className="field">
                  Jour
                  <input
                    type="date"
                    value={custom.day}
                    min={today()}
                    max="2100-12-31"
                    onChange={(e) => setCustom({ ...custom, day: e.target.value })}
                  />
                </label>
                <label className="field">
                  Heure
                  <input
                    type="time"
                    value={Number.isFinite(custom.minute) ? timeText(custom.minute) : ''}
                    onChange={(e) => setCustom({ ...custom, minute: timeValue(e.target.value) })}
                  />
                </label>
                <label className="field">
                  Fauteuil
                  <select
                    value={custom.chair}
                    onChange={(e) => setCustom({ ...custom, chair: +e.target.value })}
                  >
                    {Array.from({ length: clinic.settings.chairs }, (_, i) => (
                      <option key={i}>{i + 1}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="btn light sm"
                  disabled={!custom.day || !Number.isFinite(custom.minute) || !valid}
                  onClick={() =>
                    toggle({
                      ...custom,
                      kind: a.kind,
                      length: a.length,
                      patientId: p.id,
                      practitionerId: a.practitionerId,
                      passages: a.practitionerId
                        ? plannedPassages(clinic.settings, a.kind, a.length)
                        : undefined,
                      remark: '',
                    })
                  }
                >
                  Ajouter
                </button>
              </div>
            </details>
            {!!slots.length && (
              <div className="chosen-offers">
                {slots.map((s) => (
                  <button type="button" key={key(s)} onClick={() => toggle(s)}>
                    {slotLabel(s)} · Retirer
                  </button>
                ))}
              </div>
            )}
            <label className="field">
              Délai de réponse
              <select value={hours} onChange={(e) => setHours(+e.target.value)}>
                {[12, 24, 48, 72].map((n) => (
                  <option value={n} key={n}>
                    {n} heures
                  </option>
                ))}
              </select>
            </label>
            <p className="hint">
              Le rendez-vous n’est réservé qu’au moment du choix. La proposition expire au plus tard à la
              fin de validité du lien. Aucun message externe n’est envoyé.
            </p>
          </>
        )}
        <ErrorBox error={error || linkError} />
        {add && p && (
          <Suspense fallback={<Working />}>
            <FamilyShare patient={p} onCreated={(l) => setLink(l.id)} onClose={() => show(false)} />
          </Suspense>
        )}
      </form>
    </Modal>
  )
}
export function OfferList({ patient, term = '' }: { patient?: PatientSummary; term?: string }) {
  const { data = [], error, isPending, refetch } = useOffers()
  const { people } = useVisits()
  const { tasks } = useTasks()
  const [add, show] = useState(false),
    [remove, setRemove] = useState<VisitOffer>()
  const write = useWrite()
  const list = data.filter(
    (o) =>
      (!patient || o.patientId === patient.id) &&
      (!term || (people.has(o.patientId) && matchesPatient(people.get(o.patientId)!, term))),
  )
  return (
    <div className="offer-list">
      <div className="section-title">
        <h3>Choix de la famille</h3>
        <div className="button-row">
          <button
            className="icon-btn"
            title="Actualiser les propositions"
            aria-label="Actualiser les propositions"
            onClick={() => refetch()}
          >
            <RefreshCw size={15} />
          </button>
          {!patient?.archivedAt && (
            <button className="btn sm" onClick={() => show(true)}>
              <Plus size={16} />
              Proposer des créneaux
            </button>
          )}
        </div>
      </div>
      {isPending ? (
        <Working />
      ) : error ? (
        <ErrorBox error={error} />
      ) : !list.length ? (
        <Empty icon={CalendarDays} title="Aucune proposition">
          Proposez jusqu’à trois horaires sur un lien famille actif. Le choix de la famille met l’agenda
          à jour.
        </Empty>
      ) : (
        list.map((o) => {
          const p = people.get(o.patientId)
          if (!p) return null
          return (
            <article className="offer-record" key={o.id}>
              <div className="case-head">
                <Link
                  className="inline-icon"
                  to={'/app/patients/' + p.id + '?onglet=famille&vue=offers'}
                >
                  <b>{patientName(p)}</b>
                  <ChevronRight size={14} />
                </Link>
                <span
                  className={
                    'badge ' +
                    (o.status === 'open'
                      ? 'status-waiting'
                      : o.status === 'booked'
                        ? 'status-confirmed'
                        : 'status-done')
                  }
                >
                  {offerStates[o.status]}
                </span>
              </div>
              <p className="hint">
                {o.choices[0].kind} · {o.choices[0].length} min
                {o.taskId && tasks.some((t) => t.id === o.taskId) ? ' · Liste d’attente' : ''}
              </p>
              <div className="offer-dates">
                {o.choices.map((s) => (
                  <Link className="inline-icon" key={key(s)} to={'/app/agenda?vue=jour&date=' + s.day}>
                    <Clock3 size={14} />
                    {slotLabel(s)}
                  </Link>
                ))}
              </div>
              {o.status === 'open' && (
                <div className="case-head">
                  <small>Jusqu’au {formatDay(o.expiresAt, "dd/LL/yyyy 'à' HH:mm")}</small>
                  <button className="link inline-icon" onClick={() => setRemove(o)}>
                    <Ban size={15} />
                    Retirer l’offre
                  </button>
                </div>
              )}
            </article>
          )
        })
      )}
      {remove && (
        <Confirm
          title="Retirer ces horaires ?"
          label="Retirer la proposition"
          danger
          onClose={() => setRemove(undefined)}
          onConfirm={async () => {
            await write('/offers/' + remove.id, 'DELETE')
            toast.success('Proposition retirée')
          }}
        >
          Les créneaux ne seront plus proposés à la famille. La tâche d’attente restera ouverte.
        </Confirm>
      )}
      {add && <OfferModal patient={patient} onClose={() => show(false)} />}
    </div>
  )
}

export function CancellationMatch() {
  const { clinic } = useWorkspace()
  const { tasks } = useTasks()
  const { visits, people } = useVisits()
  const number = tasks.filter(
    (t) =>
      !t.doneAt &&
      t.category === 'Liste d’attente' &&
      t.patientId &&
      !people.get(t.patientId)?.archivedAt &&
      openings(t, visits, clinic.settings).length > 0,
  ).length
  if (!number) return null
  return (
    <Link className="cancellation-match" to="/app/taches?vue=waiting">
      <CalendarPlus size={19} />
      <span>
        <b>Créneau libéré</b> · {number}{' '}
        {number === 1 ? 'patient en attente est disponible' : 'patients en attente sont disponibles'} sur
        un horaire annulé.
      </span>
      <ChevronRight size={17} />
    </Link>
  )
}
