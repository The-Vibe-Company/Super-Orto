import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  Archive,
  ArrowUpRight,
  BellRing,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  CircleArrowDown,
  ClipboardCheck,
  Coins,
  FileCheck2,
  Files,
  FileText,
  History,
  ListFilter,
  Mail,
  MessageSquareText,
  Palette,
  PencilLine,
  Phone,
  ReceiptText,
  RotateCcw,
  Route,
  ScanLine,
  Search,
  Ticket,
  Truck,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { type Dossier } from '../../shared/models'
import { at, capitalize, formatDay } from '../../shared/dates'
import {
  allHistory,
  atPeriod,
  eventKey,
  eventUrl,
  filterEvents,
  groupDates,
  origins,
  periods,
  recordEvents,
  sectionOf,
  sections,
  type EventItem,
  type Criteria,
  type Origin,
  type Scope,
} from '../../shared/timeline'
import { timeText } from '../../shared/planning'
import { ErrorBox, Empty, Modal, Working } from '../components/Controls'
import { useResource, useSectionView, useWorkspace } from './context'
import { useNow, useVisits } from './usePlanning'
import { VisitDetails } from './Visits'
import { Log } from './ActivityLog'
import { TimelinePrint } from './TimelinePrint'
import { categories, multiplicity, TimelineChart } from './TimelineChart'
import '../styles/timeline.css'

const icons: Record<Origin, LucideIcon> = {
  visit: CalendarDays,
  departure: Ticket,
  note: MessageSquareText,
  care: Route,
  chart: ScanLine,
  file: Files,
  annotation: PencilLine,
  letter: Mail,
  form: ClipboardCheck,
  colour: Palette,
  call: Phone,
  reminder: BellRing,
  quote: Wallet,
  bill: ReceiptText,
  payment: Coins,
  coverage: FileCheck2,
  lab: Truck,
  task: CheckSquare,
  record: Archive,
}
const actions: Record<Origin, string> = {
  visit: 'Voir le rendez-vous',
  departure: 'Voir la séance liée à ce départ',
  note: 'Lire la note',
  care: 'Ouvrir le parcours',
  chart: 'Revoir le schéma en 3D',
  colour: 'Revoir la palette en 3D',
  file: 'Voir le document',
  annotation: 'Revoir cette annotation',
  letter: 'Voir les courriers',
  form: 'Voir les questionnaires',
  call: 'Retrouver les appels',
  reminder: 'Voir les relances',
  quote: 'Voir les devis',
  payment: 'Voir les règlements',
  bill: 'Voir les factures',
  coverage: 'Voir les accords',
  lab: 'Voir le laboratoire',
  task: 'Voir les tâches',
  record: 'Ouvrir le dossier',
}
const scopes: Record<Scope, string> = {
  history: 'Jusqu’à aujourd’hui',
  future: 'Dès demain',
  all: 'Tout',
}
const dates = Object.keys(scopes) as Scope[]
const batch = 36
export type Journey = { criteria: Criteria; slice?: string; amount: number; position?: string }
type Memory = RefObject<Journey | undefined>
type Props = Dossier & { archive: ReactNode; memory: Memory }
function Session({ item, close }: { item: EventItem; close: () => void }) {
  const { visits, isPending, error } = useVisits()
  const current = visits.find((v) => v.id === item.id)
  if (!current || error)
    return (
      <Modal title="Rendez-vous" onClose={close}>
        {isPending ? <Working /> : <ErrorBox error={error || 'Ce rendez-vous n’est plus disponible.'} />}
      </Modal>
    )
  return <VisitDetails item={current} onClose={close} />
}
function RecordLine({
  event: e,
  patient,
  open,
  remember,
}: {
  event: EventItem
  patient: string
  open: (e: EventItem) => void
  remember: () => void
}) {
  const { url } = useWorkspace()
  const Icon = icons[e.source]
  const inDialog = e.source === 'visit' || e.source === 'departure' || e.source === 'note'
  const title = [actions[e.source], e.title, formatDay(e.day)].join(' · ')
  const children = (
    <>
      <span className="trace-symbol">
        <Icon size={17} />
      </span>
      <span className="trace-info">
        <span>
          <em>{origins[e.source][1]}</em>
          {e.minute != null && <time>{timeText(e.minute)}</time>}
        </span>
        <b>{e.title}</b>
        {(e.info || e.author) && <small>{[e.info, e.author].filter(Boolean).join(' · ')}</small>}
        {e.text && <small className="trace-excerpt">{e.text}</small>}
      </span>
      {e.preview && (
        <img
          alt=""
          loading="lazy"
          src={'/api' + url + '/patients/' + patient + '/files/' + e.id + '/preview'}
        />
      )}
      {e.status && <span className="trace-state">{e.status}</span>}
      {inDialog ? <ChevronRight size={16} /> : <ArrowUpRight size={16} />}
    </>
  )
  return (
    <li className={'trace-' + sectionOf(e)} data-spot={eventKey(e)}>
      {inDialog ? (
        <button className="trace-point" type="button" onClick={() => open(e)} title={title}>
          {children}
        </button>
      ) : (
        <Link className="trace-point" to={eventUrl(patient, e)} title={title} onClick={remember}>
          {children}
        </Link>
      )}
    </li>
  )
}

function Chronicle({
  patient,
  notes,
  memory,
}: {
  patient: Dossier['patient']
  notes: Dossier['notes']
  memory: Memory
}) {
  const path = '/patients/' + patient.id + '/history'
  const { data, error, isPending } = useResource<EventItem[]>(path)
  const day = useNow().toISODate()!
  const [query, apply] = useState<Journey>(
    () => memory.current ?? { criteria: allHistory, amount: batch },
  )
  const { criteria, slice, amount } = query
  const [filters, adjust] = useState(() => !!(criteria.from || criteria.to))
  const [opened, open] = useState<string>()
  const [print, showPrint] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  const returned = useRef(memory.current?.position)
  const all = useMemo(() => recordEvents(data ?? [], patient, notes), [data, patient, notes])
  const span = useMemo(
    () =>
      filterEvents(
        all,
        { ...allHistory, scope: criteria.scope, from: criteria.from, to: criteria.to },
        day,
      ),
    [all, criteria.scope, criteria.from, criteria.to, day],
  )
  const base = useMemo(() => filterEvents(all, { ...criteria, section: '' }, day), [all, criteria, day])
  const scoped = useMemo(
    () => (criteria.section ? base.filter((e) => sectionOf(e) === criteria.section) : base),
    [base, criteria.section],
  )
  const scale = useMemo(() => periods(scoped, day, span), [scoped, day, span])
  const current = scale.find((p) => p.id === slice)
  const list = useMemo(() => atPeriod(scoped, current), [scoped, current])
  const feed = useMemo(() => groupDates(list.slice(0, amount)), [list, amount])
  const active = all.find((e) => eventKey(e) === opened)
  const invalid = !!criteria.from && !!criteria.to && criteria.from > criteria.to
  const anyFilter =
    criteria.section ||
    criteria.search ||
    criteria.from ||
    criteria.to ||
    current ||
    criteria.scope !== 'history'
  const scopeList = useMemo(() => atPeriod(base, current), [base, current])
  const counts = categories.map((key) => ({
    key,
    label: sections[key],
    count: scopeList.filter((e) => sectionOf(e) === key).length,
  }))
  const future = all.filter((e) => e.day > day).length
  function update(next: Partial<Criteria>) {
    const state = {
      criteria: { ...criteria, ...next },
      amount: batch,
      slice: 'scope' in next || 'from' in next || 'to' in next ? undefined : current?.id,
    }
    apply(state)
    memory.current = state
  }
  function shift(next: Partial<Journey>) {
    const state = { ...query, ...next, position: undefined }
    apply(state)
    memory.current = state
  }
  useEffect(() => {
    if (!data || !returned.current || !top.current) return
    const ref = returned.current
    const spot = Array.from(top.current.querySelectorAll<HTMLElement>('[data-spot]')).find(
      (el) => el.dataset.spot === ref,
    )
    if (spot) {
      spot.scrollIntoView({ block: 'center', behavior: 'instant' })
      spot.querySelector<HTMLElement>('.trace-point')?.focus({ preventScroll: true })
    }
    returned.current = undefined
    if (memory.current) memory.current = { ...memory.current, position: undefined }
  }, [data, memory])
  if (isPending) return <Working />
  if (error) return <ErrorBox error={error} />
  return (
    <div ref={top} className="trace-body">
      <div className="trace-action trace-head">
        <div className="switch-view">
          {dates.map((scope) => (
            <button
              type="button"
              key={scope}
              aria-pressed={criteria.scope === scope}
              onClick={() => update({ scope })}
            >
              {scopes[scope]}
              {scope === 'future' && future > 0 ? ' · ' + future : ''}
            </button>
          ))}
        </div>
        <button
          className="btn light sm"
          type="button"
          disabled={!list.length}
          onClick={() => showPrint(true)}
        >
          <FileText size={16} />
          Synthèse PDF
        </button>
      </div>
      <TimelineChart
        periods={scale}
        items={list}
        period={current}
        onPeriod={(p) => shift({ slice: p?.id, amount: batch })}
      />
      <div className="trace-controls">
        <div>
          <Search size={16} />
          <input
            aria-label="Rechercher dans la chronologie"
            type="search"
            placeholder="Événement, note…"
            value={criteria.search}
            onChange={(e) => update({ search: e.target.value })}
          />
        </div>
        <button
          className="btn light sm"
          type="button"
          aria-expanded={filters}
          onClick={() => adjust(!filters)}
        >
          <ListFilter size={15} />
          {!filters && (criteria.from || criteria.to) ? 'Dates filtrées' : 'Dates'}
        </button>
        {anyFilter && (
          <button
            type="button"
            className="link"
            onClick={() => {
              update(allHistory)
              adjust(false)
            }}
          >
            <RotateCcw size={14} />
            Réinitialiser
          </button>
        )}
      </div>
      {filters && (
        <div className="trace-range">
          <label className="field">
            Du
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              value={criteria.from}
              onChange={(e) => update({ from: e.target.value })}
            />
          </label>
          <label className="field">
            Au
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              value={criteria.to}
              onChange={(e) => update({ to: e.target.value })}
            />
          </label>
          {(criteria.from || criteria.to) && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Effacer les deux dates"
              onClick={() => update({ from: '', to: '' })}
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}
      {invalid && (
        <ErrorBox error="Choisissez une date de fin postérieure ou égale à la date de début." />
      )}
      <div className="trace-sections" role="group" aria-label="Rubriques du dossier">
        <button type="button" aria-pressed={!criteria.section} onClick={() => update({ section: '' })}>
          Toutes <span>{scopeList.length}</span>
        </button>
        {counts.map(({ key, label, count }) => (
          <button
            className={'trace-' + key}
            type="button"
            key={key}
            aria-pressed={criteria.section === key}
            onClick={() => update({ section: criteria.section === key ? '' : key })}
          >
            <i />
            {label}
            <span>{count}</span>
          </button>
        ))}
      </div>
      {!list.length ? (
        <Empty
          icon={CalendarClock}
          title={anyFilter ? 'Aucun événement pour cette sélection' : 'Aucun événement'}
        />
      ) : (
        <div className="trace-stream">
          {feed.map(({ day: d, entries }) => (
            <div key={d} className="trace-group">
              <div>
                <time dateTime={d}>
                  <b>{d === day ? 'Aujourd’hui' : capitalize(formatDay(d, 'ccc d LLL'))}</b>
                  <small>{d === day ? formatDay(d, 'd LLL yyyy') : at(d).year}</small>
                </time>
              </div>
              <ol>
                {entries.map((e) => (
                  <RecordLine
                    key={eventKey(e)}
                    event={e}
                    patient={patient.id}
                    open={(item) => open(eventKey(item))}
                    remember={() => {
                      memory.current = { ...query, position: eventKey(e) }
                    }}
                  />
                ))}
              </ol>
            </div>
          ))}
          {list.length > amount && (
            <button className="btn light trace-more" onClick={() => shift({ amount: amount + batch })}>
              <CircleArrowDown size={16} />
              Afficher la suite · {multiplicity(list.length - amount)}{' '}
              {list.length - amount === 1 ? 'restant' : 'restants'}
            </button>
          )}
        </div>
      )}
      <p className="hint trace-foot">
        Dates des événements et statuts actuels. Les travaux du laboratoire sont classés par échéance. Le
        journal conserve la date de saisie des actions récentes.
      </p>
      {(active?.source === 'visit' || active?.source === 'departure') && (
        <Session item={active} close={() => open(undefined)} />
      )}
      {active?.source === 'note' && (
        <Modal
          title="Note de suivi"
          icon={MessageSquareText}
          onClose={() => open(undefined)}
          footer={
            <Link
              className="btn"
              onClick={() => {
                memory.current = { ...query, position: eventKey(active) }
              }}
              to={eventUrl(patient.id, active)}
            >
              Voir les notes
              <ArrowUpRight size={16} />
            </Link>
          }
        >
          <div className="trace-note">
            <h3>{active.title}</h3>
            <p className="hint">
              {[formatDay(active.day), active.info, active.author].filter(Boolean).join(' · ')}
            </p>
            <p>{active.text}</p>
          </div>
        </Modal>
      )}
      {print && <TimelinePrint patient={patient} items={list} onClose={() => showPrint(false)} />}
    </div>
  )
}
export default function Timeline({ patient, notes, activity, archive, memory }: Props) {
  const [view, setView] = useSectionView(['chrono', 'journal'])
  return (
    <section className="panel pad trace-panel">
      <header className="trace-action">
        <h2>
          <History size={19} />
          Historique du dossier
        </h2>
        {archive}
      </header>
      <div className="tab-row detail-tabs trace-view">
        <button aria-pressed={view === 'chrono'} onClick={() => setView('chrono')}>
          <Activity size={15} />
          Chronologie
        </button>
        <button aria-pressed={view === 'journal'} onClick={() => setView('journal')}>
          <History size={15} />
          Journal des actions
        </button>
      </div>
      {view === 'journal' ? (
        <>
          <p className="hint">
            Les 100 dernières actions enregistrées dans le dossier, par ordre de saisie.
          </p>
          <Log items={activity} />
        </>
      ) : (
        <Chronicle patient={patient} notes={notes} memory={memory} />
      )}
    </section>
  )
}
