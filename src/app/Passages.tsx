import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarCheck,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  Play,
  Route,
  Table2,
  UserRound,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { briefDay } from '../../shared/briefing'
import { at, capitalize, formatDay } from '../../shared/dates'
import { patientName, reference, type PatientSummary } from '../../shared/models'
import { isSkipped, states, timeText, type EventDraft, type Visit } from '../../shared/planning'
import { doctorTimes } from '../../shared/passages'
import { ErrorBox, Modal, Working } from '../components/Controls'
import { csv } from '../lib/csv'
import { download } from '../lib/download'
import { cursorFor, roundsFor, stepAt, type Rounds, type Round } from '../passages/rounds'
import { illustratedDay, practiceName } from '../passages/sample'
import { RouteBoard, duration } from '../passages/RouteBoard'
import { useAction, useWorkspace } from './context'
import { downloadReport } from './Reports'
import { useNow, useVisits } from './usePlanning'
import { VisitDetails, VisitForm } from './Visits'
import '../styles/rounds.css'

const seatNumber = (u: Round) => 'F' + u.chair
const range = (start: number, end: number) => timeText(start) + ' – ' + timeText(end)
const dayLink = (day: string) => '/app/agenda?vue=jour&date=' + day
const identifier = (v: Visit, people: Map<string, PatientSummary>) => {
  const patient = v.patientId && people.get(v.patientId)
  return patient ? reference(patient.number) : v.patientId ? 'Rendez-vous' : 'Plage bloquée'
}
function ScheduleReport({
  board,
  people,
  doctor,
  close,
}: {
  board: Rounds
  people: Map<string, PatientSummary>
  doctor: string
  close: () => void
}) {
  const { clinic, identity } = useWorkspace()
  const { run, error, busy } = useAction()
  const columns = ['Passage', 'F.', 'Dossier', 'Séance', 'Partie']
  const rows = board.sequence.map((item) => [
    range(item.start, item.end),
    seatNumber(item),
    identifier(item.visit, people),
    range(item.visit.minute, item.visit.minute + item.visit.length),
    item.part + ' / ' + item.total,
  ])
  const detail = [
    board.assigned.length + ' rendez-vous',
    duration(board.practitionerMinutes) + ' de temps praticien',
    duration(board.chairMinutes) + ' au fauteuil',
  ]
  if (board.block) detail.push(duration(board.block) + ' d’indisponibilité')
  const file = 'passages-' + board.day
  function save(format: 'pdf' | 'csv') {
    void run(async () => {
      if (format === 'csv')
        download(
          csv([
            ['Date', 'Praticien', ...columns],
            ...rows.map((row) => [formatDay(board.day), doctor, ...row]),
          ]),
          'text/csv;charset=utf-8',
          file + '.csv',
        )
      else
        await downloadReport(
          {
            title: 'Passages du praticien',
            subtitle: capitalize(formatDay(board.day, 'cccc d LLLL yyyy')) + ' · ' + doctor,
            clinic,
            author: identity.user.name,
            blocks: [
              { text: detail.join(' · '), highlight: true },
              { columns, rows, widths: [25, 9, 23, 25, 18] },
            ],
            notice:
              'Horaires planifiés à Paris. Les heures de passage ne constituent pas un relevé de présence. Document réservé à l’équipe.',
          },
          file,
        )
      toast.success('Planning téléchargé')
      close()
    })
  }
  return (
    <Modal title="Exporter les passages" icon={FileDown} onClose={close}>
      <div className="stack">
        <strong>
          {doctor} · {formatDay(board.day)} · {rows.length} ligne{rows.length > 1 ? 's' : ''}
        </strong>
        <p className="hint">
          Les patients sont identifiés par leurs numéros de dossier. Le nom, le motif et les remarques
          restent dans le cabinet. Les séances annulées ou manquées sont exclues.
        </p>
        <ErrorBox error={error} />
        <div className="button-row">
          <button
            className="btn light"
            type="button"
            disabled={busy || !rows.length}
            onClick={() => save('csv')}
          >
            <Table2 size={16} />
            Télécharger le CSV
          </button>
          <button
            className="btn"
            type="button"
            disabled={busy || !rows.length}
            onClick={() => save('pdf')}
          >
            <FileText size={16} />
            Imprimer en PDF
          </button>
        </div>
      </div>
    </Modal>
  )
}

type DiaryProps = {
  board: Rounds
  minute: number
  jump: (minute: number) => void
  open?: (v: Visit) => void
  label: (v: Visit) => string
  example: boolean
  masked: boolean
  reveal: () => void
}
function Diary({ board, minute, jump, open, label, example, masked, reveal }: DiaryProps) {
  const { sequence, missing } = board
  const { index } = stepAt(board, minute)
  const [unassigned, change] = useState(false)
  const others = unassigned && missing.length > 0
  const list = useRef<HTMLDivElement>(null)
  function chooseTime(start: number, pointer: boolean) {
    jump(start)
    if (!pointer || others) return
    const theatre = list.current?.closest('.turn-layout')?.querySelector('.round-theatre')
    if (theatre && theatre.getBoundingClientRect().top < 40)
      theatre.scrollIntoView({
        block: 'start',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
  }
  useEffect(() => {
    const root = list.current
    const item = root?.querySelector<HTMLElement>('[aria-current=time]')
    if (!root || !item || others || root.clientHeight >= root.scrollHeight) return
    const box = root.getBoundingClientRect()
    const row = item.getBoundingClientRect()
    if (row.top < box.top || row.bottom > box.bottom) root.scrollTop += row.top - box.top - 55
  }, [others, index, board.day, board.practitionerId])
  const lines = others
    ? missing.map((visit, i) => ({
        visit,
        start: visit.minute,
        end: visit.minute + visit.length,
        chair: visit.chair,
        part: 1,
        total: 1,
        order: i + 1,
      }))
    : sequence
  return (
    <aside className="passage-diary panel" aria-label="Ordre de passage">
      <header>
        <div>
          <h2>{others ? 'Sans praticien' : 'Ordre de passage'}</h2>
          <small>{lines.length}</small>
        </div>
        {!!missing.length && (
          <button
            type="button"
            className={'turn-unassigned' + (others ? ' on' : '')}
            aria-pressed={others}
            onClick={() => change(!others)}
          >
            {others ? (
              <>
                <ArrowLeft size={14} />
                Retour aux passages
              </>
            ) : (
              missing.length + ' à attribuer'
            )}
          </button>
        )}
      </header>
      {others && (
        <p className="hint">
          Ces rendez-vous ne sont associés à aucun praticien actuel. Ouvrez-les pour vérifier leur
          affectation.
        </p>
      )}
      {!lines.length ? (
        <div className="turn-none">
          <Clock3 size={28} />
          <strong>Aucun passage prévu</strong>
          <p>Les rendez-vous affectés à ce praticien apparaîtront ici.</p>
        </div>
      ) : (
        <div className="turn-order" ref={list} key={others ? 'missing' : 'assigned'}>
          {lines.map(({ visit: v, start, end, part, total }, i) => {
            const active = !others && i === index
            return (
              <div
                key={v.id + '-' + part}
                className={'turn-stop' + (active ? ' on' : '')}
                data-station={v.chair}
              >
                <button
                  type="button"
                  className="turn-time"
                  aria-current={active ? 'time' : undefined}
                  onClick={(event) => chooseTime(start, event.detail > 0)}
                >
                  <span>
                    <b>{timeText(start)}</b>
                    <small>{timeText(end)}</small>
                  </span>
                  <span className="turn-dossier">
                    <strong>{label(v)}</strong>
                    <small>
                      {total > 1
                        ? 'Passage ' + part + ' sur ' + total
                        : example || !v.patientId
                          ? duration(end - start)
                          : states[v.status]}
                    </small>
                  </span>
                  <span className="turn-chair">F{v.chair}</span>
                </button>
                {open && !masked && (
                  <button
                    type="button"
                    className="turn-open"
                    aria-label={'Ouvrir ' + label(v) + ' à ' + timeText(start)}
                    onClick={() => open(v)}
                    title="Ouvrir le rendez-vous"
                  >
                    <ArrowUpRight size={17} />
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
      {masked && !!lines.length && !example && (
        <button className="turn-reveal" type="button" onClick={reveal}>
          <Eye size={14} />
          Afficher les noms pour ouvrir les fiches
        </button>
      )}
    </aside>
  )
}

function Calendar({
  day,
  today,
  doctor,
  choose,
  select,
  staff,
}: {
  day: string
  today: string
  doctor: string
  choose: (day: string) => void
  select: (id: string) => void
  staff: { name: string; id: string }[]
}) {
  const offset = (n: number) => at(day).plus({ days: n }).toISODate()!
  return (
    <div className="turn-filters">
      <div className="turn-date">
        <button
          className="icon-btn"
          type="button"
          aria-label="Jour précédent"
          disabled={!briefDay.safeParse(offset(-1)).success}
          onClick={() => choose(offset(-1))}
        >
          <ChevronLeft size={17} />
        </button>
        <label className="turn-calendar">
          <span>{capitalize(formatDay(day, 'cccc d LLLL yyyy'))}</span>
          <input
            type="date"
            min="1900-01-01"
            max="2100-12-31"
            aria-label="Date des passages"
            value={day}
            onChange={(e) => choose(e.currentTarget.value)}
          />
        </label>
        <button
          className="icon-btn"
          type="button"
          aria-label="Jour suivant"
          disabled={!briefDay.safeParse(offset(1)).success}
          onClick={() => choose(offset(1))}
        >
          <ChevronRight size={17} />
        </button>
        <button type="button" className="link" onClick={() => choose(today)}>
          Aujourd’hui
        </button>
      </div>
      <div className="turn-staff">
        <UserRound size={16} />
        <select value={doctor} aria-label="Praticien" onChange={(e) => select(e.currentTarget.value)}>
          {staff.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
export default function Passages() {
  const { clinic, identity } = useWorkspace()
  const { visits, people, isPending, error } = useVisits()
  const stamp = useNow(),
    today = stamp.toISODate()!
  const { state } = useLocation()
  const [params, change] = useSearchParams()
  const day = briefDay.safeParse(params.get('date')).data ?? today
  const example = params.get('exemple') === '1'
  const members = clinic.members.filter((m) => m.role !== 'assistant')
  const [chosen, pick] = useState<string>(() => state?.doctor || identity.user.id)
  const practitioner =
    members.find((m) => m.id === chosen) ??
    members.find((m) =>
      visits.some((v) => !isSkipped(v) && v.day === day && v.practitionerId === m.id),
    ) ??
    members[0]
  const doctor = practitioner?.id ?? ''
  const [visibleDay, revealDay] = useState<string>()
  const [exporting, showReport] = useState(false)
  const [edit, show] = useState<string>()
  const [draft, setDraft] = useState<EventDraft>()
  const [position, setPosition] = useState<{ key: string; value: number | null }>()
  const key = example ? 'exemple' : doctor + ':' + day
  const masked = visibleDay !== key
  const hide = (mask: boolean) => revealDay(mask ? undefined : key)
  const board = useMemo(
    () => (example ? illustratedDay() : roundsFor(visits, day, doctor, clinic.members, clinic.settings)),
    [clinic, day, doctor, example, visits],
  )
  const now = day === today && !example ? stamp.hour * 60 + stamp.minute : null
  const liveTime = now !== null && now >= board.start && now < board.end
  const cursor = position?.key === key ? position.value : undefined
  const live = liveTime && (cursor === null || (cursor === undefined && cursorFor(board, now) === now))
  const point = cursor ?? (live ? now! : cursorFor(board, now))
  const minute = Math.max(board.start, Math.min(board.end, point))
  const item = visits.find((v) => v.id === edit)
  const move = useCallback((value: number) => setPosition({ key, value }), [key])
  useEffect(() => {
    if (masked) {
      revealDay(undefined)
      return
    }
    const stop = () => revealDay(undefined)
    const delay = window.setTimeout(stop, 120000)
    document.addEventListener('visibilitychange', stop)
    return () => {
      clearTimeout(delay)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [masked])
  function choose(date: string, illustration = false) {
    if (!briefDay.safeParse(date).success) return
    hide(true)
    show(undefined)
    showReport(false)
    setDraft(undefined)
    setPosition(undefined)
    change(
      { ...(date === today ? {} : { date }), ...(illustration ? { exemple: '1' } : {}) },
      { replace: true },
    )
  }
  function saved(v: Visit) {
    choose(v.day)
    if (v.practitionerId) {
      pick(v.practitionerId)
      setPosition({ key: v.practitionerId + ':' + v.day, value: doctorTimes(v)[0].start })
    }
  }
  const name = (id: string) => {
    const person = people.get(id)
    return person ? patientName(person) : 'Dossier'
  }
  const label = (v: Visit) =>
    !v.patientId
      ? 'Plage bloquée'
      : example
        ? practiceName(v.patientId)
        : masked
          ? identifier(v, people)
          : name(v.patientId)
  const full = board.sequence.length > 0
  return (
    <div className="turn-page">
      <header className="page-title turn-header">
        <div>
          <h1>Passages du praticien</h1>
          <p>
            Horaires planifiés · Heure de Paris{' · '}
            {example ? (
              'Exemple fictif'
            ) : (
              <button type="button" className="link" onClick={() => choose(day, true)}>
                Essayer sur deux fauteuils
              </button>
            )}
          </p>
        </div>
        <div className="button-row">
          {example ? (
            <button type="button" className="btn light" onClick={() => choose(day)}>
              <X size={15} />
              Quitter l’exemple
            </button>
          ) : (
            <>
              <Link to={dayLink(day)} className="btn light">
                <ArrowLeft size={16} />
                Agenda
              </Link>
              <button
                type="button"
                className="btn light"
                disabled={!full}
                onClick={() => showReport(true)}
              >
                <FileDown size={16} />
                Exporter
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setDraft({ day, practitionerId: doctor || null })}
              >
                <CalendarPlus size={16} />
                Rendez-vous
              </button>
            </>
          )}
        </div>
      </header>
      {example ? (
        <div className="turn-sample">
          <Play size={16} />
          <span>
            Jade et Zoé arrivent ensemble à 9 h. Lancez la lecture pour suivre le praticien. L’exemple ne
            modifie aucun rendez-vous.
          </span>
        </div>
      ) : (
        <div className="turn-select panel">
          <Calendar
            staff={members}
            day={day}
            today={today}
            doctor={doctor}
            select={(id) => {
              hide(true)
              pick(id)
              setPosition(undefined)
            }}
            choose={choose}
          />
          <button type="button" className="turn-mask" onClick={() => hide(!masked)}>
            {masked ? (
              <>
                <Eye size={16} />
                Afficher les noms
              </>
            ) : (
              <>
                <EyeOff size={16} />
                Masquer les noms
              </>
            )}
          </button>
        </div>
      )}
      {!example && error ? (
        <ErrorBox error={error} />
      ) : !example && isPending ? (
        <Working />
      ) : (
        <div className="turn-layout">
          <RouteBoard
            key={key}
            board={board}
            minute={minute}
            jump={move}
            now={now}
            live={live}
            follow={() => setPosition({ key, value: null })}
            name={example ? practiceName : masked ? undefined : name}
          />
          <Diary
            key={'ordre-' + key}
            board={board}
            minute={minute}
            jump={move}
            open={example ? undefined : (v) => show(v.id)}
            example={example}
            label={label}
            masked={!example && masked}
            reveal={() => hide(false)}
          />
        </div>
      )}
      {!example && (
        <>
          <footer className="turn-links">
            <span>
              <Route size={16} />
              La vue suit les réservations. Pour voir les arrivées, ouvrez la salle d’attente.
            </span>
            <div>
              <Link
                className="link inline-icon"
                to={'/app/disponibilites?date=' + day}
                state={{ doctor }}
              >
                <CalendarCheck size={16} />
                Disponibilités
              </Link>
              <Link className="link" to="/app/accueil">
                Salle d’attente
              </Link>
            </div>
          </footer>
          {exporting && practitioner && (
            <ScheduleReport
              board={board}
              doctor={practitioner.name}
              people={people}
              close={() => showReport(false)}
            />
          )}
          {item && (
            <VisitDetails key={item.id} item={item} onClose={() => show(undefined)} onSaved={saved} />
          )}
          {draft && <VisitForm draft={draft} onClose={() => setDraft(undefined)} onSaved={saved} />}
        </>
      )}
    </div>
  )
}
