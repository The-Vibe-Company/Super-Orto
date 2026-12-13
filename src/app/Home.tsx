import { ScreenButton, CallTicket } from './Reception'
import { TourStart, type Walkthrough } from './Discovery'
import { DailyCheck } from './Routine'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Armchair,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock3,
  ClipboardCheck,
  DoorOpen,
  Hourglass,
  PhoneCall,
  Plus,
  UserPlus,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { at, capitalize, formatDay } from '../../shared/dates'
import { patientName, type PatientSummary } from '../../shared/models'
import {
  isSkipped,
  recalls,
  states,
  timeText,
  type Visit,
  type VisitStatus,
} from '../../shared/planning'
import { Avatar, Empty, ErrorBox, Working } from '../components/Controls'
import { useAction, useWorkspace, useWrite } from './context'
import { ExampleButton } from './examples'
import { RecallList, TaskForm, TaskRow } from './Tasks'
import { useNow, useTasks, useVisits } from './usePlanning'
import { VisitBadge, VisitForm, VisitDetails } from './Visits'

function useToday() {
  const stamp = useNow(),
    day = stamp.toISODate()!
  const { visits, people, error, isPending } = useVisits()
  const dayVisits = visits.filter((v) => v.patientId && v.day === day)
  const list = dayVisits.filter((v) => !isSkipped(v))
  const done = list.filter((v) => v.status === 'done')
  const waiting = list
    .filter((v) => v.status === 'waiting')
    .sort((a, b) => (a.arrivedAt || '').localeCompare(b.arrivedAt || ''))
  const seated = list.filter((v) => v.status === 'seated')
  const expected = list.filter((v) => ['scheduled', 'confirmed'].includes(v.status))
  return {
    stamp,
    day,
    visits,
    people,
    error,
    isPending,
    dayVisits,
    list,
    done,
    waiting,
    seated,
    expected,
  }
}
export function Home({ tour }: { tour: Walkthrough }) {
  const { identity, newPatient, patients, clinic } = useWorkspace()
  const { stamp, day, visits, people, error, isPending, list, done, waiting, seated, expected } =
    useToday()
  const { tasks, error: taskError } = useTasks()
  const [book, setBook] = useState(false),
    [selected, select] = useState<Visit>(),
    [add, setAdd] = useState(false)
  const [all, setAll] = useState(false)
  const live = [...seated, ...waiting, ...expected]
  const queue = all || !live.length ? list : live
  const toDo = tasks.filter((t) => !t.doneAt)
  const call = recalls(patients, visits)
  const name = identity.user.name.trim().split(' ')[0]
  const firstTime = patients.length === 0
  const metrics = [
    {
      to: '/app/agenda?vue=jour',
      title: 'Rendez-vous',
      value: list.length,
      icon: CalendarDays,
      tone: 'blue',
    },
    { to: '/app/accueil', title: 'En attente', value: waiting.length, icon: Hourglass, tone: 'apricot' },
    { to: '/app/accueil', title: 'Au fauteuil', value: seated.length, icon: Armchair, tone: 'lilac' },
    {
      to: '/app/taches?vue=recall',
      title: 'À rappeler',
      value: call.length,
      icon: PhoneCall,
      tone: 'mint',
    },
  ]
  return (
    <>
      <header className="page-title greeting">
        <div>
          <p>{capitalize(stamp.toFormat('cccc d LLLL yyyy'))}</p>
          <h1>
            {stamp.hour >= 18 ? 'Bonsoir' : 'Bonjour'}
            {name ? ', ' + name : ''}
            <span>.</span>
          </h1>
        </div>
        <div className="button-row">
          <button className="btn light" onClick={newPatient}>
            <UserPlus size={17} />
            Nouveau patient
          </button>
          <button className="btn" onClick={() => setBook(true)}>
            <CalendarPlus size={17} />
            Nouveau rendez-vous
          </button>
        </div>
      </header>
      {!!identity.user.demoUntil && !firstTime && !tour.active && <TourStart tour={tour} />}
      {firstTime && clinic.role === 'owner' && (
        <section className="start-panel">
          <div>
            <h2>
              Faites le tour du <em>cabinet.</em>
            </h2>
            <p>
              Explorez une journée avec 16 patients fictifs, des séances et des tâches déjà prêtes. Vous
              pourrez tout retirer depuis les paramètres.
            </p>
            <div className="button-row">
              <ExampleButton />
              <Link to="/app/parametres?onglet=cabinet">
                Configurer mon cabinet <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      )}
      <ErrorBox error={error || taskError} />
      <div className="overview-counts">
        {metrics.map(({ to, title, value, icon: Icon, tone }) => (
          <Link className="panel" to={to} key={title}>
            <span className={'stat-symbol ' + tone}>
              <Icon size={20} />
            </span>
            <div>
              <b>{isPending ? '–' : value}</b>
              <small>{title}</small>
            </div>
            <ChevronRight size={16} />
          </Link>
        ))}
      </div>
      <DailyCheck key={day} day={day} />
      <div className="dashboard-layout">
        <section className="panel pad today-panel">
          <div className="section-title">
            <h2>
              <CalendarDays size={18} />
              La journée
            </h2>
            <Link to="/app/agenda?vue=jour" className="link inline-icon">
              Agenda <ArrowRight size={15} />
            </Link>
          </div>
          {!!list.length && (
            <div className="progress-day">
              <div className="progress-track">
                {list.map((v) => (
                  <i
                    key={v.id}
                    className={'p-' + v.status}
                    title={timeText(v.minute) + ' · ' + states[v.status]}
                  />
                ))}
              </div>
              <div>
                <span>
                  {done.length} sur {list.length} terminé{done.length === 1 ? '' : 's'}
                </span>
                {!!done.length && !!live.length && (
                  <button className="link" onClick={() => setAll(!all)}>
                    {all ? 'Séances restantes' : 'Toute la journée'}
                  </button>
                )}
              </div>
            </div>
          )}
          {isPending ? (
            <Working />
          ) : queue.length ? (
            <div className="today-list">
              {queue.map((v) => {
                const p = people.get(v.patientId!)
                if (!p) return null
                return (
                  <button key={v.id} onClick={() => select(v)}>
                    <time>
                      {timeText(v.minute)}
                      <small>{v.length} min</small>
                    </time>
                    <div className="person">
                      <Avatar size={37} color={p.number} name={patientName(p)} />
                      <div>
                        <b>{patientName(p)}</b>
                        <small>
                          {v.kind} · Fauteuil {v.chair}
                        </small>
                      </div>
                    </div>
                    <VisitBadge status={v.status} />
                    <ChevronRight size={16} />
                  </button>
                )
              })}
            </div>
          ) : (
            <Empty
              icon={CalendarDays}
              title="L’agenda est libre aujourd’hui"
              action={
                <Link className="btn light sm" to="/app/agenda">
                  Voir la semaine <ArrowRight size={15} />
                </Link>
              }
            >
              Sélectionnez un créneau pour réserver la prochaine séance.
            </Empty>
          )}
        </section>
        <aside className="stack">
          <section className="panel pad dashboard-aside">
            <div className="section-title">
              <h2>
                <ClipboardCheck size={18} />
                Tâches de l’équipe
              </h2>
              <button className="icon-btn" onClick={() => setAdd(true)} aria-label="Nouvelle tâche">
                <Plus size={18} />
              </button>
            </div>
            {toDo.length ? (
              toDo.slice(0, 4).map((t) => <TaskRow key={t.id} task={t} compact />)
            ) : (
              <p className="hint">Toutes les tâches sont à jour.</p>
            )}
            <Link className="inline-icon link" to="/app/taches">
              Toutes les tâches <ArrowRight size={15} />
            </Link>
          </section>
          <section className="panel pad dashboard-aside">
            <div className="section-title">
              <h2>
                <PhoneCall size={18} />
                Patients à rappeler
              </h2>
            </div>
            <RecallList limit={3} />
            <Link className="inline-icon link" to="/app/taches?vue=recall">
              Voir les relances <ArrowRight size={15} />
            </Link>
          </section>
          <Link className="panel pad person patient-register" to="/app/patients">
            <span className="stat-symbol blue">
              <Users size={20} />
            </span>
            <div>
              <b>Patientèle</b>
              <small>{patients.filter((p) => !p.archivedAt).length} dossiers en suivi</small>
            </div>
            <ArrowRight size={17} />
          </Link>
        </aside>
      </div>
      {selected && <VisitDetails item={selected} onClose={() => select(undefined)} />}
      {add && <TaskForm draft={{}} onClose={() => setAdd(false)} />}
      {book && <VisitForm draft={{ day }} onClose={() => setBook(false)} />}
    </>
  )
}
function Arrival({
  visit: v,
  patient: p,
  stamp,
  open,
}: {
  visit: Visit
  patient: PatientSummary
  stamp: ReturnType<typeof useNow>
  open: (v: Visit) => void
}) {
  const { busy, run, error } = useAction()
  const write = useWrite()
  const waiting = v.status === 'waiting',
    seated = v.status === 'seated'
  const since = seated ? v.startedAt : v.arrivedAt
  const elapsed = since ? Math.max(0, Math.floor(stamp.diff(at(since), 'minutes').minutes)) : 0
  const next: VisitStatus = waiting ? 'seated' : seated ? 'done' : 'waiting'
  const act = () =>
    run(async () => {
      const changed = await write<Visit>('/visits/' + v.id + '/status', 'PATCH', {
        status: next,
        version: v.version,
      })
      toast.success(patientName(p) + ' · ' + states[next])
      if (next === 'done') open(changed)
    })
  return (
    <article className="queue-card panel">
      <Link className="person" to={'/app/patients/' + p.id}>
        <Avatar color={p.number} name={patientName(p)} size={39} />
        <div>
          <b>{patientName(p)}</b>
          <small>
            {v.kind} · Fauteuil {v.chair}
          </small>
        </div>
        <ChevronRight size={16} />
      </Link>
      <div className="queue-time">
        <span>
          <Clock3 size={15} />
          {timeText(v.minute)} · {v.length} min
        </span>
        {since ? (
          <span className={waiting && elapsed >= 15 ? 'late' : ''}>
            {waiting ? 'Attente' : 'En séance'} · {elapsed} min
          </span>
        ) : (
          <VisitBadge status={v.status} />
        )}
      </div>
      {v.remark && <p className="hint">{v.remark}</p>}
      {waiting && <CallTicket visit={v} />}
      <ErrorBox error={error} />
      <div className="button-row">
        <button disabled={busy} className={'btn sm' + (seated ? ' light' : '')} onClick={act}>
          <Check size={15} />
          {waiting ? 'Installer' : seated ? 'Terminer' : 'Arrivé'}
        </button>
        <button className="btn plain sm" onClick={() => open(v)}>
          Détails
        </button>
      </div>
    </article>
  )
}
export function WaitingRoom() {
  const { stamp, day, dayVisits, people, error, isPending, waiting, seated, expected, done } = useToday()
  const [selected, select] = useState<Visit>()
  const [add, setAdd] = useState(false)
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
  return (
    <>
      <header className="page-title">
        <div>
          <h1>Salle d’attente</h1>
          <p>
            {capitalize(formatDay(day, 'cccc d LLLL'))} · {stamp.toFormat('HH:mm')} à Paris ·{' '}
            {done.length} séance{done.length === 1 ? ' terminée' : 's terminées'}
          </p>
        </div>
        <div className="button-row">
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
        <div className="queue-board">
          {columns.map(({ title, icon: Icon, items, empty, tone }) => (
            <section key={title}>
              <h2>
                <span className={'stat-symbol ' + tone}>
                  <Icon size={17} />
                </span>
                {title}
                <b>{items.length}</b>
              </h2>
              {!items.length && <p className="empty-lane">{empty}</p>}
              {items.map((v) => {
                const p = people.get(v.patientId!)
                return p && <Arrival key={v.id} patient={p} visit={v} stamp={stamp} open={select} />
              })}
            </section>
          ))}
        </div>
      )}
      {dayVisits.some((v) => v.status === 'done' || isSkipped(v)) && (
        <section className="panel pad completed-lane">
          <h2>Passages terminés, absences et annulations</h2>
          <div className="button-row">
            {dayVisits
              .filter((v) => v.status === 'done' || isSkipped(v))
              .map((v) => {
                const p = people.get(v.patientId!)
                return (
                  p && (
                    <button key={v.id} className="btn light sm" onClick={() => select(v)}>
                      {timeText(v.minute)} · {patientName(p)}
                      <VisitBadge status={v.status} />
                    </button>
                  )
                )
              })}
          </div>
        </section>
      )}
      {selected && <VisitDetails item={selected} onClose={() => select(undefined)} />}
      {add && (
        <VisitForm
          draft={{
            day,
            minute: Math.max(360, Math.min(1290, Math.ceil((stamp.hour * 60 + stamp.minute) / 5) * 5)),
          }}
          onClose={() => setAdd(false)}
        />
      )}
    </>
  )
}
