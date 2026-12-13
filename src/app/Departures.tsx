import { Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import {
  Armchair,
  ArrowRight,
  Banknote,
  Bell,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleCheckBig,
  Clock3,
  DoorOpen,
  Eye,
  EyeOff,
  Hand,
  LockKeyhole,
  RotateCcw,
  Search,
  Ticket,
  UserRound,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { briefDay } from '../../shared/briefing'
import { at, capitalize, formatDay } from '../../shared/dates'
import {
  departureMinutes,
  departureReview,
  departureState,
  followUpTitle,
  futureVisits,
  sameReview,
  type Departure,
  type DepartureAction,
  type DepartureReview,
} from '../../shared/departures'
import { euros, quoteNumber, summarize, type AccountLine } from '../../shared/finance'
import { matchesPatient, patientName, reference, type PatientSummary } from '../../shared/models'
import { timeText, type Visit } from '../../shared/planning'
import { ticketNumber } from '../../shared/reception'
import { Avatar, Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { Mark } from '../components/Mark'
import { readRoomSetting } from '../lib/reception'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { useFinance } from './useCabinet'
import { useVisits, useNow } from './usePlanning'
import { VisitDetails, VisitForm } from './Visits'
import { VisitCards } from './screens'
import { PaymentForm } from './PaymentForm'
import '../styles/departures.css'

type Passage = { row: Departure; visit: Visit; patient: PatientSummary }
type Stage = ReturnType<typeof departureState>
type Moment = ReturnType<typeof useNow>
const privatePass = (v: Visit) =>
  v.ticket ? 'Ticket ' + ticketNumber(v.ticket) : 'Passage de ' + timeText(v.minute)
const when = (day: string, minute: number) =>
  capitalize(formatDay(day, 'ccc d LLL yyyy')) + ' à ' + timeText(minute)
const time = (stamp: string | null) => (stamp ? at(stamp).toFormat('HH:mm') : '')
const path = (visit: Visit) => '/visits/' + visit.id + '/departure'
const snapshot = (row: Departure) => ({ visitVersion: row.visitVersion, previous: row.previous })
const active = (r: Departure) => r.action !== 'finish'

function status(row: Departure, state: Stage) {
  switch (state) {
    case 'mine':
      return 'Vous · jusqu’à ' + time(row.expiresAt)
    case 'busy':
      return (row.author || 'Équipe') + ' · jusqu’à ' + time(row.expiresAt)
    case 'finished':
      return (row.author || 'Équipe') + ' · ' + time(row.createdAt)
    default:
      return 'En attente'
  }
}

function PaperTicket({ visit }: { visit?: Visit }) {
  return (
    <div className="exit-stub" aria-hidden="true">
      <i />
      <i />
      <div>
        <span>
          <Mark /> Super Orto
        </span>
        {visit ? (
          <>
            <b>{formatDay(visit.day, 'd LLLL')}</b>
            <em>{timeText(visit.minute).replace(':', ' h ')}</em>
          </>
        ) : (
          <>
            <b>À bientôt</b>
            <em>au cabinet</em>
          </>
        )}
        <strong>
          <Check size={20} strokeWidth={3} />
        </strong>
        <u />
      </div>
    </div>
  )
}

type CheckProps = {
  pass: Passage
  next?: Visit
  review: DepartureReview
  stamp: Moment
  stage: Stage
  ready: boolean
  onClose: () => void
}
function FinalCheck({
  pass: { row, patient, visit },
  next,
  review,
  stamp,
  stage,
  ready,
  onClose,
}: CheckProps) {
  const [saved] = useState(() => ({
    base: snapshot(row),
    review,
    next,
    task: row.openTaskId,
    patient: patientName(patient),
  }))
  const { run, error, busy } = useAction()
  const write = useWrite()
  const [remind, enable] = useState(false)
  const [date, choose] = useState(() => stamp.plus({ days: 1 }).toISODate()!)
  const title = followUpTitle(saved.review)
  const stale =
    !ready ||
    saved.base.previous !== row.previous ||
    saved.base.visitVersion !== row.visitVersion ||
    !sameReview(saved.review, review) ||
    row.openTaskId !== saved.task ||
    stage === 'busy' ||
    stage === 'finished'
  const min = stamp.toISODate()!,
    max = stamp.plus({ years: 1 }).toISODate()!
  function save() {
    if (stale || busy) return
    void run(async () => {
      await write(path(visit), 'POST', {
        ...saved.base,
        action: 'finish',
        review: saved.review,
        reminderOn: remind ? date : null,
      })
      toast.success(remind ? 'Départ terminé et rappel ajouté aux tâches' : 'Départ terminé')
      onClose()
    })
  }
  return (
    <Modal
      title="Finaliser le départ"
      icon={Ticket}
      onClose={onClose}
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={onClose}>
            Annuler
          </button>
          <button
            className="btn"
            type="button"
            onClick={save}
            disabled={busy || stale || (remind && (!date || date < min || date > max))}
          >
            <Check size={17} />
            Confirmer le départ
          </button>
        </>
      }
    >
      <div className="exit-review">
        <h3>{saved.patient}</h3>
        <dl>
          <div>
            <dt>Prochain rendez-vous</dt>
            <dd>{saved.next ? when(saved.next.day, saved.next.minute) : 'Aucun rendez-vous prévu'}</dd>
          </div>
          <div>
            <dt>Échéances à régler</dt>
            <dd>{euros(saved.review.due)}</dd>
          </div>
        </dl>
        {stale ? (
          <p role="alert" className="warning-line">
            La situation a changé. Fermez puis relisez le départ avant de confirmer.
          </p>
        ) : saved.task ? (
          <p className="exit-alert">
            <Bell size={16} />
            Un rappel est déjà ouvert dans les tâches du dossier.
          </p>
        ) : (
          title && (
            <div className="exit-remind">
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={remind}
                  disabled={busy}
                  onChange={(e) => enable(e.target.checked)}
                />
                Créer un rappel pour l’équipe
              </label>
              <p>{title}</p>
              {remind && (
                <label className="field">
                  Date du rappel
                  <input
                    type="date"
                    min={min}
                    max={max}
                    required
                    value={date}
                    disabled={busy}
                    onChange={(e) => choose(e.target.value)}
                  />
                </label>
              )}
            </div>
          )
        )}
        <p className="hint">
          Cette validation clôt le passage à l’accueil. Les échéances en cours restent ouvertes. Aucun
          message n’est envoyé.
        </p>
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}

function Details({
  pass,
  visits,
  stamp,
  after,
}: {
  pass: Passage
  visits: Visit[]
  stamp: Moment
  after: () => void
}) {
  const { row, patient: p, visit: v } = pass
  const {
    clinic,
    identity: { user },
  } = useWorkspace()
  const { run, error, busy } = useAction()
  const write = useWrite()
  const billing = useFinance(p.id)
  const day = stamp.toISODate()!
  const { lines, due, balance } = summarize(billing.ledger, day)
  const open = lines.filter((line) => line.due > 0)
  const soon = lines
    .filter((l) => l.balance > 0 && l.next)
    .map((l) => l.next!.date)
    .sort()[0]
  const upcoming = futureVisits(visits, p.id, stamp)
  const next = upcoming[0]
  const stage = departureState(row, user.id, stamp.toMillis())
  const done = stage === 'finished',
    mine = stage === 'mine',
    locked = stage === 'busy'
  const [dialog, show] = useState<'new' | 'finish' | ''>('')
  const [detail, view] = useState<Visit>()
  const [selected, card] = useState<Visit[]>()
  const [charge, pay] = useState<AccountLine>()
  const [reopening, reopen] = useState<ReturnType<typeof snapshot>>()
  useEffect(() => {
    // Do not reopen an interrupted booking or charge if a colleague later releases the passage.
    if (locked || done) {
      pay(undefined)
      show((open) => (open === 'new' ? '' : open))
      if (locked) view(undefined)
    }
    if (!done) reopen(undefined)
  }, [locked, done])
  const dossier = '/app/patients/' + p.id
  const target = p.nextCheck && p.nextCheck > day ? p.nextCheck : day
  const doctor = clinic.members.some((m) => m.id === v.practitionerId) ? v.practitionerId : null
  const chair = Math.min(v.chair, clinic.settings.chairs)
  const blocked = busy || locked || done
  const fresh = !billing.isPending && !billing.error && p.version === row.patientVersion
  const allClear = next && due === 0
  function claim(action: Extract<DepartureAction, 'take' | 'release'>) {
    void run(async () => {
      await write(path(v), 'POST', { ...snapshot(row), action })
      toast.success(
        action === 'take'
          ? 'Départ pris en charge pour ' + departureMinutes + ' minutes'
          : 'Départ rendu à l’équipe',
      )
    })
  }
  return (
    <div className="panel exit-ticket">
      <div className="exit-lead">
        <div aria-hidden="true" className="exit-waves" />
        <PaperTicket visit={next} />
        <div className="exit-who">
          <span className={'exit-badge ' + stage}>
            {done ? <CheckCheck size={15} /> : locked ? <LockKeyhole size={13} /> : <Clock3 size={14} />}
            {done ? 'Terminé · ' : locked ? 'En charge · ' : ''}
            {status(row, stage)}
          </span>
          <h2>{patientName(p)}</h2>
          <p>
            <Link to={dossier}>
              {reference(p.number)} <ArrowRight size={14} />
            </Link>
            <span>
              <Armchair size={15} />
              Fauteuil {v.chair}
            </span>
            <span>
              {timeText(v.minute)} · {v.kind}
            </span>
          </p>
        </div>
      </div>
      <div className="exit-body">
        {locked && (
          <div className="exit-alert">
            <LockKeyhole size={17} />
            Un autre membre de l’équipe s’occupe de ce départ. Vous pouvez consulter les informations.
          </div>
        )}
        {done ? (
          <div className="exit-history">
            <h3>
              <CircleCheckBig size={19} />
              Départ terminé
            </h3>
            <p>
              Au moment du départ, le {formatDay(row.createdAt!)} à {time(row.createdAt)}
            </p>
            <dl>
              <div>
                <dt>Rendez-vous prévu</dt>
                <dd>
                  {row.nextDay && row.nextMinute !== null ? when(row.nextDay, row.nextMinute) : 'Aucun'}
                </dd>
              </div>
              <div>
                <dt>Reste à régler à cette date</dt>
                <dd>{euros(row.due ?? 0)}</dd>
              </div>
              {row.reminderOn && (
                <div>
                  <dt>Rappel créé pour le</dt>
                  <dd>{formatDay(row.reminderOn)}</dd>
                </div>
              )}
            </dl>
          </div>
        ) : (
          <div className="exit-meter" aria-label="Points vérifiés">
            <span className={next ? 'ok' : ''}>{next ? <Check size={14} /> : '1'} </span>Rendez-vous
            <i className={next ? 'ok' : ''} />
            <span className={fresh && !due ? 'ok' : ''}>
              {fresh && !due ? <Check size={14} /> : '2'}
            </span>
            Échéances
            <i className={fresh && allClear ? 'ok' : ''} />
            <span>3</span>Départ
          </div>
        )}
        <div className="exit-point">
          <div className="exit-pict">
            <CalendarDays size={21} />
          </div>
          <section>
            <span>{done ? 'Prochain rendez-vous actuel' : 'Prochain rendez-vous'}</span>
            <h3>{next ? when(next.day, next.minute) : 'Aucun rendez-vous prévu'}</h3>
            <p>
              {next
                ? next.kind + ' · ' + next.length + ' min · Fauteuil ' + next.chair
                : p.nextCheck
                  ? 'Contrôle indiqué au dossier le ' + formatDay(p.nextCheck)
                  : 'Vous pouvez choisir un créneau ou prévoir un rappel.'}
            </p>
            <div className="button-row">
              {next && (
                <button className="btn sm light" onClick={() => card(upcoming)}>
                  <Ticket size={16} />
                  Carte de rendez-vous
                </button>
              )}
              {next && !locked && (
                <button className="btn plain sm" onClick={() => view(next)}>
                  Détails
                </button>
              )}
              {!locked && !done && (
                <button
                  className={'btn sm ' + (next ? 'plain' : 'light')}
                  onClick={() => show('new')}
                  disabled={busy}
                >
                  <CalendarPlus size={16} />
                  {next ? 'Ajouter un rendez-vous' : 'Planifier un rendez-vous'}
                </button>
              )}
              {!next && !locked && !done && (
                <Link
                  className="btn plain sm"
                  to={'/app/disponibilites?date=' + target}
                  state={{ patientId: p.id, kind: 'Contrôle', doctor, chair }}
                >
                  Voir la semaine
                </Link>
              )}
            </div>
          </section>
        </div>
        {!done && (
          <div className="exit-point">
            <div className={'exit-pict ' + (due ? 'amber' : 'mint')}>
              <Banknote size={22} />
            </div>
            <section>
              <span>Échéances du dossier</span>
              {billing.isPending ? (
                <Working />
              ) : billing.error ? (
                <ErrorBox error={billing.error} />
              ) : (
                <>
                  <h3>{due ? euros(due) + ' à régler' : 'Rien à régler aujourd’hui'}</h3>
                  {due > 0 ? (
                    <p>
                      Montant exigible à ce jour sur{' '}
                      {open.length > 1 ? open.length + ' devis' : 'un devis'}.
                    </p>
                  ) : (
                    <p>
                      {soon
                        ? 'Prochaine échéance le ' + formatDay(soon) + ' · Solde total ' + euros(balance)
                        : 'Aucune échéance en cours.'}
                    </p>
                  )}
                  {open.length > 0 && !locked && (
                    <div className="exit-charges">
                      {open.map((line) => (
                        <div key={line.quote.id}>
                          <span>
                            {quoteNumber(line.quote.number)} · {euros(line.due)}
                          </span>
                          <button
                            type="button"
                            className="btn sm light"
                            onClick={() => pay(line)}
                            disabled={busy}
                          >
                            <Banknote size={16} />
                            Enregistrer un règlement
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
              <Link to={dossier + '?onglet=finances'} className="exit-more">
                Voir les honoraires <ArrowRight size={14} />
              </Link>
            </section>
          </div>
        )}
        {row.openTaskId && (
          <Link className="exit-alert" to={dossier + '?onglet=taches'}>
            <Bell size={17} />
            Un rappel est déjà ouvert pour ce départ.
            <ArrowRight size={15} />
          </Link>
        )}
        <ErrorBox error={error} />
        <footer>
          {done ? (
            <>
              <button className="btn light" disabled={busy} onClick={() => reopen(snapshot(row))}>
                <RotateCcw size={16} />
                Rouvrir le départ
              </button>
              <button className="btn" onClick={after}>
                Retour à la file
                <ArrowRight size={16} />
              </button>
            </>
          ) : locked ? (
            <Link className="btn light" to={dossier}>
              <UserRound size={16} />
              Voir le dossier
            </Link>
          ) : (
            <>
              <button
                className="btn light"
                disabled={busy}
                onClick={() => claim(mine ? 'release' : 'take')}
              >
                <Hand size={17} />
                {mine ? 'Rendre à l’équipe' : 'Je m’en occupe'}
              </button>
              <button className="btn" disabled={blocked || !fresh} onClick={() => show('finish')}>
                Finaliser le départ
                <ArrowRight size={16} />
              </button>
            </>
          )}
        </footer>
      </div>
      {dialog === 'new' && !locked && !done && (
        <VisitForm
          fixedPatient
          draft={{ patientId: p.id, kind: 'Contrôle', chair, practitionerId: doctor, day: target }}
          onClose={() => show('')}
        />
      )}
      {charge && !locked && !done && <PaymentForm line={charge} onClose={() => pay(undefined)} />}
      {detail && !locked && <VisitDetails item={detail} onClose={() => view(undefined)} />}
      {selected && (
        <Suspense fallback={<Working />}>
          <VisitCards patientId={p.id} slots={selected} onClose={() => card(undefined)} />
        </Suspense>
      )}
      {dialog === 'finish' && (
        <FinalCheck
          ready={fresh}
          pass={pass}
          stamp={stamp}
          stage={stage}
          next={next}
          review={departureReview(p.version, next, due)}
          onClose={() => show('')}
        />
      )}
      {reopening && (
        <Confirm
          title="Rouvrir le départ ?"
          label="Rouvrir"
          onClose={() => reopen(undefined)}
          onConfirm={async () => {
            await write(path(v), 'POST', { ...reopening, action: 'reopen' })
            toast.success('Départ remis dans la file')
          }}
        >
          Le passage reviendra dans la file à traiter. Les rendez-vous, les écritures et les rappels déjà
          créés seront conservés.
        </Confirm>
      )}
    </div>
  )
}

function Queue({
  day,
  stamp,
  requested,
  masked,
  reveal,
}: {
  day: string
  stamp: Moment
  requested?: string
  masked: boolean
  reveal: () => void
}) {
  const {
    identity: { user },
  } = useWorkspace()
  const { visits, people, isPending, error } = useVisits()
  const queue = useLiveResource<Departure[]>('/departures?date=' + day, 20_000)
  const [picked, select] = useState(requested)
  const [completed, history] = useState(false)
  const [query, filter] = useState('')
  const passes = useMemo(() => {
    const index = new Map(
      visits.filter((v) => v.day === day && v.status === 'done').map((v) => [v.id, v]),
    )
    const result: Passage[] = []
    for (const row of queue.data ?? []) {
      const visit = index.get(row.visitId),
        patient = people.get(row.patientId)
      if (
        !visit ||
        !patient ||
        patient.archivedAt ||
        visit.patientId !== patient.id ||
        visit.version !== row.visitVersion
      )
        continue
      result.push({ row, patient, visit })
    }
    return result
  }, [queue.data, visits, people, day])
  const chosen = picked ? passes.find((item) => item.visit.id === picked) : undefined
  const past = chosen ? !active(chosen.row) : completed
  const waiting = passes.filter((p) => active(p.row))
  const finished = passes.filter((p) => !active(p.row)).reverse()
  const group = past ? finished : waiting
  const list = masked || !query ? group : group.filter((item) => matchesPatient(item.patient, query))
  const selected = !picked ? list[0] : list.find((item) => item.visit.id === picked)
  useEffect(() => {
    // Once a row has been shown never retarget an open dialog to another person.
    if (!picked && selected) select(selected.visit.id)
  }, [picked, selected])
  useEffect(() => {
    if (masked) filter('')
  }, [masked])
  function chooseGroup(past: boolean) {
    history(past)
    filter('')
    select((past ? finished : waiting)[0]?.visit.id)
  }
  if (queue.isPending || isPending) return <Working />
  if (error || queue.error) return <ErrorBox error={error || queue.error} />
  if (!passes.length)
    return (
      <div className="panel">
        <Empty
          title="La file est vide"
          icon={DoorOpen}
          action={
            <Link className="btn light" to="/app/accueil">
              Salle d’attente
              <ArrowRight size={16} />
            </Link>
          }
        >
          Les séances terminées au cabinet apparaissent ici le jour du rendez-vous.
        </Empty>
      </div>
    )
  return (
    <div className="exit-desk">
      <aside className="panel exit-line" aria-label="File des départs">
        <div className="exit-tabs">
          <button onClick={() => chooseGroup(false)} aria-pressed={!past}>
            À traiter <b>{waiting.length}</b>
          </button>
          <button onClick={() => chooseGroup(true)} aria-pressed={past}>
            Terminés <b>{finished.length}</b>
          </button>
        </div>
        {!masked && (group.length > 4 || query) && (
          <label className="exit-search">
            <Search size={16} />
            <input
              type="search"
              value={query}
              aria-label="Filtrer les départs"
              placeholder="Nom, dossier…"
              onChange={(e) => {
                history(past)
                filter(e.target.value)
                select(undefined)
              }}
            />
            {query && (
              <button
                type="button"
                className="icon-btn"
                aria-label="Effacer le filtre"
                onClick={() => {
                  filter('')
                  select(undefined)
                }}
              >
                <X size={15} />
              </button>
            )}
          </label>
        )}
        {list.length === 0 ? (
          <p className="exit-none">
            {query && !masked
              ? 'Aucun résultat'
              : past
                ? 'Aucun départ terminé'
                : 'Plus personne en attente'}
          </p>
        ) : (
          <>
            <select
              className="exit-dropdown"
              aria-label={past ? 'Départ terminé' : 'Passage à traiter'}
              value={selected?.visit.id ?? ''}
              onChange={(e) => select(e.target.value)}
            >
              {!selected && <option value="">Sélectionner un passage</option>}
              {list.map(({ patient, visit }) => (
                <option key={visit.id} value={visit.id}>
                  {masked ? privatePass(visit) : patientName(patient) + ' · ' + timeText(visit.minute)} ·
                  Fauteuil {visit.chair}
                </option>
              ))}
            </select>
            <div className="exit-rows">
              {list.map(({ visit, patient, row }) => {
                const stage = departureState(row, user.id, stamp.toMillis())
                return (
                  <button
                    key={visit.id}
                    aria-pressed={selected?.visit.id === visit.id}
                    className="exit-row"
                    onClick={() => select(visit.id)}
                  >
                    {masked ? (
                      <span className="exit-anon">
                        <Ticket size={18} />
                      </span>
                    ) : (
                      <Avatar
                        name={patientName(patient)}
                        portrait={patient.portrait}
                        color={patient.number}
                        size={38}
                      />
                    )}
                    <span>
                      <strong>{masked ? privatePass(visit) : patientName(patient)}</strong>
                      <small>
                        {timeText(visit.minute)} · Fauteuil {visit.chair}
                      </small>
                      {stage !== 'waiting' && (
                        <small className={'exit-flag ' + stage}>
                          {masked
                            ? stage === 'finished'
                              ? 'Terminé'
                              : 'En charge'
                            : status(row, stage)}
                        </small>
                      )}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                )
              })}
            </div>
          </>
        )}
        <div className="exit-progress">
          <span>
            <CheckCheck size={16} />
            {finished.length} sur {passes.length} {finished.length > 1 ? 'terminés' : 'terminé'}
          </span>
          <progress aria-label="Départs terminés" max={passes.length} value={finished.length} />
        </div>
      </aside>
      {selected ? (
        masked ? (
          <div className="panel exit-secret">
            <Empty
              icon={EyeOff}
              title="Mode discret"
              action={
                <button className="btn" onClick={reveal}>
                  <Eye size={16} />
                  Afficher le passage
                </button>
              }
            >
              Les identités et les informations du dossier sont masquées.
            </Empty>
          </div>
        ) : (
          <Details
            key={selected.visit.id + '/' + selected.visit.version}
            pass={selected}
            visits={visits}
            stamp={stamp}
            after={() => chooseGroup(false)}
          />
        )
      ) : (
        <div className="panel exit-secret">
          {query && !masked ? (
            <Empty
              icon={Search}
              title="Aucun départ trouvé"
              action={
                <button className="btn light" onClick={() => chooseGroup(past)}>
                  Effacer la recherche
                </button>
              }
            />
          ) : picked && !chosen ? (
            <Empty
              icon={DoorOpen}
              title="Ce passage n’est plus disponible"
              action={
                <button className="btn light" onClick={() => chooseGroup(false)}>
                  Retour à la file
                </button>
              }
            />
          ) : past ? (
            <Empty
              icon={Ticket}
              title="Aucun départ terminé"
              action={
                <button className="btn light" onClick={() => chooseGroup(false)}>
                  Voir les passages à traiter
                </button>
              }
            />
          ) : (
            <Empty
              icon={CircleCheckBig}
              title="Tous les départs sont traités"
              action={
                <button className="btn light" onClick={() => chooseGroup(true)}>
                  Voir les départs terminés
                </button>
              }
            >
              Les prochaines séances terminées apparaîtront ici.
            </Empty>
          )}
        </div>
      )}
    </div>
  )
}

export default function Departures() {
  const stamp = useNow(),
    today = stamp.toISODate()!
  const { key, state } = useLocation()
  const [params, change] = useSearchParams()
  const date = briefDay.safeParse(params.get('date')).data
  const day = date && date < today ? date : today
  const [discreet] = useState(() => readRoomSetting('mask', 'no') === 'yes')
  const [masked, hide] = useState(discreet)
  useEffect(() => {
    function reset() {
      if (document.hidden && discreet) hide(true)
    }
    document.addEventListener('visibilitychange', reset)
    return () => document.removeEventListener('visibilitychange', reset)
  }, [discreet])
  function go(date: string) {
    if (!briefDay.safeParse(date).success || date > today) return
    if (discreet) hide(true)
    change(date === today ? {} : { date })
  }
  return (
    <div className="departures">
      <header className="page-title">
        <div>
          <h1>Départs</h1>
          <p>{capitalize(formatDay(day, 'cccc d LLLL yyyy'))} · Passage à l’accueil</p>
        </div>
        <div className="button-row">
          <button className="btn light" aria-pressed={masked} onClick={() => hide(!masked)}>
            {masked ? (
              <>
                <Eye size={16} />
                Afficher les détails
              </>
            ) : (
              <>
                <EyeOff size={16} />
                Masquer les détails
              </>
            )}
          </button>
          <Link to="/app/accueil" className="btn light">
            <DoorOpen size={16} />
            Salle d’attente
          </Link>
        </div>
      </header>
      <div className="exit-date">
        <button
          className="icon-btn"
          aria-label="Jour précédent"
          disabled={day <= '1900-01-01'}
          onClick={() => go(at(day).minus({ days: 1 }).toISODate()!)}
        >
          <ChevronLeft size={17} />
        </button>
        <input
          type="date"
          aria-label="Jour des départs"
          min="1900-01-01"
          max={today}
          value={day}
          onChange={(e) => go(e.target.value)}
        />
        <button
          className="icon-btn"
          aria-label="Jour suivant"
          disabled={day >= today}
          onClick={() => go(at(day).plus({ days: 1 }).toISODate()!)}
        >
          <ChevronRight size={17} />
        </button>
        {day !== today && (
          <button className="btn plain sm" onClick={() => go(today)}>
            Aujourd’hui
          </button>
        )}
      </div>
      <Queue
        key={key + day}
        day={day}
        stamp={stamp}
        requested={typeof state?.visit === 'string' ? state.visit : undefined}
        masked={masked}
        reveal={() => hide(false)}
      />
    </div>
  )
}
