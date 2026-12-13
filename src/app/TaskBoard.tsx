import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bell,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock3,
  Columns3,
  Flag,
  GripVertical,
  List,
  MoreHorizontal,
  PhoneCall,
  Repeat2,
  RotateCcw,
  Search,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { toast } from 'sonner'
import { at, dateLabel, formatDay, now, today } from '../../shared/dates'
import { matchesPatient, patientName, plain } from '../../shared/models'
import type { Task } from '../../shared/planning'
import { phase, phases, type Phase } from '../../shared/worklist'
import { Avatar, ErrorBox, Modal } from '../components/Controls'
import { useWorkspace, useWrite, useAction } from './context'
import { useVisits } from './usePlanning'
import '../styles/worklist.css'

export function TaskNav({
  tab,
  tasks,
  pending,
  select,
}: {
  tab: string
  tasks: Task[]
  pending: number
  select: (key: string) => void
}) {
  const tabRow = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const nav = tabRow.current,
      active = nav?.querySelector('button[aria-pressed=true]')
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return
    const a = active.getBoundingClientRect(),
      b = nav.getBoundingClientRect()
    if (a.right > b.right || a.left < b.left) nav.scrollLeft += a.left - b.left - (b.width - a.width) / 2
  }, [tab])
  const tabs = [
    ['board', 'Tableau', null, Columns3],
    ['todo', 'Ouvertes', tasks.filter((t) => !t.doneAt).length, List],
    ['recall', 'À rappeler', pending, PhoneCall],
    ['reminders', 'Relances', null, Bell],
    [
      'waiting',
      'Liste d’attente',
      tasks.filter((t) => !t.doneAt && t.category === 'Liste d’attente').length,
      Clock3,
    ],
    ['finished', 'Terminées', tasks.filter((t) => !!t.doneAt).length, CircleCheck],
  ] as const
  return (
    <div className="panel worklist-tabs">
      <div ref={tabRow} className="tab-row">
        {tabs.map(([key, label, n, Icon]) => (
          <button type="button" key={key} aria-pressed={tab === key} onClick={() => select(key)}>
            <Icon size={16} />
            {label}
            {n !== null && <span>{n}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
const columns = Object.keys(phases) as Phase[]
const statusText = { todo: 'À faire', active: 'En cours', done: 'Terminée' }
const labels = { todo: 'Remettre à faire', active: 'Commencer', done: 'Terminer' }
const deadlines = [
  ['any', 'Toutes les dates'],
  ['due', 'Pour aujourd’hui ou avant'],
  ['week', 'Sept prochains jours'],
  ['late', 'En retard'],
  ['urgent', 'Prioritaires'],
] as const
type Move = { phase: Phase; take?: boolean; dueOn?: string }

export function TaskBoard({ tasks, edit }: { tasks: Task[]; edit: (t: Task) => void }) {
  const { identity, clinic } = useWorkspace()
  const { people } = useVisits()
  const [find, search] = useState('')
  const [limit, filter] = useState('any')
  const [who, assign] = useState('')
  const [mobile, selectLane] = useState<Phase>('todo')
  const origin = useRef<Task | null>(null)
  const [drag, grab] = useState<Task>()
  const [over, setOver] = useState<Phase>()
  const [actions, show] = useState<Task>()
  const [visible, more] = useState({ todo: 16, active: 16, done: 8 })
  const write = useWrite()
  const { busy, run, error, setError } = useAction()
  const member = (t: Task) => clinic.members.find((m) => m.id === t.assigneeId)
  const contact = (t: Task) => (t.patientId ? people.get(t.patientId) : null)
  const day = today()
  const week = at(day).plus({ days: 6 }).toISODate()!
  const wait = tasks.filter((t) => !t.doneAt && t.category === 'Liste d’attente')
  const regular = tasks.filter((t) => t.category !== 'Liste d’attente')
  const matches = regular.filter((t) => {
    if (who && (t.assigneeId ?? '-') !== who) return false
    const p = contact(t)
    if (
      find &&
      !plain(t.title + ' ' + t.detail + ' ' + t.category + ' ' + (member(t)?.name ?? '')).includes(
        plain(find),
      ) &&
      !(p && matchesPatient(p, find))
    )
      return false
    if (limit === 'late') return !t.doneAt && t.dueOn < day
    if (limit === 'urgent') return t.urgent
    if (limit === 'due') return t.dueOn <= day
    if (limit === 'week') return t.dueOn >= day && t.dueOn <= week
    return true
  })
  const byPhase = {
    todo: matches.filter((t) => phase(t) === 'todo'),
    active: matches.filter((t) => phase(t) === 'active'),
    done: matches.filter((t) => !!t.doneAt).sort((a, b) => b.doneAt!.localeCompare(a.doneAt!)),
  }
  const issued = regular.filter((t) => t.dueOn <= day && !t.doneAt)
  const late = issued.filter((t) => t.dueOn < day).length
  const done = regular.filter((t) => t.doneAt && at(t.doneAt).toISODate() === day).length
  const fraction = done + issued.length ? Math.round((done / (done + issued.length)) * 100) : 0
  function move(t: Task, changes: Move) {
    void run(async () => {
      await write('/tasks/' + t.id + '/phase', 'PATCH', { ...changes, version: t.version })
      toast.success(
        changes.dueOn
          ? 'Nouvelle échéance · ' + formatDay(changes.dueOn)
          : changes.take
            ? 'Tâche attribuée à votre nom'
            : statusText[changes.phase],
      )
      if (changes.phase !== phase(t)) selectLane(changes.phase)
      show(undefined)
    })
  }
  function step(t: Task, k: Phase) {
    if (phase(t) === k) return
    move(t, { phase: k, take: k === 'active' && !t.assigneeId })
  }
  function card(t: Task) {
    const p = contact(t),
      assigned = member(t),
      current = phase(t)
    const next = current === 'active' ? 'done' : current === 'done' ? 'todo' : 'active'
    return (
      <article
        className={'work-card panel' + (drag?.id === t.id ? ' moving' : '')}
        draggable={!busy}
        key={t.id}
        onPointerDown={() => {
          origin.current = t
        }}
        onDragStart={(e) => {
          if (origin.current?.id !== t.id || origin.current.version !== t.version) {
            e.preventDefault()
            return
          }
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', t.id)
          grab(t)
        }}
        onDragEnd={() => {
          origin.current = null
          grab(undefined)
          setOver(undefined)
        }}
      >
        <header>
          <GripVertical size={15} />
          <span className="task-kind">{t.category}</span>
          {t.urgent && (
            <span className="work-flag">
              <Flag size={12} /> Prioritaire
            </span>
          )}
          <button
            className="icon-btn"
            type="button"
            aria-label={'Actions de la tâche · ' + t.title}
            onClick={() => {
              setError('')
              show(t)
            }}
          >
            <MoreHorizontal size={19} />
          </button>
        </header>
        <div className={'task-line' + (t.doneAt ? ' complete' : '')}>
          <button className="task-name" onClick={() => edit(t)}>
            {t.title}
          </button>
        </div>
        {p && (
          <Link draggable={false} to={'/app/patients/' + p.id + '?onglet=taches'} className="person">
            <Avatar name={patientName(p)} size={26} portrait={p.portrait} color={p.number} />
            <span>{patientName(p)}</span>
            <ChevronRight size={13} />
          </Link>
        )}
        <div className="work-info">
          <span className={!t.doneAt && t.dueOn < day ? 'late' : ''}>
            {t.doneAt ? <CircleCheck size={14} /> : <CalendarCheck size={14} />}
            {dateLabel(t.doneAt ?? t.dueOn)}
          </span>
          {t.seriesId && (
            <span>
              <Repeat2 size={13} />
              {t.seriesPosition}/{t.seriesLength}
            </span>
          )}
        </div>
        <footer>
          <span>
            {assigned ? <Avatar name={assigned.name} size={24} color={0} /> : <UsersRound size={15} />}
            <span>{assigned?.name ?? 'Équipe'}</span>
          </span>
          <button
            aria-label={(current === 'done' ? 'Rouvrir · ' : '') + labels[next] + ' · ' + t.title}
            title={next === 'active' && !t.assigneeId ? 'Commencer et me l’attribuer' : labels[next]}
            disabled={busy}
            onClick={() => step(t, next)}
          >
            {current === 'done' ? (
              <>
                <RotateCcw size={14} />
                Rouvrir
              </>
            ) : current === 'active' ? (
              <>
                <Check size={15} />
                Terminer
              </>
            ) : (
              <>
                Commencer <ArrowRight size={14} />
              </>
            )}
          </button>
        </footer>
      </article>
    )
  }
  return (
    <div className="worklist">
      <div className="work-heading">
        <section className="work-summary panel">
          <div>
            <span>
              <i /> À traiter aujourd’hui
            </span>
            <strong>
              {issued.length}
              <small>
                {late ? late + ' en retard' : issued.length === 0 ? 'Tout est à jour' : 'à échéance'}
              </small>
            </strong>
          </div>
          <div>
            <p>
              {done} terminée{done > 1 ? 's' : ''} ce jour
            </p>
            <div aria-hidden="true">
              <i style={{ width: fraction + '%' }} />
            </div>
          </div>
        </section>
        <Link to="/app/taches?vue=waiting" className="panel work-waitlist">
          <i className="glass-icon glass-1" />
          <div>
            <b>Liste d’attente</b>
            <small>
              {wait.length} demande{wait.length > 1 ? 's' : ''} de créneau
            </small>
          </div>
          <ChevronRight size={17} />
        </Link>
      </div>
      <div className="work-filters">
        <label className="search-field">
          <Search size={16} />
          <input
            aria-label="Rechercher dans les tâches"
            type="search"
            placeholder="Tâche, patient, catégorie…"
            value={find}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Filtrer les échéances"
          value={limit}
          onChange={(e) => filter(e.target.value)}
        >
          {deadlines.map(([val, name]) => (
            <option key={val} value={val}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filtrer par responsable"
          value={who}
          onChange={(e) => assign(e.target.value)}
        >
          <option value="">Toute l’équipe</option>
          <option value="-">Sans attribution</option>
          {clinic.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.id === identity.user.id ? 'Mes tâches' : m.name}
            </option>
          ))}
        </select>
      </div>
      {!actions && <ErrorBox error={error} />}
      <div className="work-switch">
        {columns.map((k) => (
          <button
            type="button"
            key={k}
            className={'lane-' + k}
            aria-pressed={mobile === k}
            onClick={() => selectLane(k)}
          >
            <i />
            {phases[k]}
            <span>{byPhase[k].length}</span>
          </button>
        ))}
      </div>
      <div className="work-grid" data-current={mobile}>
        {columns.map((k) => (
          <section
            key={k}
            className={'work-lane lane-' + k + (over === k ? ' over' : '')}
            aria-label={phases[k]}
            onDragOver={(e) => {
              if (!drag || phase(drag) === k) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              setOver(k)
            }}
            onDragLeave={(e) => {
              if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)))
                setOver(undefined)
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (drag && e.dataTransfer.getData('text/plain') === drag.id) step(drag, k)
              setOver(undefined)
              grab(undefined)
            }}
          >
            <h2>
              <i />
              {phases[k]}
              <span>{byPhase[k].length}</span>
            </h2>
            {byPhase[k].slice(0, visible[k]).map(card)}
            {byPhase[k].length > visible[k] && (
              <button className="work-more" onClick={() => more({ ...visible, [k]: visible[k] + 20 })}>
                <ChevronDown size={16} />
                Afficher la suite
              </button>
            )}
            {!byPhase[k].length && (
              <p className="work-placeholder">
                {over === k
                  ? 'Déposer ici'
                  : find || limit !== 'any' || who
                    ? 'Aucun résultat'
                    : k === 'done'
                      ? 'Les tâches terminées apparaîtront ici.'
                      : k === 'todo'
                        ? 'Aucune tâche à démarrer.'
                        : 'Aucune tâche en cours.'}
              </p>
            )}
          </section>
        ))}
      </div>
      {!!actions && (
        <Modal title="Organiser la tâche" icon={Columns3} onClose={() => show(undefined)}>
          <div className="work-actions">
            <h3>{actions.title}</h3>
            <p>
              {actions.category} · Échéance le {formatDay(actions.dueOn)}
            </p>
            <ErrorBox error={error} />
            <button
              type="button"
              className="btn light"
              onClick={() => {
                edit(actions)
                show(undefined)
              }}
            >
              Modifier la tâche <ChevronRight size={17} />
            </button>
            {!actions.assigneeId && !actions.doneAt && (
              <button
                className="btn light"
                disabled={busy}
                onClick={() => move(actions, { phase: phase(actions), take: true })}
              >
                <UserRound size={16} />
                Me l’attribuer
              </button>
            )}
            <h4>Avancement</h4>
            <div className="button-row">
              {columns.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={'btn sm' + (phase(actions) === k ? '' : ' light')}
                  disabled={busy || phase(actions) === k}
                  onClick={() => step(actions, k)}
                >
                  {statusText[k]}
                </button>
              ))}
            </div>
            {!actions.doneAt && (
              <>
                <h4>Reporter à partir d’aujourd’hui</h4>
                <div className="button-row">
                  {[1, 3, 7].map((n) => (
                    <button
                      key={n}
                      className="btn light sm"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        move(actions, {
                          phase: phase(actions),
                          dueOn: now().plus({ days: n }).toISODate()!,
                        })
                      }
                    >
                      {n === 1 ? 'Demain' : '+ ' + n + ' jours'}
                    </button>
                  ))}
                </div>
              </>
            )}
            {phase(actions) !== 'active' && !actions.assigneeId && (
              <p>Démarrer une tâche sans responsable vous l’attribue.</p>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
