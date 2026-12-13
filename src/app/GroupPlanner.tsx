import { reasonFor, reasonNames, plannedPassages } from '../../shared/reasons'
import { splitTime } from '../../shared/passages'
import { PassagePicker } from './PassagePicker'
import { passageText } from '../lib/passageText'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDown,
  ArrowUp,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock3,
  Columns2,
  Download,
  ListOrdered,
  QrCode,
  UsersRound,
} from 'lucide-react'
import { at, formatDay, capitalize, today } from '../../shared/dates'
import { preferenceLabels, type Preference } from '../../shared/family'
import type { Household } from '../../shared/households'
import {
  groupDays,
  groupTime,
  distributeGroup,
  canRunTogether,
  type GroupMember,
  type GroupSearch,
} from '../../shared/groupVisits'
import { patientName, type PatientSummary } from '../../shared/models'
import { timeText, type Slot, type Visit } from '../../shared/planning'
import { iCalendar } from '../../shared/calendar'
import { Avatar, ErrorBox, Modal, Working } from '../components/Controls'
import { download } from '../lib/download'
import { useAction, useWorkspace, useWrite } from './context'
import { useNow, useVisits } from './usePlanning'
import '../styles/group-planner.css'

type Props = {
  home: Household
  members: PatientSummary[]
  onClose: () => void
  onShare: (home: Household) => void
}
type Choice = GroupMember & { enabled: boolean }
const weekdays = [
  'Tous les jours',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
  'Dimanche',
]
const durations = Array.from({ length: 47 }, (_, i) => 10 + i * 5)
function appointmentKey(slots: Slot[]) {
  return slots
    .map((s) =>
      [s.day, s.minute, s.chair, s.patientId, s.length, s.practitionerId, s.kind, passageText(s)].join(
        '/',
      ),
    )
    .join('|')
}
function Summary({ slots }: { slots: Slot[] }) {
  const { patients, clinic } = useWorkspace()
  return (
    <div className="siblings-summary">
      <strong>
        <CalendarDays size={17} />
        {capitalize(formatDay(slots[0].day, 'cccc d LLLL yyyy'))}
      </strong>
      {slots.map((s) => {
        const p = patients.find((p) => p.id === s.patientId)
        return (
          p && (
            <div key={s.patientId}>
              <span>
                <b>{timeText(s.minute)}</b>
                <small>{timeText(s.minute + s.length)}</small>
              </span>
              <Avatar name={patientName(p)} color={p.number} portrait={p.portrait} size={33} />
              <div>
                <b>{patientName(p)}</b>
                <small>
                  {s.kind} · {clinic.members.find((m) => m.id === s.practitionerId)?.name}
                </small>
                {splitTime(s) && <small>Passages · {passageText(s, s.minute)}</small>}
              </div>
              <small>Fauteuil {s.chair}</small>
            </div>
          )
        )
      })}
    </div>
  )
}
function GroupSuccess({
  home,
  slots,
  onShare,
  onClose,
}: {
  home: Household
  slots: Visit[]
  onShare: Props['onShare']
  onClose: () => void
}) {
  const day = slots[0].day
  return (
    <Modal
      title="Rendez-vous réservés"
      icon={CheckCircle2}
      onClose={onClose}
      footer={
        <>
          <button
            className="btn light"
            onClick={() => {
              onClose()
              onShare({ ...home, patientIds: slots.map((s) => s.patientId!) })
            }}
          >
            <QrCode size={16} />
            Partager l’agenda
          </button>
          <Link className="btn" to={'/app/agenda?vue=jour&date=' + day}>
            <CalendarDays size={16} />
            Voir la journée
          </Link>
        </>
      }
    >
      <div className="stack">
        <Summary slots={slots} />
        <p className="hint">
          Les {slots.length} rendez-vous sont inscrits dans l’agenda. Vous pouvez les modifier
          séparément. Aucun message n’a été envoyé.
        </p>
        <button
          className="link inline-icon"
          onClick={() =>
            download(
              iCalendar(slots),
              'text/calendar;charset=utf-8',
              'super-orto-rendez-vous-' + day + '.ics',
            )
          }
        >
          <Download size={15} />
          Calendrier sans les noms (.ics)
        </button>
      </div>
    </Modal>
  )
}

export function GroupPlanner({ home, members, onClose, onShare }: Props) {
  const { clinic, identity } = useWorkspace()
  const { visits, isPending, error: loadingError, refetch } = useVisits()
  const write = useWrite()
  const { run, error, busy, setError } = useAction()
  const { settings } = clinic
  const providers = clinic.members.filter((m) => m.role !== 'assistant')
  const [practitioner, choosePractitioner] = useState(
    providers.find((m) => m.id === identity.user.id)?.id ?? providers[0]?.id ?? '',
  )
  const [choices, setChoices] = useState<Choice[]>(() =>
    members.map((p, i) => {
      const kind =
        p.stage === 'consultation'
          ? 'Premier bilan'
          : p.stage === 'retention'
            ? 'Contention'
            : 'Contrôle'
      return {
        patientId: p.id,
        practitionerId: providers[i]?.id ?? '',
        kind,
        length: reasonFor(settings, kind).length,
        passages: plannedPassages(settings, kind, reasonFor(settings, kind).length) ?? null,
        enabled: true,
      }
    }),
  )
  const [filters, setFilters] = useState<GroupSearch>({
    from: today(),
    mode: 'consecutive',
    weekday: 0,
    preference: home.preference,
    chair: 0,
  })
  const [day, changeDay] = useState('')
  const [selected, select] = useState('')
  const [saved, booked] = useState<Visit[]>()
  const parallel = filters.mode === 'parallel'
  const requested = useMemo(
    () =>
      choices
        .filter((c) => c.enabled)
        .map(({ patientId, practitionerId, kind, length, passages }) => ({
          patientId,
          practitionerId: parallel ? practitionerId : practitioner,
          kind,
          length,
          passages,
        })),
    [choices, parallel, practitioner],
  )
  const stamp = useNow(),
    firstDay = stamp.toISODate()!,
    time = stamp.hour * 60 + stamp.minute
  const days = useMemo(
    () => groupDays(requested, filters, settings, visits, firstDay, time),
    [requested, filters, settings, visits, firstDay, time],
  )
  const focus = days.find((d) => d.day === day) || days[0]
  const picked = focus?.options.find((s) => appointmentKey(s) === selected)
  const span = groupTime(requested, parallel)
  const distribution = distributeGroup(
    requested,
    providers.map((m) => m.id),
  )
  const constrained = requested.length > settings.chairs || !distribution
  const providerConflict =
    requested.some(({ practitionerId }) => !providers.some((p) => p.id === practitionerId)) ||
    (parallel && !canRunTogether(requested))
  function reset() {
    select('')
    changeDay('')
    setError('')
  }
  function filter(changes: Partial<GroupSearch>) {
    reset()
    setFilters({ ...filters, ...changes })
    if (changes.mode === 'parallel')
      setChoices(
        choices.map((c) => ({
          ...c,
          practitionerId: distribution?.find((m) => m.patientId === c.patientId)?.practitionerId ?? '',
        })),
      )
  }
  function change(index: number, patch: Partial<Choice>) {
    reset()
    setChoices(choices.map((c, i) => (i === index ? { ...c, ...patch } : c)))
  }
  function move(i: number, offset: number) {
    const ordered = choices.slice()
    ordered.splice(i + offset, 0, ordered.splice(i, 1)[0])
    setChoices(ordered)
    reset()
  }
  function confirm() {
    if (!picked || busy) return
    void run(async () => {
      try {
        const result = await write<Visit[]>('/households/' + home.id + '/visits', 'POST', {
          version: home.version,
          mode: filters.mode,
          slots: picked,
        })
        booked(result)
      } catch (e) {
        await refetch()
        throw e
      }
    })
  }
  if (saved) return <GroupSuccess slots={saved} home={home} onShare={onShare} onClose={onClose} />
  return (
    <Modal
      wide="large"
      title="Planifier ensemble"
      icon={UsersRound}
      onClose={busy ? () => {} : onClose}
      footer={
        <>
          <div className="siblings-total">
            <Clock3 size={15} />
            {picked
              ? timeText(picked[0].minute) + ' – ' + timeText(picked[0].minute + span) + ' · '
              : ''}
            {span} min au cabinet
          </div>
          <button className="btn light" onClick={onClose} disabled={busy}>
            Annuler
          </button>
          <button
            className="btn"
            disabled={!picked || busy || providerConflict || !!loadingError}
            onClick={confirm}
          >
            <CalendarCheck2 size={16} />
            Réserver les {requested.length} rendez-vous
          </button>
        </>
      }
    >
      <div className="siblings-plan">
        <div>
          <div className="siblings-head">
            <h3>{home.label}</h3>
            <span>
              {requested.length} sur {choices.length}
            </span>
          </div>
          <div className="siblings-modes">
            <button aria-pressed={!parallel} onClick={() => filter({ mode: 'consecutive' })}>
              <ListOrdered size={16} />À la suite
            </button>
            <button
              aria-pressed={parallel}
              disabled={constrained}
              onClick={() => filter({ mode: 'parallel' })}
            >
              <Columns2 size={16} />
              En parallèle
            </button>
          </div>
          <p className="hint">
            {constrained
              ? requested.length > settings.chairs
                ? 'Les visites en parallèle demandent un fauteuil par personne.'
                : 'Pour arriver ensemble, ajoutez un praticien ou décalez ses passages ci-dessous.'
              : parallel
                ? 'Même heure d’arrivée, un fauteuil par patient. Les passages d’un même praticien doivent être distincts.'
                : 'Un seul praticien et un même fauteuil pour tout le groupe.'}
          </p>
          {!parallel && (
            <div className="siblings-filters">
              <label className="field">
                Praticien
                <select
                  value={practitioner}
                  onChange={(e) => {
                    choosePractitioner(e.target.value)
                    reset()
                  }}
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Fauteuil
                <select
                  value={filters.chair}
                  onChange={(e) => filter({ chair: Number(e.target.value) })}
                >
                  <option value={0}>Automatique</option>
                  {Array.from({ length: settings.chairs }, (_, i) => (
                    <option key={i} value={i + 1}>
                      Fauteuil {i + 1}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="sibling-rows">
            {choices.map((c, i) => {
              const p = members.find((p) => p.id === c.patientId)
              if (!p) return null
              const name = patientName(p)
              return (
                <div className="sibling-row" key={p.id}>
                  <div className="sibling-name">
                    <label>
                      <input
                        type="checkbox"
                        checked={c.enabled}
                        aria-label={'Inclure ' + name}
                        onChange={(e) => change(i, { enabled: e.target.checked })}
                      />
                      <Avatar name={name} portrait={p.portrait} color={p.number} size={31} />
                      <b>{name}</b>
                    </label>
                    {!parallel && (
                      <>
                        <button
                          className="icon-btn"
                          type="button"
                          aria-label={'Avancer ' + name}
                          onClick={() => move(i, -1)}
                          disabled={i === 0}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          className="icon-btn"
                          type="button"
                          aria-label={'Reculer ' + name}
                          onClick={() => move(i, 1)}
                          disabled={i === choices.length - 1}
                        >
                          <ArrowDown size={16} />
                        </button>
                      </>
                    )}
                  </div>
                  {c.enabled && (
                    <>
                      <div className="siblings-filters">
                        <select
                          aria-label={'Motif de ' + name}
                          value={c.kind}
                          onChange={(e) => {
                            const kind = e.target.value as Slot['kind']
                            const length = reasonFor(settings, kind).length
                            change(i, {
                              kind,
                              length,
                              passages: plannedPassages(settings, kind, length) ?? null,
                            })
                          }}
                        >
                          {reasonNames(settings, c.kind).map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                        <select
                          aria-label={'Durée pour ' + name}
                          value={c.length}
                          onChange={(e) => change(i, { length: Number(e.target.value), passages: null })}
                        >
                          {durations.map((n) => (
                            <option value={n} key={n}>
                              {n} min
                            </option>
                          ))}
                        </select>
                      </div>
                      <PassagePicker
                        value={c}
                        change={(passages) => change(i, { passages })}
                        template={plannedPassages(settings, c.kind, c.length)}
                      />
                      {parallel && (
                        <select
                          aria-label={'Praticien pour ' + name}
                          value={c.practitionerId}
                          onChange={(e) => change(i, { practitionerId: e.target.value })}
                        >
                          <option value="">Choisir un praticien</option>
                          {providers.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <div className="siblings-offers">
          <h3>
            <CalendarPlus size={18} />
            Créneaux communs
          </h3>
          <div className="siblings-period">
            <label className="field">
              À partir du
              <input
                type="date"
                min={firstDay}
                max="2100-12-31"
                value={filters.from}
                onChange={(e) => filter({ from: e.target.value })}
              />
            </label>
            <label className="field">
              Jours
              <select
                value={filters.weekday}
                onChange={(e) => filter({ weekday: Number(e.target.value) })}
              >
                {weekdays.map((label, i) =>
                  !i || settings.workdays.includes(i) ? (
                    <option key={i} value={i}>
                      {label}
                    </option>
                  ) : null,
                )}
              </select>
            </label>
            <label className="field">
              Horaire
              <select
                value={filters.preference}
                onChange={(e) => filter({ preference: e.target.value as Preference })}
              >
                {Object.entries(preferenceLabels).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {isPending ? (
            <Working />
          ) : loadingError ? (
            <ErrorBox error={loadingError} />
          ) : requested.length < 2 ? (
            <p className="hint">Cochez au moins deux dossiers à réunir.</p>
          ) : parallel && constrained ? (
            <p className="hint">Réduisez le groupe ou choisissez des visites à la suite.</p>
          ) : providerConflict ? (
            <p className="warning-line">
              Choisissez un praticien disponible pour chaque patient ou décalez ses passages.
            </p>
          ) : !focus ? (
            <div className="siblings-empty">
              <CalendarDays size={24} />
              <b>Aucune plage commune</b>
              <p>
                Sur les 60 jours de recherche, aucun créneau ne convient. Élargissez vos préférences ou
                modifiez la date de départ.
              </p>
              <button
                className="link"
                onClick={() => filter({ weekday: 0, preference: 'any', from: firstDay, chair: 0 })}
              >
                Voir toutes les disponibilités
              </button>
            </div>
          ) : (
            <>
              <div className="siblings-days">
                {days.map((d) => (
                  <button
                    type="button"
                    key={d.day}
                    aria-pressed={d.day === focus.day}
                    title={formatDay(d.day, 'cccc d LLLL yyyy')}
                    onClick={() => {
                      changeDay(d.day)
                      select('')
                      setError('')
                    }}
                  >
                    {formatDay(d.day, 'ccc')}
                    <b>{formatDay(d.day, 'dd')}</b>
                    {formatDay(d.day, 'LLL')}
                  </button>
                ))}
              </div>
              <div className="siblings-day-info">
                <b>{capitalize(formatDay(focus.day, 'cccc d LLLL'))}</b>
                <button
                  type="button"
                  className="link"
                  onClick={() => filter({ from: at(days.at(-1)!.day).plus({ days: 1 }).toISODate()! })}
                >
                  Jours suivants
                </button>
              </div>
              <div className="siblings-times">
                {focus.options
                  .filter(
                    (s, i) =>
                      i === 0 ||
                      s[0].minute % 30 === 0 ||
                      i === focus.options.length - 1 ||
                      appointmentKey(s) === selected,
                  )
                  .map((s) => (
                    <button
                      key={s[0].minute}
                      aria-pressed={appointmentKey(s) === selected}
                      onClick={() => {
                        select(appointmentKey(s))
                        setError('')
                      }}
                    >
                      {timeText(s[0].minute)}
                    </button>
                  ))}
              </div>
              <label className="field siblings-exact">
                Toutes les heures de départ
                <select
                  value={picked ? selected : ''}
                  onChange={(e) => {
                    select(e.target.value)
                    setError('')
                  }}
                >
                  <option value="">Choisir une heure</option>
                  {focus.options.map((s) => (
                    <option key={s[0].minute} value={appointmentKey(s)}>
                      {timeText(s[0].minute)} – {timeText(s[0].minute + span)}
                    </option>
                  ))}
                </select>
              </label>
              {picked ? (
                <Summary slots={picked} />
              ) : selected ? (
                <p className="warning-line">
                  La disponibilité a changé. Sélectionnez une nouvelle heure.
                </p>
              ) : (
                <p className="hint">
                  Choisissez une heure de départ pour vérifier le passage de chacun.
                </p>
              )}
            </>
          )}
          <ErrorBox error={error} />
          <p className="siblings-note">
            <Check size={16} />
            Les rendez-vous sont réservés ensemble. En cas de conflit, aucun ne sera créé.
          </p>
        </div>
      </div>
    </Modal>
  )
}
