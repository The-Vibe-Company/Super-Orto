import { reasonFor } from '../../shared/reasons'
import { Reminders } from './screens'
import { TaskBoard, TaskNav } from './TaskBoard'
import { occurrences, rhythms, type Cadence } from '../../shared/worklist'
import { Repeat2 } from 'lucide-react'
import { CallBanner, CallDesk } from './Calls'
import { AvailabilityFields, availabilityLabel, OfferModal } from './Offers'
import { standardAvailability, findOptions, openings } from '../../shared/offers'
import { timeText, type Slot } from '../../shared/planning'
import { Send, CalendarCheck2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  CalendarPlus,
  Check,
  ChevronRight,
  ClipboardCheck,
  Flag,
  ListPlus,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { dateLabel, formatDay, today } from '../../shared/dates'
import { patientName } from '../../shared/models'
import {
  recalls,
  taskCategories,
  type EventDraft,
  type Task,
  type TaskInput,
} from '../../shared/planning'
import { Avatar, Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useWorkspace, useWrite } from './context'
import { PatientPicker } from './PatientPicker'
import { useTasks, useVisits } from './usePlanning'
import { VisitForm } from './Visits'

type TaskDraft = {
  preference?: Pick<Slot, 'kind' | 'length'>
  task?: Task
  patientId?: string
  category?: TaskInput['category']
  title?: string
  dueOn?: string
}
export function TaskForm({
  draft,
  onClose,
  onSaved,
}: {
  draft: TaskDraft
  onClose: () => void
  onSaved?: (category: string) => void
}) {
  const [task] = useState(draft.task)
  const { tasks } = useTasks()
  const [series, reviewSeries] = useState<Task[]>()
  const [cadence, cycle] = useState<Cadence | ''>('')
  const [count, repeat] = useState('4')
  const [from, changeDay] = useState(task?.dueOn || draft.dueOn || today())
  const { clinic } = useWorkspace()
  const { busy, run, error } = useAction()
  const write = useWrite()
  const [patientId, choose] = useState<string | null>(draft.patientId || task?.patientId || null)
  const [remove, setRemove] = useState(false)
  const [type, setType] = useState<string>(task?.category ?? draft.category ?? 'À faire')
  const frequency = type !== 'Liste d’attente' && !task && cadence
  const days =
    frequency && from && Number(count) >= 2 && Number(count) <= 52
      ? occurrences(from, frequency, Number(count))
      : []
  const remaining = task?.seriesId
    ? tasks
        .filter(
          (t) => t.seriesId === task.seriesId && t.seriesPosition! >= task.seriesPosition! && !t.doneAt,
        )
        .sort((a, b) => a.seriesPosition! - b.seriesPosition!)
    : []
  const [availability, setAvailability] = useState(
    () =>
      task?.availability || {
        ...standardAvailability,
        length: reasonFor(clinic.settings, standardAvailability.kind).length,
        ...draft.preference,
        days: clinic.settings.workdays,
        earliest: clinic.settings.open * 60,
        latest: clinic.settings.close * 60,
      },
  )
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { title, category, detail, assigneeId, dueOn, urgent } = Object.fromEntries(
      new FormData(e.currentTarget),
    )
    const data = {
      title,
      category,
      detail,
      assigneeId: assigneeId || null,
      dueOn,
      urgent: !!urgent,
      patientId,
      availability: category === 'Liste d’attente' ? availability : null,
    }
    void run(async () => {
      if (task) await write('/tasks/' + task.id, 'PUT', { version: task.version, task: data })
      else if (frequency)
        await write('/task-series', 'POST', { task: data, cadence: frequency, count: Number(count) })
      else await write('/tasks', 'POST', data)
      toast.success(
        task ? 'Tâche mise à jour' : frequency ? count + ' tâches planifiées' : 'Tâche ajoutée',
      )
      onSaved?.(String(category))
      onClose()
    })
  }
  return (
    <Modal
      title={task ? 'Modifier la tâche' : 'Nouvelle tâche'}
      wide={type === 'Liste d’attente'}
      icon={ListPlus}
      onClose={onClose}
      footer={
        <>
          {task && (
            <button
              className="icon-btn danger-link"
              style={{ marginRight: 'auto' }}
              onClick={() => setRemove(true)}
              aria-label="Supprimer la tâche"
            >
              <Trash2 size={17} />
            </button>
          )}
          <button className="btn light" type="button" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" form="task-form" className="btn" disabled={busy}>
            <Check size={16} />
            Enregistrer
          </button>
        </>
      }
    >
      <form className="form-grid" id="task-form" onSubmit={save}>
        <label className="field full">
          Intitulé
          <input
            name="title"
            defaultValue={
              task?.title ||
              draft.title ||
              (draft.category === 'Liste d’attente' ? 'Proposer un rendez-vous' : '')
            }
            placeholder="Ex. Rappeler la famille…"
            data-focus
            required
            maxLength={180}
          />
        </label>
        <label className="field">
          Catégorie
          <select name="category" value={type} onChange={(e) => setType(e.target.value)}>
            {taskCategories
              .filter((c) => !task?.seriesId || c !== 'Liste d’attente')
              .map((c) => (
                <option key={c}>{c}</option>
              ))}
          </select>
        </label>
        <label className="field">
          Échéance
          <input
            type="date"
            name="dueOn"
            value={from}
            onChange={(e) => changeDay(e.target.value)}
            required
            min="1900-01-01"
            max="2100-12-31"
          />
        </label>
        <label className="field full">
          Attribution
          <select name="assigneeId" defaultValue={task?.assigneeId ?? ''}>
            <option value="">Toute l’équipe</option>
            {clinic.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        {(!task?.seriesId || patientId) && (
          <PatientPicker
            value={patientId}
            choose={choose}
            disabled={!!task?.seriesId}
            optional={type !== 'Liste d’attente'}
          />
        )}
        {!task && type !== 'Liste d’attente' && (
          <>
            <label className={'field' + (frequency ? '' : ' full')}>
              Répétition
              <select value={cadence} onChange={(e) => cycle(e.target.value as Cadence | '')}>
                <option value="">Une seule fois</option>
                {Object.entries(rhythms).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {frequency && (
              <>
                <label className="field">
                  Nombre de tâches
                  <input
                    type="number"
                    min={2}
                    max={52}
                    required
                    value={count}
                    onChange={(e) => repeat(e.target.value)}
                  />
                </label>
                {!!days.length && (
                  <p className="task-run full">
                    <Repeat2 size={16} />{' '}
                    <span>
                      Du {formatDay(days[0])} au {formatDay(days.at(-1)!)} · {days.length} dates, y
                      compris les jours de fermeture.
                    </span>
                  </p>
                )}
              </>
            )}
          </>
        )}
        {task?.seriesId && task.cadence && (
          <div className="task-run full">
            <Repeat2 size={16} />
            <div>
              <b>
                {rhythms[task.cadence]} · {task.seriesPosition} sur {task.seriesLength}
              </b>
              <p>Les modifications concernent cette tâche uniquement.</p>
              {!!remaining.length && (
                <button type="button" className="danger-link" onClick={() => reviewSeries(remaining)}>
                  Arrêter la série à partir d’ici
                </button>
              )}
            </div>
          </div>
        )}
        {type === 'Liste d’attente' && (
          <>
            <AvailabilityFields value={availability} onChange={setAvailability} />
            <p className="hint full">
              Les annulations compatibles seront repérées dans l’agenda. Modifier cette tâche retire ses
              propositions en attente.
            </p>
          </>
        )}
        <label className="field full">
          Précisions
          <textarea name="detail" defaultValue={task?.detail} maxLength={2000} />
        </label>
        <label className="check-line full">
          <input name="urgent" type="checkbox" defaultChecked={task?.urgent} />
          Prioritaire
        </label>
        <div className="full">
          <ErrorBox error={error} />
        </div>
      </form>
      {task && series && (
        <Confirm
          title="Arrêter cette série ?"
          label="Arrêter la série"
          danger
          onClose={() => reviewSeries(undefined)}
          onConfirm={async () => {
            await write('/task-series', 'DELETE', {
              seriesId: task.seriesId,
              position: task.seriesPosition,
              remaining: series.map((t) => ({ id: t.id, version: t.version })),
            })
            onClose()
            toast.success('Série interrompue')
          }}
        >
          <p>
            Les tâches non terminées à partir de cette occurrence seront supprimées. Les précédentes et
            celles déjà terminées seront conservées.
          </p>
          <ul className="series-removal">
            {series.map((t) => (
              <li key={t.id}>
                {formatDay(t.dueOn)} · {t.title}
              </li>
            ))}
          </ul>
        </Confirm>
      )}
      {task && remove && (
        <Confirm
          title="Supprimer la tâche ?"
          label="Supprimer"
          danger
          onClose={() => setRemove(false)}
          onConfirm={async () => {
            await write('/tasks/' + task.id, 'DELETE', { version: task.version })
            onClose()
            toast.success('Tâche supprimée')
          }}
        >
          La tâche « {task.title} » sera définitivement supprimée.
        </Confirm>
      )}
    </Modal>
  )
}

export function TaskRow({ task: t, compact = false }: { task: Task; compact?: boolean }) {
  const { clinic, patients } = useWorkspace()
  const [edit, setEdit] = useState(false)
  const [book, setBook] = useState<EventDraft>()
  const [proposal, offer] = useState<Slot | null>()
  const { visits } = useVisits()
  const waiting = t.category === 'Liste d’attente' && !t.doneAt && t.patientId && !compact
  const suggestions = waiting ? openings(t, visits, clinic.settings) : []
  const next = () =>
    suggestions[0]?.slot ||
    (t.availability && t.patientId
      ? findOptions(t.patientId, t.availability, visits, clinic.settings)[0]
      : undefined) || { patientId: t.patientId }

  const [busy, setBusy] = useState(false)
  const write = useWrite()
  const patient = patients.find((p) => p.id === t.patientId),
    member = clinic.members.find((m) => m.id === t.assigneeId)
  async function toggle() {
    setBusy(true)
    try {
      await write('/tasks/' + t.id, 'PATCH', { done: !t.doneAt, version: t.version })
      toast.success(t.doneAt ? 'Tâche rouverte' : 'Tâche terminée')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={'task-line' + (t.doneAt ? ' complete' : '')}>
      <button
        className="task-tick"
        role="checkbox"
        disabled={busy}
        aria-checked={!!t.doneAt}
        aria-label={t.title}
        onClick={toggle}
      >
        {t.doneAt && <Check size={15} />}
      </button>
      <div>
        <button onClick={() => setEdit(true)} className="task-name">
          {t.urgent && <Flag size={14} color="#c44735" fill="#ffd7cc" />}
          {t.title}
        </button>
        <div className="task-meta">
          <span className={!t.doneAt && t.dueOn < today() ? 'late' : ''}>{dateLabel(t.dueOn)}</span>
          {patient && (
            <Link className="link" to={'/app/patients/' + patient.id}>
              {patientName(patient)}
            </Link>
          )}
          {!compact && (
            <>
              <span>{t.category}</span>
              {!!t.cadence && (
                <span className="inline-icon">
                  <Repeat2 size={13} />
                  {t.seriesPosition}/{t.seriesLength}
                </span>
              )}
              {t.startedAt && !t.doneAt && <span className="badge blue">En cours</span>}
              <span>{member?.name || 'Équipe'}</span>
            </>
          )}
        </div>
        {t.detail && !compact && <p>{t.detail}</p>}
        {waiting && patient && !patient.archivedAt && (
          <div className="waiting-choices">
            {t.availability && <p>{availabilityLabel(t.availability)}</p>}
            {suggestions.slice(0, 3).map(({ source, slot }) => (
              <button type="button" className="free-slot" key={source} onClick={() => setBook(slot)}>
                <CalendarCheck2 size={15} />
                Place libre · {dateLabel(slot.day)} à {timeText(slot.minute)}
              </button>
            ))}
            <button
              type="button"
              className="link inline-icon"
              onClick={() => offer(suggestions[0]?.slot || null)}
            >
              <Send size={14} />
              Proposer à la famille
            </button>
            <Link className="link inline-icon" to="/app/disponibilites" state={{ waiting: t.id }}>
              <CalendarCheck2 size={14} />
              Voir la semaine
            </Link>
          </div>
        )}
      </div>
      {patient &&
        !patient.archivedAt &&
        !compact &&
        !t.doneAt &&
        ['Liste d’attente', 'Rappel'].includes(t.category) && (
          <button
            aria-label="Planifier un rendez-vous"
            className="icon-btn"
            onClick={() => setBook(next())}
          >
            <CalendarPlus size={18} />
          </button>
        )}
      <button className="icon-btn" aria-label="Modifier la tâche" onClick={() => setEdit(true)}>
        {compact ? <ChevronRight size={17} /> : <Pencil size={16} />}
      </button>
      {proposal !== undefined && patient && (
        <OfferModal
          patient={patient}
          task={t}
          initial={proposal || undefined}
          onClose={() => offer(undefined)}
        />
      )}
      {edit && <TaskForm draft={{ task: t }} onClose={() => setEdit(false)} />}
      {book && (
        <VisitForm
          draft={book}
          task={{ id: t.id, version: t.version }}
          onClose={() => setBook(undefined)}
        />
      )}
    </div>
  )
}
export function RecallList({ limit }: { limit?: number }) {
  const { patients } = useWorkspace()
  const { visits } = useVisits()
  const [draft, setDraft] = useState<EventDraft>()
  const pending = recalls(patients, visits)
  return (
    <>
      {pending.length ? (
        pending.slice(0, limit).map(({ patient: p, reason, day }) => (
          <div className="recall-line" key={p.id}>
            <Link to={'/app/patients/' + p.id} className="person">
              <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={36} />
              <div>
                <b>{patientName(p)}</b>
                <small>
                  {reason} · {formatDay(day, 'dd LLL')}
                </small>
              </div>
            </Link>
            {(p.phone || p.guardianPhone) && !limit && (
              <a
                href={'tel:' + (p.phone || p.guardianPhone)}
                className="icon-btn"
                aria-label={'Appeler ' + patientName(p)}
              >
                <Phone size={16} />
              </a>
            )}
            <button
              onClick={() => setDraft({ patientId: p.id, kind: 'Contrôle' })}
              className={limit ? 'icon-btn' : 'btn light sm'}
              aria-label={'Planifier pour ' + patientName(p)}
            >
              <CalendarPlus size={16} />
              {!limit && <span>Planifier</span>}
            </button>
          </div>
        ))
      ) : (
        <p className="hint">Aucune relance à prévoir.</p>
      )}
      {draft && <VisitForm draft={draft} onClose={() => setDraft(undefined)} />}
    </>
  )
}
export function Tasks() {
  const { identity, patients } = useWorkspace()
  const { tasks, error, isPending } = useTasks()
  const { visits } = useVisits()
  const [params, setParams] = useSearchParams()
  const tab = params.get('vue') || 'board'
  const [mine, setMine] = useState(false),
    [filter, setFilter] = useState('')
  const [adding, setAdding] = useState(false)
  const [task, setTask] = useState<Task>()
  const pending = recalls(patients, visits)
  const paused = recalls(patients, visits, today(), undefined, true)
  const view = tasks.filter(
    (t) => (!mine || t.assigneeId === identity.user.id) && (!filter || t.category === filter),
  )
  const list = view.filter((t) =>
    tab === 'finished'
      ? !!t.doneAt
      : !t.doneAt && (tab === 'waiting' ? t.category === 'Liste d’attente' : true),
  )
  return (
    <>
      <div className="page-title">
        <div>
          <h1>Tâches et relances</h1>
          <p>Les actions du cabinet, par priorité et par échéance.</p>
        </div>
        <button className="btn" onClick={() => setAdding(true)}>
          <Plus size={17} />
          Nouvelle tâche
        </button>
      </div>
      {tab === 'recall' && <CallBanner due={pending} paused={paused} />}
      <TaskNav
        tab={tab}
        tasks={tasks}
        pending={pending.length}
        select={(key) => {
          setParams({ vue: key })
          setFilter('')
          setMine(false)
        }}
      />
      {tab === 'reminders' ? (
        <Reminders key={params.get('dossier') || 'all'} />
      ) : tab === 'board' ? (
        isPending ? (
          <Working />
        ) : error ? (
          <ErrorBox error={error} />
        ) : (
          <TaskBoard tasks={tasks} edit={setTask} />
        )
      ) : (
        <section className="panel task-listing">
          <div className="tasks-body">
            {tab === 'recall' ? (
              <CallDesk due={pending} paused={paused} />
            ) : (
              <>
                <div className="list-filters">
                  {tab !== 'waiting' && (
                    <select
                      aria-label="Filtrer par catégorie"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      <option value="">Toutes les catégories</option>
                      {taskCategories.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  )}
                  <label className="check-line">
                    <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
                    Mes tâches
                  </label>
                </div>
                {isPending ? (
                  <Working />
                ) : error ? (
                  <ErrorBox error={error} />
                ) : list.length ? (
                  list.map((t) => <TaskRow key={t.id} task={t} />)
                ) : (
                  <Empty
                    icon={ClipboardCheck}
                    title={
                      tab === 'waiting'
                        ? 'Liste d’attente vide'
                        : tab === 'finished'
                          ? 'Aucune tâche terminée'
                          : 'Rien à faire ici'
                    }
                  >
                    {tab === 'waiting'
                      ? 'Ajoutez une tâche de catégorie « Liste d’attente » avec un patient pour lui proposer un créneau dès qu’il se libère.'
                      : 'Modifiez les filtres ou créez une tâche pour l’équipe.'}
                  </Empty>
                )}
              </>
            )}
          </div>
        </section>
      )}
      {task && <TaskForm draft={{ task }} onClose={() => setTask(undefined)} />}
      {adding && (
        <TaskForm
          draft={{ category: tab === 'waiting' ? 'Liste d’attente' : undefined }}
          onSaved={(category) => {
            if (category === 'Liste d’attente') setParams({ vue: 'waiting' })
            else if (!['board', 'todo'].includes(tab)) setParams({ vue: 'board' })
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  )
}
export function PatientTasks({ id, archived }: { id: string; archived: boolean }) {
  const { tasks, error, isPending } = useTasks()
  const [adding, setAdding] = useState(false)
  const list = tasks.filter((t) => t.patientId === id)
  return (
    <section className="panel pad">
      <div className="section-title">
        <h2>
          <ClipboardCheck size={18} />
          Tâches du dossier
        </h2>
        <div className="button-row">
          <Link className="btn light sm" to={'/app/taches?vue=reminders&dossier=' + id}>
            Relances du dossier
          </Link>
          {!archived && (
            <button className="btn light sm" onClick={() => setAdding(true)}>
              <Plus size={16} />
              Nouvelle tâche
            </button>
          )}
        </div>
      </div>
      {isPending ? (
        <Working />
      ) : error ? (
        <ErrorBox error={error} />
      ) : list.length ? (
        list.map((t) => <TaskRow key={t.id} task={t} />)
      ) : (
        <Empty icon={ClipboardCheck} title="Aucune tâche liée à ce dossier" />
      )}
      {adding && <TaskForm draft={{ patientId: id }} onClose={() => setAdding(false)} />}
    </section>
  )
}
