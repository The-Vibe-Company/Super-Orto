import '../styles/mini-room.css'
import { useLayoutEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlarmClock,
  ArrowRight,
  ArrowUpRight,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  ClipboardCheck,
  FileCheck2,
  FileText,
  ListPlus,
  MessagesSquare,
  NotebookTabs,
  PackageCheck,
  Phone,
  RotateCcw,
  Truck,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { type Briefing as Review, briefDay } from '../../shared/briefing'
import { at, capitalize, formatDay } from '../../shared/dates'
import { euros } from '../../shared/finance'
import { patientName, reference, type PatientSummary } from '../../shared/models'
import { isSkipped, states, timeText, type Task, type Visit } from '../../shared/planning'
import { Avatar, Empty, ErrorBox, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { useNow, useVisits, useTasks } from './usePlanning'
import { VisitDetails } from './Visits'
import { TaskForm } from './Tasks'
import { downloadReport } from './Reports'
import '../styles/briefing.css'

type Item = { v: Visit; patient: PatientSummary; r: Review; tasks: Task[] }
type Flag = {
  label: string
  hint?: string
  icon: LucideIcon
  to?: string
  action?: 'visit' | Task
  tone?: 'calm' | 'ok'
}
function flags({ v, patient: p, r, tasks }: Item): Flag[] {
  const result: Flag[] = []
  const root = '/app/patients/' + p.id + '?onglet='
  if (r.family)
    result.push({
      icon: MessagesSquare,
      label: 'Demande de la famille',
      hint: 'Traiter la demande',
      to: root + 'famille',
    })
  if (v.status === 'scheduled')
    result.push({
      icon: CalendarCheck2,
      label: 'Confirmation en attente',
      action: 'visit',
      hint: 'Voir le rendez-vous',
    })
  if (r.missing)
    result.push({
      icon: Truck,
      label: 'Réception à vérifier',
      hint: r.missing + ' au laboratoire',
      to: root + 'laboratoire',
    })
  if (r.received)
    result.push({
      icon: PackageCheck,
      label: 'Dispositif au cabinet',
      hint: r.received + ' à remettre',
      tone: 'ok',
      to: root + 'laboratoire',
    })
  if (r.submitted)
    result.push({
      icon: ClipboardCheck,
      label: 'Réponses à relire',
      hint: String(r.submitted),
      to: root + 'famille&vue=forms',
    })
  if (r.pending)
    result.push({
      icon: FileText,
      label: 'Questionnaire en attente',
      hint: String(r.pending),
      to: root + 'famille&vue=forms',
      tone: 'calm',
    })
  if (r.reviews)
    result.push({
      icon: FileCheck2,
      label: 'Accord à revoir',
      hint: 'Suivi administratif',
      to: root + 'accords',
    })
  if (r.due)
    result.push({
      icon: Wallet,
      label: 'Échéances à cette date',
      hint: euros(r.due),
      to: root + 'finances',
      tone: 'calm',
    })
  if (!p.email && !p.phone && !p.guardianPhone)
    result.push({ icon: Phone, label: 'Contact à compléter', to: root + 'dossier' })
  for (const t of tasks)
    result.push({ icon: AlarmClock, label: t.title, hint: formatDay(t.dueOn, 'd LLL'), action: t })
  return result
}
const tabs = [
  { id: 'all', name: 'Tous' },
  { id: 'left', name: 'À relire' },
  { id: 'reminders', name: 'Avec rappels' },
  { id: 'checked', name: 'Relus' },
] as const
type Filter = (typeof tabs)[number]['id']

export function Briefing() {
  const { clinic, identity } = useWorkspace()
  const { visits, people, error: visitError, isPending: loading } = useVisits()
  const { tasks, error: taskError, isPending: loadingTasks } = useTasks()
  const [params, change] = useSearchParams()
  const today = useNow().toISODate()!
  const day = briefDay.safeParse(params.get('date')).data ?? today
  const query = useLiveResource<Review[]>('/briefing?date=' + day)
  const [filter, setFilter] = useState<Filter>('all')
  const [who, assign] = useState('')
  const [detail, setDetail] = useState<Visit>()
  const [draft, setDraft] = useState<Parameters<typeof TaskForm>[0]['draft']>()
  const { run, error, busy, setError } = useAction()
  const write = useWrite()
  const data = new Map((query.data ?? []).map((r) => [r.id, r]))
  const schedule = visits.filter(
    (v) => v.patientId && !isSkipped(v) && (!who || (v.practitionerId ?? '-') === who),
  )
  const next = schedule.find((v) => v.day > day)?.day
  const openTasks = new Map<string, Task[]>()
  for (const task of tasks)
    if (!task.doneAt && task.dueOn <= day && task.patientId) {
      const list = openTasks.get(task.patientId) ?? []
      list.push(task)
      openTasks.set(task.patientId, list)
    }
  const daily = schedule.filter((v) => v.day === day)
  const items = daily.flatMap((v) => {
    const patient = people.get(v.patientId!)
    const r = data.get(v.id)
    if (!patient || !r || r.visitVersion !== v.version) return []
    const row = { v, patient, r, tasks: openTasks.get(patient.id) ?? [] }
    return [{ ...row, flags: flags(row) }]
  })
  const checked = items.filter((o) => o.r.reviewedAt)
  const left = items.filter((o) => !o.r.reviewedAt)
  const reminders = items.filter((o) => o.flags.length)
  const byView = { all: items, checked, left, reminders }
  const result = byView[filter]
  const active =
    result.find((o) => o.v.id === params.get('rdv')) ??
    result.find((o) => !o.r.reviewedAt && o.v.status !== 'done') ??
    result[0]
  const index = result.indexOf(active)
  const roster = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const list = roster.current
    if (!list) return
    function position() {
      const selected = list?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
      if (!list || !selected) return
      const outer = list.getBoundingClientRect()
      const row = selected.getBoundingClientRect()
      if (row.left < outer.left || row.right > outer.right)
        list.scrollLeft += row.left - outer.left - (outer.width - row.width) / 2
      if (row.top < outer.top || row.bottom > outer.bottom)
        list.scrollTop += row.top - outer.top - (outer.height - row.height) / 2
    }
    const observer = new ResizeObserver(position)
    observer.observe(list)
    position()
    return () => observer.disconnect()
  }, [active?.v.id, filter, index])
  const problem = visitError || taskError || query.error
  const pending = loading || query.isPending || loadingTasks
  const waiting = !pending && !problem && items.length !== daily.length
  const team = clinic.members.filter((m) => m.role !== 'assistant')
  const agenda = '/app/agenda?date=' + day + '&vue=jour'
  const proportion = items.length ? Math.round((checked.length * 100) / items.length) : 0
  function go(date: string, visit?: string) {
    setError('')
    if (day !== date) setFilter('all')
    change({ date, ...(visit ? { rdv: visit } : {}) }, { replace: true })
  }
  function pick(record: typeof active) {
    if (record) go(day, record.v.id)
  }
  function shift(n: number) {
    go(at(day).plus({ days: n }).toISODate()!)
  }
  function reviewed() {
    const { v, r } = active
    const other = [...result.slice(index + 1), ...result.slice(0, index)].find((o) => !o.r.reviewedAt)
    void run(async () => {
      await write('/visits/' + v.id + '/briefing', 'PUT', {
        version: r.version,
        visitVersion: v.version,
        reviewed: !r.reviewedAt,
      })
      toast.success(r.reviewedAt ? 'Rendez-vous à relire' : 'Relecture partagée avec l’équipe')
      if (!r.reviewedAt && other) pick(other)
    })
  }
  function report() {
    void run(() =>
      downloadReport(
        {
          title: 'Briefing de l’équipe',
          subtitle:
            capitalize(formatDay(day, 'cccc d LLLL yyyy')) +
            ' · ' +
            (who === '-'
              ? 'Sans praticien'
              : (team.find((m) => m.id === who)?.name ?? 'Tout le cabinet')),
          clinic,
          author: identity.user.name,
          blocks: [
            {
              text:
                items.length +
                ' rendez-vous · ' +
                checked.length +
                ' relu' +
                (checked.length > 1 ? 's' : '') +
                ' · ' +
                reminders.length +
                ' avec rappels',
              highlight: true,
            },
            {
              columns: ['Heure', 'Dossier', 'Séance', 'Points à revoir', 'Relu'],
              widths: [0.8, 1, 1.9, 2.4, 0.65],
              rows: items.map(({ patient, v, r, tasks }) => [
                timeText(v.minute),
                reference(patient.number),
                v.kind + ' · F' + v.chair,
                [
                  v.status === 'scheduled' && 'Confirmation',
                  r.family > 0 && 'Famille',
                  r.submitted + r.pending > 0 && 'Questionnaire',
                  r.missing + r.received > 0 && 'Laboratoire',
                  r.reviews > 0 && 'Accord',
                  r.due > 0 && 'Échéances',
                  tasks.length > 0 && 'Tâches',
                  !patient.phone && !patient.email && !patient.guardianPhone && 'Contact',
                ]
                  .filter(Boolean)
                  .join(' · ') || '—',
                r.reviewedAt ? 'Oui' : '—',
              ]),
            },
          ],
          notice: 'Document de travail · Patients fictifs · Usage interne',
        },
        'super-orto-briefing-' + day,
      ),
    )
  }
  function entry(f: Flag, i: number) {
    const Icon = f.icon
    const body = (
      <>
        <i>
          <Icon size={17} />
        </i>
        <span>{f.label}</span>
        {f.hint && <small>{f.hint}</small>}
        <ChevronRight size={16} />
      </>
    )
    const cls = 'brief-flag ' + (f.tone ?? 'note')
    const action = f.action
    return f.to ? (
      <Link className={cls} key={i} to={f.to}>
        {body}
      </Link>
    ) : (
      <button
        className={cls}
        key={i}
        onClick={() => {
          if (action === 'visit') setDetail(active.v)
          else if (action) setDraft({ task: action })
        }}
      >
        {body}
      </button>
    )
  }
  return (
    <div className="briefing">
      <header className="page-title">
        <div>
          <h1>
            Briefing <em>d’équipe</em>
          </h1>
          <p>Préparez chaque rendez-vous, dossier par dossier.</p>
        </div>
        <div className="button-row">
          <Link to={agenda} className="btn light">
            <CalendarDays size={16} />
            Agenda
          </Link>
          <button
            className="btn"
            onClick={report}
            disabled={!items.length || busy || waiting || !!problem}
          >
            <FileText size={16} />
            Feuille du jour
          </button>
        </div>
      </header>
      <div className="panel brief-top">
        <i className="mini-room treatment" aria-hidden="true" />
        <section>
          <div className="brief-date">
            <button
              className="icon-btn"
              onClick={() => shift(-1)}
              disabled={day <= '1900-01-01'}
              aria-label="Jour précédent"
            >
              <ChevronLeft size={18} />
            </button>
            <label>
              {capitalize(
                formatDay(day, at(day).year === at(today).year ? 'cccc d LLLL' : 'ccc d LLL yyyy'),
              )}
              <input
                type="date"
                min="1900-01-01"
                max="2100-12-31"
                aria-label="Date du briefing"
                value={day}
                onChange={(e) => {
                  if (briefDay.safeParse(e.target.value).success) go(e.target.value)
                }}
              />
            </label>
            <button
              className="icon-btn"
              onClick={() => shift(1)}
              disabled={day >= '2100-12-31'}
              aria-label="Jour suivant"
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="brief-jump">
            {day !== today && (
              <button className="link" onClick={() => go(today)}>
                Aujourd’hui
              </button>
            )}
            {next && (
              <button className="link inline-icon" onClick={() => go(next)}>
                Prochaine journée <ArrowRight size={14} /> {formatDay(next, 'd LLL')}
              </button>
            )}
            {!next && day === today && (
              <span>
                {items.length} rendez-vous planifié{items.length > 1 ? 's' : ''}
              </span>
            )}
          </div>
        </section>
        <div className="brief-progress">
          <div>
            <span>Rendez-vous relus</span>
            <strong>
              {pending || waiting ? '…' : checked.length}
              <small> / {items.length}</small>
            </strong>
          </div>
          <div className="brief-meter">
            <svg viewBox="0 0 42 42" aria-hidden="true">
              <circle cx="21" cy="21" r="18" stroke="#e5edfc" />
              <circle
                cx="21"
                cy="21"
                r="18"
                pathLength="100"
                stroke="currentColor"
                strokeDasharray={proportion + ' 100'}
                strokeLinecap="round"
              />
            </svg>
            {proportion === 100 ? <CheckCheck size={24} /> : proportion + ' %'}
          </div>
        </div>
      </div>
      <div className="brief-tools">
        <div>
          {tabs.map((t) => (
            <button
              type="button"
              aria-pressed={t.id === filter}
              key={t.id}
              onClick={() => setFilter(t.id)}
            >
              {t.name} <b>{byView[t.id].length}</b>
            </button>
          ))}
        </div>
        <select
          aria-label="Praticien du briefing"
          value={who}
          onChange={(e) => {
            assign(e.target.value)
            setFilter('all')
          }}
        >
          <option value="">Tous les praticiens</option>
          <option value="-">Sans praticien</option>
          {team.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <ErrorBox error={problem || error} />
      {pending ? (
        <Working />
      ) : waiting ? (
        <section className="panel">
          <Empty
            icon={RotateCcw}
            title="L’agenda vient de changer"
            action={
              <button className="btn light" onClick={() => void query.refetch()}>
                Actualiser le briefing
              </button>
            }
          >
            Le briefing se synchronise avec les rendez-vous.
          </Empty>
        </section>
      ) : (
        !problem &&
        (!active ? (
          <section className="panel">
            <Empty
              icon={items.length ? CheckCircle2 : CalendarDays}
              title={
                items.length
                  ? filter === 'left'
                    ? 'Tous les rendez-vous ont été relus'
                    : 'Aucun rendez-vous dans cette sélection'
                  : 'Aucun rendez-vous ce jour'
              }
              action={
                items.length ? (
                  <button className="btn light" onClick={() => setFilter('all')}>
                    Tous les rendez-vous
                  </button>
                ) : next ? (
                  <button className="btn" onClick={() => go(next)}>
                    Préparer le {formatDay(next, 'd LLLL')} <ArrowRight size={16} />
                  </button>
                ) : (
                  <Link to={agenda} className="btn light">
                    Ouvrir l’agenda
                  </Link>
                )
              }
            />
          </section>
        ) : (
          <div className="brief-desk">
            <div className="panel brief-roster">
              <h2>
                Ordre de passage <span>{result.length}</span>
              </h2>
              <div ref={roster}>
                {result.map((o) => (
                  <button key={o.v.id} aria-pressed={o === active} onClick={() => pick(o)}>
                    <time>{timeText(o.v.minute)}</time>
                    <Avatar
                      name={patientName(o.patient)}
                      size={37}
                      portrait={o.patient.portrait}
                      color={o.patient.number}
                    />
                    <span>
                      <b>{patientName(o.patient)}</b>
                      <small>
                        {o.v.kind} · F{o.v.chair}
                      </small>
                    </span>
                    {!!o.flags.length && (
                      <i aria-label={o.flags.length + (o.flags.length > 1 ? ' rappels' : ' rappel')}>
                        {o.flags.length}
                      </i>
                    )}
                    {o.r.reviewedAt ? (
                      <CheckCircle2 className="brief-ok" aria-label="Relu" size={18} />
                    ) : (
                      <Circle className="brief-empty" aria-label="À relire" size={18} />
                    )}
                  </button>
                ))}
              </div>
            </div>
            <section className="panel brief-file">
              <div className="brief-banner">
                <div>
                  <span>
                    {timeText(active.v.minute)} · {active.v.length} min
                  </span>
                  <div>
                    <button
                      onClick={() => pick(result[index - 1])}
                      disabled={index <= 0}
                      aria-label="Fiche précédente"
                    >
                      <ChevronLeft size={17} />
                    </button>
                    <small>
                      {index + 1} / {result.length}
                    </small>
                    <button
                      onClick={() => pick(result[index + 1])}
                      disabled={index === result.length - 1}
                      aria-label="Fiche suivante"
                    >
                      <ChevronRight size={17} />
                    </button>
                  </div>
                </div>
                <Link to={'/app/patients/' + active.patient.id} className="brief-person">
                  <Avatar
                    name={patientName(active.patient)}
                    size={60}
                    color={active.patient.number}
                    portrait={active.patient.portrait}
                  />
                  <div>
                    <h2>
                      {patientName(active.patient)} <ArrowUpRight size={20} />
                    </h2>
                    <p>
                      {active.v.kind} · Fauteuil {active.v.chair}
                    </p>
                  </div>
                </Link>
                <div>
                  <span>
                    {team.find((m) => m.id === active.v.practitionerId)?.name || 'Sans praticien'}
                  </span>
                  <button onClick={() => setDetail(active.v)}>
                    {states[active.v.status]} <ArrowUpRight size={15} />
                  </button>
                </div>
              </div>
              <div className="brief-body">
                <div className="section-title">
                  <h3>Points à revoir</h3>
                  <button
                    className="link inline-icon"
                    onClick={() => setDraft({ patientId: active.patient.id, dueOn: day })}
                  >
                    <ListPlus size={17} />
                    Ajouter une tâche
                  </button>
                </div>
                {active.flags.length ? (
                  <div>{active.flags.map(entry)}</div>
                ) : (
                  <p className="brief-none">
                    <CheckCircle2 size={16} /> Aucun rappel pour cette séance.
                  </p>
                )}
                {!!active.v.remark && (
                  <p className="brief-remark">
                    <NotebookTabs size={16} />
                    {active.v.remark}
                  </p>
                )}
                <div className="brief-bottom">
                  {active.r.reviewedAt && (
                    <p>
                      <CheckCircle2 size={16} />
                      Relu par {active.r.reviewer ?? 'un membre de l’équipe'} le{' '}
                      {formatDay(active.r.reviewedAt, 'd LLL à HH:mm')}
                    </p>
                  )}
                  <div className="button-row">
                    <button className="btn light" onClick={() => setDetail(active.v)}>
                      <CalendarDays size={16} />
                      Rendez-vous
                    </button>
                    <button
                      className={'btn' + (active.r.reviewedAt ? ' light' : '')}
                      disabled={busy}
                      onClick={reviewed}
                    >
                      {active.r.reviewedAt ? (
                        <>
                          <RotateCcw size={15} />
                          Remettre à relire
                        </>
                      ) : (
                        <>
                          <Check size={16} />
                          Marquer comme relu
                        </>
                      )}
                    </button>
                  </div>
                  <p>
                    La relecture est partagée avec l’équipe. Les rappels restent visibles jusqu’à leur
                    traitement.
                  </p>
                </div>
              </div>
            </section>
          </div>
        ))
      )}
      {detail && <VisitDetails item={detail} onClose={() => setDetail(undefined)} />}
      {draft && <TaskForm draft={draft} onClose={() => setDraft(undefined)} />}
    </div>
  )
}
