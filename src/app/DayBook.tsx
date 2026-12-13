import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MoveRight,
  NotebookPen,
  NotepadText,
  RotateCcw,
} from 'lucide-react'
import { at, capitalize, formatDay } from '../../shared/dates'
import { patientName, type PatientSummary } from '../../shared/models'
import { isSkipped, timeText, type Visit } from '../../shared/planning'
import { Avatar, Empty, Working } from '../components/Controls'
import { useWorkspace } from './context'
import { VisitBadge, VisitForm } from './Visits'
import { VisitSession } from './SessionForm'

type DayProps = { visits: Visit[]; people: Map<string, PatientSummary>; onVisit: (visit: Visit) => void }
function dateName(day: string) {
  return capitalize(formatDay(day, 'cccc d LLLL'))
}
export function DayBook({
  today,
  visits,
  people,
  onVisit,
  loading,
  live,
}: { today: string; loading: boolean; live: Visit[] } & DayProps) {
  const [chosen, pick] = useState<string>()
  const [all, setAll] = useState(false)
  const [book, start] = useState(false)
  const day = chosen ?? today,
    isToday = day === today
  const date = at(day)
  const sunday = date.startOf('week').plus({ days: 6 })
  const week = Array.from({ length: 7 }, (_, i) => sunday.minus({ days: 6 - i }))
  const schedule = visits.filter((v) => v.patientId && !isSkipped(v))
  const counts = new Map<string, number>()
  for (const v of schedule) counts.set(v.day, (counts.get(v.day) ?? 0) + 1)
  const list = schedule.filter((v) => v.day === day)
  const done = list.filter((v) => v.status === 'done').length
  const queue = isToday && live.length && !all ? live : list
  function change(value: string) {
    pick(today === value ? undefined : value)
    setAll(false)
  }
  return (
    <section className="panel pad today-panel">
      <div className="section-title">
        <h2>
          {isToday ? 'La journée' : dateName(day)}
          <span className="day-count">{loading ? '…' : list.length}</span>
        </h2>
        <div className="day-briefing">
          <Link to={'/app/briefing?date=' + day} className="link inline-icon">
            <NotepadText size={15} />
            Briefing
          </Link>
          <Link to={'/app/agenda?vue=jour&date=' + day} className="link inline-icon">
            Agenda <ArrowUpRight size={16} />
          </Link>
        </div>
      </div>
      <div className="day-week">
        <button
          className="week-arrow"
          aria-label="Semaine précédente"
          disabled={day < '1900-01-08'}
          onClick={() => change(date.minus({ weeks: 1 }).toISODate()!)}
        >
          <ChevronLeft size={17} />
        </button>
        {week.map((d) => {
          const iso = d.toISODate()!,
            n = counts.get(iso) ?? 0
          return (
            <button
              key={iso}
              aria-current={iso === today ? 'date' : undefined}
              aria-description={dateName(iso) + ' · ' + n + ' rendez-vous'}
              aria-pressed={iso === day}
              onClick={() => change(iso)}
              disabled={iso < '1900-01-01' || iso > '2100-12-31'}
            >
              <span>{capitalize(d.toFormat('ccc').replace('.', ''))}</span>
              <b>{d.day}</b>
              <i className={n ? 'has' : 'free'} />
            </button>
          )
        })}
        <button
          className="week-arrow"
          aria-label="Semaine suivante"
          disabled={day > '2100-12-24'}
          onClick={() => change(date.plus({ weeks: 1 }).toISODate()!)}
        >
          <ChevronRight size={17} />
        </button>
      </div>
      <div className="day-summary">
        {!isToday ? (
          <button className="link" onClick={() => change(today)}>
            <RotateCcw size={14} />
            Aujourd’hui
          </button>
        ) : (
          <span>
            <CalendarCheck2 size={15} />
            {loading
              ? 'Chargement…'
              : list.length
                ? done +
                  ' séance' +
                  (done > 1 ? 's' : '') +
                  ' terminée' +
                  (done > 1 ? 's' : '') +
                  ' sur ' +
                  list.length
                : 'Aucune séance'}
          </span>
        )}
        {isToday && !!done && !!live.length ? (
          <button className="link" onClick={() => setAll(!all)}>
            {all ? 'Séances restantes' : 'Toute la journée'}
          </button>
        ) : (
          <button
            className="link"
            aria-label={'Planifier le ' + dateName(day)}
            onClick={() => start(true)}
          >
            <CalendarPlus size={14} />
            Planifier
          </button>
        )}
      </div>
      {loading ? (
        <Working />
      ) : queue.length ? (
        <div className="today-list">
          {queue.map((v) => {
            const p = people.get(v.patientId!)
            if (!p) return null
            return (
              <button key={v.id} data-status={v.status} onClick={() => onVisit(v)}>
                <time dateTime={v.day + 'T' + timeText(v.minute)}>
                  {timeText(v.minute)}
                  <small>{v.length} min</small>
                </time>
                <div className="person">
                  <Avatar size={41} portrait={p.portrait} color={p.number} name={patientName(p)} />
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
          title={isToday ? 'L’agenda est libre aujourd’hui' : 'Aucun rendez-vous ce jour-là'}
          action={
            <Link className="btn light sm" to={'/app/agenda?vue=semaine&date=' + day}>
              Voir la semaine <MoveRight size={16} />
            </Link>
          }
        >
          Sélectionnez un autre jour ou réservez une nouvelle séance.
        </Empty>
      )}
      {book && <VisitForm draft={{ day }} onClose={() => start(false)} />}
    </section>
  )
}

export function Spotlight({ visits, people, onVisit }: DayProps) {
  const { clinic } = useWorkspace()
  const [selected, select] = useState('')
  const [session, start] = useState<Visit>()
  const index = Math.max(
    0,
    visits.findIndex((v) => v.id === selected),
  )
  const visit = visits[index]
  const p = people.get(visit?.patientId ?? '')
  const seated = visit?.status === 'seated'
  const clinical = clinic.role !== 'assistant' && seated
  const move = (delta: number) => select(visits[(index + delta + visits.length) % visits.length].id)
  return (
    <>
      {p && visit && (
        <section className="spotlight">
          <div className="spot-head">
            <strong>
              <i />
              {seated ? 'En séance' : visit.status === 'waiting' ? 'En salle d’attente' : 'Au programme'}
            </strong>
            {visits.length > 1 && (
              <div>
                <button aria-label="Séance précédente" onClick={() => move(-1)}>
                  <ChevronLeft size={15} />
                </button>
                <button aria-label="Séance suivante" onClick={() => move(1)}>
                  <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>
          <Link key={visit.id} to={'/app/patients/' + p.id} className="spot-person">
            <Avatar color={p.number} portrait={p.portrait} name={patientName(p)} size={51} />
            <span>
              <b>{patientName(p)}</b>
              <small>
                {visit.kind} · Fauteuil {visit.chair}
              </small>
            </span>
            <ArrowUpRight size={19} />
          </Link>
          <div className="spot-foot">
            <span>
              <Clock3 size={15} />
              {timeText(visit.minute)} · {visit.length} min
            </span>
            <button type="button" onClick={() => (clinical ? start(visit) : onVisit(visit))}>
              {clinical ? (
                <>
                  <NotebookPen size={15} />
                  Fiche de séance
                </>
              ) : (
                <>
                  Voir le rendez-vous <ChevronRight size={14} />
                </>
              )}
            </button>
          </div>
        </section>
      )}
      {session && <VisitSession visit={session} onClose={() => start(undefined)} />}
    </>
  )
}
