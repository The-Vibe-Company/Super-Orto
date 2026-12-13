import { CancellationMatch } from './Offers'
import { useState, useEffect, type DragEvent } from 'react'
import {
  CalendarDays,
  CalendarOff,
  Download,
  Globe,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  List,
  LockKeyhole,
  Plus,
  UserRound,
} from 'lucide-react'
import { useSearchParams, Link } from 'react-router-dom'
import { at, capitalize, formatDay, today } from '../../shared/dates'
import {
  isSkipped,
  timeText,
  visitKinds,
  type EventDraft,
  type Visit,
  states,
} from '../../shared/planning'
import { patientName } from '../../shared/models'
import { Empty, ErrorBox, Working } from '../components/Controls'
import { useWorkspace } from './context'
import { useNow, useVisits } from './usePlanning'
import { VisitBadge, VisitForm, VisitDetails } from './Visits'
import { CalendarExport, Closures, MonthCalendar } from './CalendarTools'

const modes = { day: 'jour', week: 'semaine', month: 'mois', list: 'liste' } as const
type View = keyof typeof modes
const px = 1.76
type Column = { day: string; chair?: number; visits: Visit[] }
// Give simultaneous visits separate lanes, but let disjoint appointments use the entire column.
function layout(items: Visit[]) {
  type EventPosition = { v: Visit; lane: number; size: number }
  const out: EventPosition[] = []
  let group: EventPosition[] = []
  let ends: number[] = []
  for (const v of items) {
    if (ends.length && v.minute >= Math.max(...ends)) {
      group = []
      ends = []
    }
    const available = ends.findIndex((t) => t <= v.minute)
    const lane = available < 0 ? ends.length : available
    ends[lane] = v.minute + v.length
    const item = { v, lane, size: ends.length }
    group.push(item)
    out.push(item)
    for (const other of group) other.size = ends.length
  }
  return out
}

export function Agenda() {
  const { clinic } = useWorkspace()
  const { visits, people, error, isPending } = useVisits()
  const dateNow = useNow(),
    time = dateNow.hour * 60 + dateNow.minute
  const [params, setParams] = useSearchParams()
  const current = params.get('date') ?? today()
  const date = at(current).isValid ? at(current) : dateNow
  const day = date.toISODate()!
  const defaultView = window.matchMedia('(max-width:760px)').matches ? 'day' : 'week'
  const view: View =
    (Object.keys(modes) as View[]).find((k) => params.get('vue') === modes[k]) ?? defaultView
  const [tool, setTool] = useState<'export' | 'closures'>()
  const [selected, select] = useState<Visit>()
  const [draft, setDraft] = useState<EventDraft>()
  const [chair, setChair] = useState(0),
    [who, setWho] = useState('')
  const [drag, setDrag] = useState<Visit>(),
    [target, setTarget] = useState('')
  const { settings } = clinic
  function go(newDay: string, mode: View = view) {
    if (newDay >= '1900-01-01' && newDay <= '2100-12-31') setParams({ date: newDay, vue: modes[mode] })
  }
  function step(n: number) {
    go(date.plus(view === 'month' ? { months: n } : { days: n * (view === 'day' ? 1 : 7) }).toISODate()!)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.shiftKey ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof Element &&
          e.target.closest('input, textarea, select, [role=combobox], [contenteditable=true]'))
      )
        return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        step(e.key === 'ArrowRight' ? 1 : -1)
      } else if (e.key === 'Home') {
        e.preventDefault()
        go(today())
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const monday = date.startOf('week')
  const week = Array.from({ length: 7 }, (_, i) => monday.plus({ days: i }).toISODate()!)
  const range = visits.filter(
    (v) =>
      (view === 'day'
        ? v.day === day
        : view === 'month'
          ? v.day.slice(0, 7) === day.slice(0, 7)
          : week.includes(v.day)) &&
      (v.patientId || !isSkipped(v)) &&
      (!chair || v.chair === chair) &&
      (!who || v.practitionerId === who || (!v.patientId && !v.practitionerId)),
  )
  const shown = range.filter((v) => !isSkipped(v))
  const hours = {
    start: Math.min(settings.open, ...shown.map((v) => Math.floor(v.minute / 60))),
    end: Math.max(settings.close, ...shown.map((v) => Math.ceil((v.minute + v.length) / 60))),
  }
  const minutes = Array.from(
    { length: (hours.end - hours.start) * 2 },
    (_, i) => hours.start * 60 + i * 30,
  )
  const chairs = Array.from(
    { length: Math.max(settings.chairs, ...shown.map((v) => v.chair)) },
    (_, i) => i + 1,
  )
  const columns: Column[] =
    view === 'day'
      ? chairs
          .filter((n) => !chair || chair === n)
          .map((n) => ({ day, chair: n, visits: shown.filter((v) => v.chair === n) }))
      : week
          .filter(
            (d) =>
              settings.workdays.includes(at(d).weekday) || d === day || shown.some((v) => v.day === d),
          )
          .map((d) => ({ day: d, visits: shown.filter((v) => v.day === d) }))
  const patient = (v: Visit) => v.patientId && people.get(v.patientId)
  const title = (v: Visit) => {
    const p = patient(v)
    return p ? patientName(p) : v.remark || v.kind
  }
  function open(c: Column, minute: number, drop = false) {
    const num =
      c.chair ||
      chair ||
      (drop && drag
        ? drag.chair
        : chairs.find(
            (n) =>
              !c.visits.some(
                (v) => v.chair === n && minute < v.minute + v.length && v.minute < minute + 30,
              ),
          )) ||
      1
    setDraft({
      day: c.day,
      minute,
      chair: num,
      visit: drop ? drag : undefined,
      practitionerId: drop ? drag?.practitionerId : who || null,
    })
    setDrag(undefined)
    setTarget('')
  }
  function over(e: DragEvent, code: string) {
    if (!drag) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setTarget(code)
  }
  const saved = (v: Visit) => go(v.day, view)
  const heading =
    view === 'day'
      ? capitalize(date.toFormat('cccc d LLLL yyyy'))
      : view === 'month'
        ? capitalize(date.toFormat('LLLL yyyy'))
        : (monday.month === monday.plus({ days: 6 }).month ? monday.day : monday.toFormat('d LLL')) +
          ' – ' +
          monday.plus({ days: 6 }).toFormat('d LLLL yyyy')
  const add = () => setDraft({ day, chair: chair || 1, practitionerId: who || null })
  return (
    <>
      <header className="page-title">
        <div>
          <h1>Agenda</h1>
          <p>
            {shown.filter((v) => v.patientId).length} rendez-vous{' '}
            {view === 'day' ? 'sur la journée' : view === 'month' ? 'sur le mois' : 'sur la semaine'} ·
            Heure de Paris
          </p>
        </div>
        <div className="button-row">
          <Link
            className="btn light"
            to="/app/familles/premiere-visite"
            title="Premières visites en ligne"
          >
            <Globe size={16} />
            En ligne
          </Link>
          <button
            className="btn light"
            onClick={() => setDraft({ kind: 'Indisponibilité', day, chair: chair || 1 })}
          >
            <LockKeyhole size={16} />
            Bloquer
          </button>
          <button className="btn" onClick={add}>
            <CalendarPlus size={17} />
            Nouveau rendez-vous
          </button>
        </div>
      </header>
      <CancellationMatch />
      <div className="agenda panel">
        <div className="agenda-top">
          <div className="agenda-date">
            <div className="button-row">
              <button className="icon-btn" onClick={() => step(-1)} aria-label="Période précédente">
                <ChevronLeft size={17} />
              </button>
              <button className="icon-btn" onClick={() => step(1)} aria-label="Période suivante">
                <ChevronRight size={17} />
              </button>
            </div>
            <label>
              <CalendarDays size={17} />
              {heading}
              <input
                aria-label="Aller à la date"
                type="date"
                value={day}
                min="1900-01-01"
                max="2100-12-31"
                onClick={(e) => e.currentTarget.showPicker?.()}
                onChange={(e) => {
                  if (e.target.value) go(e.target.value)
                }}
              />
            </label>
          </div>
          <div className="button-row">
            <button className="btn light sm" onClick={() => go(today())}>
              Aujourd’hui
            </button>
            <div className="switch-view">
              {(['day', 'week', 'month', 'list'] as const).map((mode) => (
                <button key={mode} aria-pressed={view === mode} onClick={() => go(day, mode)}>
                  {mode === 'day' ? (
                    'Jour'
                  ) : mode === 'week' ? (
                    'Semaine'
                  ) : mode === 'month' ? (
                    'Mois'
                  ) : (
                    <>
                      <List size={15} /> Liste
                    </>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="calendar-filters">
          <select
            aria-label="Filtrer par fauteuil"
            value={chair}
            onChange={(e) => setChair(+e.target.value)}
          >
            <option value={0}>Tous les fauteuils</option>
            {chairs.map((n) => (
              <option key={n} value={n}>
                Fauteuil {n}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrer par praticien"
            value={who}
            onChange={(e) => setWho(e.target.value)}
          >
            <option value="">Tous les praticiens</option>
            {clinic.members
              .filter((m) => m.role !== 'assistant')
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
          <div className="calendar-utilities">
            <button type="button" className="btn sm light" onClick={() => setTool('closures')}>
              <CalendarOff size={15} />
              Fermetures
            </button>
            <button
              type="button"
              className="btn sm light"
              onClick={() => setTool('export')}
              disabled={!shown.length}
            >
              <Download size={15} />
              Exporter
            </button>
          </div>
          {range.length > shown.length && view !== 'list' && view !== 'month' && (
            <button className="link" onClick={() => go(day, 'list')}>
              Voir les absences et annulations
            </button>
          )}
        </div>
        <ErrorBox error={error} />
        {isPending ? (
          <Working />
        ) : view === 'month' ? (
          <MonthCalendar day={day} list={shown} chair={chair} open={(d) => go(d, 'day')} />
        ) : view === 'list' ? (
          <div className="week-list">
            {!range.length && (
              <Empty
                icon={CalendarDays}
                title="Semaine libre"
                action={
                  <button className="btn light" onClick={add}>
                    <Plus size={16} />
                    Planifier un rendez-vous
                  </button>
                }
              />
            )}
            {week.map(
              (d) =>
                range.some((v) => v.day === d) && (
                  <div key={d}>
                    <h3>{capitalize(formatDay(d, 'cccc d LLLL'))}</h3>
                    {range
                      .filter((v) => v.day === d)
                      .map((v) => (
                        <button key={v.id} onClick={() => select(v)}>
                          <time>{timeText(v.minute)}</time>
                          <span>
                            <b>{title(v)}</b>
                            <small>
                              {v.kind} · {v.length} min · Fauteuil {v.chair}
                            </small>
                          </span>
                          <VisitBadge status={v.status} />
                          <ChevronRight size={16} />
                        </button>
                      ))}
                  </div>
                ),
            )}
          </div>
        ) : (
          <>
            <div className="cal-scroll">
              <div
                className="cal-grid"
                style={{
                  gridTemplateColumns:
                    '56px repeat(' +
                    columns.length +
                    ',minmax(' +
                    (view === 'week' ? 122 : 147) +
                    'px,1fr))',
                }}
              >
                <div className="cal-head clock">
                  <Clock3 size={15} />
                </div>
                {columns.map((c, i) => (
                  <div className={'cal-head' + (c.day === today() ? ' current' : '')} key={i}>
                    {c.chair ? (
                      <span>Fauteuil {c.chair}</span>
                    ) : (
                      <button
                        aria-label={'Voir la journée du ' + formatDay(c.day)}
                        onClick={() => go(c.day, 'day')}
                      >
                        {capitalize(formatDay(c.day, 'ccc'))}
                        <b>{at(c.day).day}</b>
                      </button>
                    )}
                  </div>
                ))}
                <div className="time-column">
                  {minutes
                    .filter((_, i) => !(i % 2))
                    .map((m) => (
                      <span style={{ height: 60 * px }} key={m}>
                        {timeText(m)}
                      </span>
                    ))}
                </div>
                {columns.map((c, i) => (
                  <div key={i} className={'cal-col' + (c.day === today() ? ' is-today' : '')}>
                    {minutes.map((m) => {
                      const code = i + '_' + m
                      const off =
                        !settings.workdays.includes(at(c.day).weekday) ||
                        m < settings.open * 60 ||
                        m >= settings.close * 60 ||
                        (settings.lunch && m >= 720 && m < 840)
                      return (
                        <button
                          key={m}
                          className={
                            'cal-slot' + (off ? ' off' : '') + (target === code ? ' drag-over' : '')
                          }
                          style={{ height: 30 * px }}
                          onClick={() => open(c, m)}
                          aria-label={
                            'Réserver le ' +
                            formatDay(c.day) +
                            ' à ' +
                            timeText(m) +
                            (c.chair ? ' au fauteuil ' + c.chair : '')
                          }
                          onDragOver={(e) => over(e, code)}
                          onDrop={(e) => {
                            if (drag) {
                              e.preventDefault()
                              open(c, m, true)
                            }
                          }}
                        >
                          <Plus size={15} />
                          <span>{timeText(m)}</span>
                        </button>
                      )
                    })}
                    {layout(c.visits).map(({ v, lane, size }) => {
                      const movable = ['scheduled', 'confirmed'].includes(v.status)
                      return (
                        <button
                          key={v.id}
                          type="button"
                          className={
                            'cal-event ' +
                            visitKinds[v.kind].color +
                            (v.status === 'done' ? ' finished' : '') +
                            (v.length < 30 ? ' short' : '')
                          }
                          draggable={movable}
                          onClick={() => select(v)}
                          title={title(v) + ' · ' + v.kind + ' · ' + states[v.status]}
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = 'move'
                            e.dataTransfer.setData('text/plain', 'Déplacer le rendez-vous')
                            setDrag(v)
                          }}
                          onDragEnd={() => {
                            setDrag(undefined)
                            setTarget('')
                          }}
                          style={{
                            top: (v.minute - hours.start * 60) * px + 1.5,
                            height: v.length * px - 3,
                            left: 'calc(' + (lane * 100) / size + '% + 3px)',
                            width: 'calc(' + 100 / size + '% - 6px)',
                          }}
                        >
                          <b>
                            {v.status === 'done' ? (
                              <Check size={13} />
                            ) : v.status === 'waiting' ? (
                              <Clock3 size={12} />
                            ) : v.status === 'seated' ? (
                              <UserRound size={12} />
                            ) : null}
                            {v.length < 30 && <time>{timeText(v.minute)}</time>}
                            {title(v)}
                          </b>
                          {v.length >= 30 && (
                            <span>
                              {timeText(v.minute)} · {v.kind}
                            </span>
                          )}
                          {v.length >= 45 && (
                            <small>
                              F{v.chair} · {states[v.status]}
                            </small>
                          )}
                        </button>
                      )
                    })}
                    {c.day === today() && time >= hours.start * 60 && time < hours.end * 60 && (
                      <div className="now-line" style={{ top: (time - hours.start * 60) * px }} />
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="cal-foot">
              Sélectionnez un créneau pour réserver. Sur ordinateur, glissez un rendez-vous pour le
              déplacer.
            </div>
          </>
        )}
      </div>
      {selected && <VisitDetails item={selected} onClose={() => select(undefined)} onSaved={saved} />}
      {draft && <VisitForm draft={draft} onClose={() => setDraft(undefined)} onSaved={saved} />}
      {tool === 'closures' && (
        <Closures day={day} chair={chair} go={(d) => go(d, 'day')} onClose={() => setTool(undefined)} />
      )}
      {tool === 'export' && (
        <CalendarExport
          range={shown}
          title={title}
          heading={heading}
          filter={
            (chair ? 'Fauteuil ' + chair : 'Tous les fauteuils') +
            ' · ' +
            (clinic.members.find((m) => m.id === who)?.name ?? 'Tous les praticiens')
          }
          onClose={() => setTool(undefined)}
        />
      )}
    </>
  )
}
