import { gaps, periodsOn } from '../../shared/hours'
import { doctorMinutes, splitTime } from '../../shared/passages'
import { passageText } from '../lib/passageText'
import { useAgendaOptions, DayGrouping } from './AgendaOptions'
import '../styles/planner.css'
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
import { isSkipped, timeText, type EventDraft, type Visit, states } from '../../shared/planning'
import { patientName, reference } from '../../shared/models'
import { Avatar, Empty, ErrorBox, Working } from '../components/Controls'
import { useWorkspace } from './context'
import { useNow, useVisits } from './usePlanning'
import { VisitBadge, VisitForm, VisitDetails } from './Visits'
import { CalendarExport, Closures, MonthCalendar } from './CalendarTools'

const modes = { day: 'jour', week: 'semaine', month: 'mois', list: 'liste' } as const
type View = keyof typeof modes
type Column = { day: string; chair?: number; provider?: string | null; label?: string; visits: Visit[] }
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
  const team = view === 'day' && params.get('par') === 'praticien'
  function go(newDay: string, mode: View = view, byPerson = team) {
    if (newDay >= '1900-01-01' && newDay <= '2100-12-31')
      setParams({
        date: newDay,
        vue: modes[mode],
        ...(mode === 'day' && byPerson ? { par: 'praticien' } : {}),
      })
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
      if (e.key === 'Escape' && options.wide) {
        options.expand(false)
        return
      }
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
  const options = useAgendaOptions(chairs)
  const { px } = options
  const practitioners = clinic.members.filter((m) => m.role !== 'assistant')
  const known = new Set(practitioners.map((p) => p.id))
  const teamColumns: Column[] = team
    ? practitioners
        .filter((m) => !who || who === m.id)
        .map((m) => ({
          day,
          provider: m.id,
          label: m.name,
          visits: shown.filter((v) => v.practitionerId === m.id),
        }))
    : []
  if (team && (!who || shown.some((v) => !v.practitionerId)))
    teamColumns.push({
      day,
      provider: null,
      label: 'Sans praticien',
      visits: shown.filter((v) => !v.practitionerId || !known.has(v.practitionerId)),
    })
  const columns: Column[] = team
    ? teamColumns
    : view === 'day'
      ? chairs
          .filter((n) => !chair || chair === n)
          .map((n) => ({ day, chair: n, visits: shown.filter((v) => v.chair === n) }))
      : week
          .filter(
            (d) =>
              settings.workdays.includes(at(d).weekday) || d === day || shown.some((v) => v.day === d),
          )
          .map((d) => ({ day: d, visits: shown.filter((v) => v.day === d) }))
  const openings = columns.map((c) =>
    periodsOn(settings, c.day, c.provider === undefined ? who : c.provider),
  )
  const occupied = columns.map((c) =>
    c.visits
      .map((v) => ({ start: v.minute, end: v.minute + v.length }))
      .sort((a, b) => a.start - b.start),
  )
  const patient = (v: Visit) => v.patientId && people.get(v.patientId)
  const title = (v: Visit, mask = options.mask) => {
    const p = patient(v)
    if (mask) return p ? reference(p.number) : v.patientId ? 'Rendez-vous' : 'Plage bloquée'
    return p ? patientName(p) : v.remark || v.kind
  }
  function portrait(v: Visit, size = 32) {
    const p = patient(v)
    return !options.mask && p ? (
      <Avatar name={patientName(p)} color={p.number} portrait={p.portrait} size={size} />
    ) : null
  }
  function open(c: Column, minute: number, drop = false) {
    const dayVisits = visits.filter(
      (v) => v.day === c.day && !isSkipped(v) && (!drop || drag?.id !== v.id),
    )
    const available = (n: number) =>
      !dayVisits.some(
        (v) =>
          v.chair === n &&
          minute < v.minute + v.length &&
          v.minute < minute + (drop && drag ? drag.length : 30),
      )
    const num =
      c.chair ||
      chair ||
      (drop && drag && available(drag.chair) ? drag.chair : chairs.find(available)) ||
      1
    setDraft({
      day: c.day,
      minute,
      chair: num,
      visit: drop ? drag : undefined,
      practitionerId: c.provider !== undefined ? c.provider : drop ? drag?.practitionerId : who || null,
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
  const add = () => setDraft({ day, chair: chair || undefined, practitionerId: who || null })
  return (
    <>
      <header className="page-title agenda-header">
        <div>
          <h1>Agenda</h1>
          <p>
            {shown.filter((v) => v.patientId).length} rendez-vous{' '}
            {view === 'day' ? 'sur la journée' : view === 'month' ? 'sur le mois' : 'sur la semaine'} ·
            Heure de Paris ·{' '}
            <Link to={'/app/disponibilites?date=' + day} state={{ chair, doctor: who }} className="link">
              Disponibilités
            </Link>
            {' · '}
            <Link to={'/app/passages?date=' + day} state={{ doctor: who }} className="link">
              Passages
            </Link>
            {' · '}
            <Link to="/app/horaires" className="link">
              Horaires
            </Link>
            {' · '}
            <Link to="/app/taches?vue=reminders&type=visit" className="link">
              Confirmations
            </Link>
            {options.wide ? ' · Patients fictifs uniquement' : ''}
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
            onClick={() => setDraft({ kind: 'Indisponibilité', day, chair: chair || undefined })}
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
      <div
        className={'agenda panel' + (options.wide ? ' agenda-wide' : '')}
        data-mode={view}
        data-density={options.zoom}
      >
        {options.dialog}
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
                <button
                  key={mode}
                  data-exercise={mode === 'week' ? 'week' : undefined}
                  aria-pressed={view === mode}
                  onClick={() => go(day, mode)}
                >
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
          {view === 'day' && <DayGrouping team={team} change={(value) => go(day, 'day', value)} />}
          <div className="calendar-utilities">
            {options.buttons}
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
                          {portrait(v, 36)}
                          <span className="list-person">
                            <b>{title(v)}</b>
                            <small>
                              {v.kind} · {v.length} min · Fauteuil {v.chair}
                              {splitTime(v) && ' · Praticien ' + passageText(v, v.minute)}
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
                    {c.chair || c.provider !== undefined ? (
                      <div className="column-name">
                        {c.chair ? (
                          <i className="glass-icon glass-2" />
                        ) : (
                          c.provider && <Avatar size={27} name={c.label!} color={i + 1} />
                        )}
                        <span title={c.label}>{c.chair ? 'Fauteuil ' + c.chair : c.label}</span>
                        <small>{c.visits.filter((v) => v.patientId).length}</small>
                      </div>
                    ) : (
                      <button
                        aria-description={'Voir la journée du ' + formatDay(c.day)}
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
                      const closed = gaps(openings[i], m, m + 30)
                      const off =
                        closed.length === 1 && closed[0].start === m && closed[0].end === m + 30
                      // A time that is hidden by a visit should never receive keyboard focus.
                      const free = gaps(occupied[i], m, m + 30).find((p) => (p.end - p.start) * px >= 24)
                      if (!free)
                        return (
                          <div
                            key={m}
                            className={'cal-empty-slot' + (off ? ' off' : '')}
                            style={{ height: 30 * px }}
                            aria-hidden="true"
                          >
                            {!off &&
                              closed.map((segment) => (
                                <span
                                  className="cal-break"
                                  key={segment.start}
                                  style={{
                                    top: (segment.start - m) * px,
                                    height: (segment.end - segment.start) * px,
                                  }}
                                />
                              ))}
                          </div>
                        )
                      const atMinute =
                        !off && closed[0]?.start === m && closed[0].end < free.end
                          ? Math.max(free.start, closed[0].end)
                          : free.start
                      return (
                        <button
                          key={m}
                          className={
                            'cal-slot' + (off ? ' off' : '') + (target === code ? ' drag-over' : '')
                          }
                          style={{ height: 30 * px }}
                          onClick={() => open(c, atMinute)}
                          aria-label={
                            'Réserver le ' +
                            formatDay(c.day) +
                            ' à ' +
                            timeText(atMinute) +
                            (c.chair ? ' au fauteuil ' + c.chair : c.label ? ' · ' + c.label : '')
                          }
                          onDragOver={(e) => over(e, code)}
                          onDrop={(e) => {
                            if (drag) {
                              e.preventDefault()
                              open(c, atMinute, true)
                            }
                          }}
                        >
                          {!off &&
                            closed.map((segment) => (
                              <span
                                key={segment.start}
                                aria-hidden="true"
                                className="cal-break"
                                style={{
                                  top: (segment.start - m) * px,
                                  height: (segment.end - segment.start) * px,
                                }}
                              />
                            ))}
                          <Plus size={15} />
                          <span>{timeText(atMinute)}</span>
                        </button>
                      )
                    })}
                    {layout(c.visits).map(({ v, lane, size }) => {
                      const movable = ['scheduled', 'confirmed'].includes(v.status)
                      const height = v.length * px - 3
                      const split = splitTime(v)
                      const detail =
                        v.kind +
                        ' · Fauteuil ' +
                        v.chair +
                        ' · ' +
                        states[v.status] +
                        (split ? ' · Praticien ' + passageText(v, v.minute) : '')
                      const hasPicture =
                        size === 1 && view === 'day' && height >= 43 && !!patient(v) && !options.mask
                      return (
                        <button
                          key={v.id}
                          type="button"
                          className={
                            'cal-event ' +
                            options.tint(v) +
                            (v.status === 'done' ? ' finished' : '') +
                            (height < 43 ? ' short' : '') +
                            (height < 28 ? ' tiny' : '') +
                            (split ? ' split-time' : '') +
                            (hasPicture ? ' pictured' : '')
                          }
                          aria-description={detail}
                          draggable={movable}
                          onClick={() => select(v)}
                          title={title(v) + ' · ' + detail}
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
                            height: Math.max(10, height),
                            left: 'calc(' + (lane * 100) / size + '% + 3px)',
                            width: 'calc(' + 100 / size + '% - 6px)',
                          }}
                        >
                          {hasPicture && portrait(v, height >= 55 ? 34 : 29)}
                          {split && (
                            <i aria-hidden="true" className="cal-passages">
                              {v.passages?.map((p) => (
                                <i
                                  key={p.start}
                                  style={{
                                    top: (p.start / v.length) * 100 + '%',
                                    height: ((p.end - p.start) / v.length) * 100 + '%',
                                  }}
                                />
                              ))}
                            </i>
                          )}
                          <b>
                            {v.status === 'done' ? (
                              <Check size={13} />
                            ) : v.status === 'waiting' ? (
                              <Clock3 size={12} />
                            ) : v.status === 'seated' ? (
                              <UserRound size={12} />
                            ) : null}
                            {height < 43 && <time>{timeText(v.minute)}</time>}
                            {title(v)}
                          </b>
                          {height >= 43 && (
                            <span>
                              {timeText(v.minute)} · {v.kind}
                              {split && ' · Prat. ' + doctorMinutes(v) + ' min'}
                            </span>
                          )}
                          {height >= 68 && (
                            <small>
                              {view === 'day' && !team
                                ? clinic.members.find((m) => m.id === v.practitionerId)?.name ||
                                  'Sans praticien'
                                : 'F' + v.chair}{' '}
                              · {states[v.status]}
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
          title={(v) => title(v, false)}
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
