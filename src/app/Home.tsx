import { ThemeButton, type Theme } from './Appearance'
import { DayBook, Spotlight } from './DayBook'
import { Box, Sun, ArrowUpRight } from 'lucide-react'
import { DailyCheck } from './Routine'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarPlus, ClipboardCheck, PhoneCall, Plus, UserPlus, Users } from 'lucide-react'
import { capitalize } from '../../shared/dates'
import { recalls, type Visit } from '../../shared/planning'
import { ErrorBox } from '../components/Controls'
import { useWorkspace } from './context'
import { FirstDay } from './FirstDay'
import { RecallList, TaskForm, TaskRow } from './Tasks'
import { useToday, useTasks } from './usePlanning'
import { VisitForm, VisitDetails } from './Visits'

export function Home({
  theme,
  customize,
  shortcuts,
}: {
  theme: Theme
  customize: () => void
  shortcuts: React.ReactNode
}) {
  const { identity, newPatient, patients, clinic } = useWorkspace()
  const { stamp, day, visits, people, error, isPending, list, waiting, seated, expected } = useToday()
  const { tasks, error: taskError } = useTasks()
  const [book, setBook] = useState(false),
    [selected, select] = useState<Visit>(),
    [add, setAdd] = useState(false)
  const live = [...seated, ...waiting, ...expected]
  const toDo = tasks.filter((t) => !t.doneAt)
  const call = recalls(patients, visits)
  const name = identity.user.name
    .trim()
    .replace(/^(?:Dr|Pr|Dre|Prof|Docteur)\.?\s+/i, '')
    .split(' ')[0]
  const firstTime = patients.length === 0
  const metrics = [
    { to: '/app/agenda?vue=jour', title: 'Rendez-vous', value: list.length },
    { to: '/app/accueil', title: 'En attente', value: waiting.length },
    { to: '/app/accueil', title: 'Au fauteuil', value: seated.length },
    { to: '/app/taches?vue=recall', title: 'À rappeler', value: call.length },
  ]
  return (
    <div className={'day-home theme-' + theme}>
      <header className={'seaside scene-' + theme}>
        <div>
          <p>
            <Sun size={17} />
            {capitalize(stamp.toFormat('cccc d LLLL yyyy'))}
          </p>
          <h1>
            {stamp.hour >= 18 ? 'Bonsoir' : 'Bonjour'}
            {name ? ', ' : ''}
            {name && <em>{name}.</em>}
          </h1>
          <div className="button-row">
            <button className="btn" aria-label="Nouveau rendez-vous" onClick={() => setBook(true)}>
              <CalendarPlus size={17} />
              <span>
                <span className="verb">Nouveau </span>rendez-vous
              </span>
            </button>
            <button className="btn light" aria-label="Nouveau patient" onClick={newPatient}>
              <UserPlus size={17} />
              <span>
                <span className="verb">Nouveau </span>patient
              </span>
            </button>
          </div>
        </div>
        <Link
          to="/app/plan"
          title="Cabinet en 3D"
          aria-label="Cabinet en 3D"
          className="scene-switch scene-plan"
        >
          <Box size={17} />
          <span>Cabinet en 3D</span>
        </Link>
        <ThemeButton onClick={customize} />
      </header>
      <ErrorBox error={error || taskError} />
      {shortcuts}
      {firstTime && clinic.role === 'owner' && <FirstDay />}
      <div className="overview-counts">
        {metrics.map(({ to, title, value }, i) => (
          <Link className="panel" to={to} key={title}>
            <span className={'glass-icon glass-' + i} aria-hidden="true" />
            <div>
              <b>{isPending ? '–' : value}</b>
              <small>{title}</small>
            </div>
            <ArrowUpRight size={16} />
          </Link>
        ))}
      </div>
      <div className="dashboard-layout">
        <DayBook
          today={day}
          visits={visits}
          loading={isPending}
          people={people}
          onVisit={select}
          live={live}
        />
        <aside className="stack">
          <Spotlight visits={live} people={people} onVisit={select} />
          <DailyCheck key={day} day={day} />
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
    </div>
  )
}
