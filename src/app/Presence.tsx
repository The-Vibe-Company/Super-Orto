import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlarmClock,
  ArrowRight,
  CalendarCheck,
  CalendarOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Pencil,
  Plus,
  Trash2,
  UsersRound,
} from 'lucide-react'
import { at, today, formatDay, capitalize } from '../../shared/dates'
import {
  absenceSchema,
  absencesOn,
  findSchedule,
  intersectAbsences,
  openMinutes,
  periodsOn,
  type Absence,
} from '../../shared/hours'
import { hours, periodLabel } from '../../shared/insights'
import { roles, type Member } from '../../shared/models'
import { timeText, timeValue } from '../../shared/planning'
import { csv } from '../../shared/tabular'
import { download } from '../lib/download'
import { Avatar, ErrorBox, Modal } from '../components/Controls'
import { useWorkspace, useAction } from './context'
import { downloadReport } from './Reports'
import { formatRanges } from './Workweek'

export const teamUrl = '/app/horaires?vue=equipe'
export const memberHours = (m: Member) => teamUrl + '&membre=' + encodeURIComponent(m.id)
const dayLabel = (day: string) => capitalize(formatDay(day, 'cccc d LLLL'))
const durationLabel = (a: Absence) =>
  a.start === 360 && a.end === 1320 ? 'Journée entière' : timeText(a.start) + ' – ' + timeText(a.end)
const spanLabel = (a: Absence) =>
  a.from === a.until
    ? capitalize(formatDay(a.from, 'cccc d LLLL yyyy'))
    : periodLabel({ from: a.from, to: a.until })
const byDate = (a: Absence, b: Absence) => a.from.localeCompare(b.from) || a.start - b.start
export function Roster() {
  const { clinic, identity } = useWorkspace()
  const { settings, members } = clinic
  const { busy, run, error } = useAction()
  const [offset, setOffset] = useState(0)
  const monday = at(today()).startOf('week').plus({ weeks: offset })
  const week = Array.from({ length: 7 }, (_, i) => monday.plus({ days: i }).toISODate()!)
  const summary = periodLabel({ from: week[0], to: week[6] })
  const people = members.map((m) => {
    const personal = findSchedule(settings, m.id)
    const days = week.map((day) => {
      const ranges = periodsOn(settings, day, m.id)
      const off = absencesOn(personal, day)
      const length = openMinutes(ranges)
      return {
        day,
        ranges,
        off,
        length,
        label: length ? formatRanges(ranges) : off.length ? 'Absence' : 'Repos',
      }
    })
    return { m, personal, days, total: days.reduce((sum, d) => sum + d.length, 0) }
  })
  const absences = people
    .flatMap(({ m, personal }) =>
      (personal?.absences || [])
        .filter((a) => a.until >= week[0] && a.from <= week[6])
        .map((a) => ({ m, a })),
    )
    .sort((a, b) => byDate(a.a, b.a))
  const filename = 'presences-' + week[0]
  const head = ['Jour', 'Horaires au cabinet', 'Durée', 'Absence']
  function table(p: (typeof people)[number]) {
    return p.days.map((d) => [
      dayLabel(d.day),
      d.label,
      hours(d.length),
      d.off.map(durationLabel).join(' · ') || '—',
    ])
  }
  function report() {
    void run(() =>
      downloadReport(
        {
          title: 'Présences de l’équipe',
          subtitle: summary + ' · Heure de Paris',
          clinic,
          author: identity.user.name,
          blocks: people.map((p) => ({
            heading: p.m.name + ' · ' + roles[p.m.role] + ' · ' + hours(p.total),
            columns: head,
            widths: [1.2, 2.4, 0.65, 1.3],
            rows: table(p),
          })),
          notice:
            'Présences prévues pendant les heures d’ouverture. Les rendez-vous et les fermetures de fauteuil figurent dans l’agenda.',
        },
        filename,
      ),
    )
  }
  function exportRows() {
    download(
      csv([
        ['Membre', 'Rôle', 'Date', ...head],
        ...people.flatMap((p) =>
          table(p).map((cells, i) => [p.m.name, roles[p.m.role], week[i], ...cells]),
        ),
      ]),
      'text/csv;charset=utf-8',
      filename + '.csv',
    )
  }
  return (
    <div className="hours-page">
      <section className="panel roster">
        <div className="roster-head">
          <div>
            <span>
              <CalendarCheck size={17} />
              {offset === 0 ? 'Cette semaine' : 'Semaine ' + monday.weekNumber}
            </span>
            <h2>{summary}</h2>
          </div>
          <div className="button-row">
            {offset !== 0 && (
              <button className="btn light sm" onClick={() => setOffset(0)}>
                Aujourd’hui
              </button>
            )}
            <button
              className="icon-btn"
              aria-label="Semaine précédente"
              disabled={offset <= -520}
              onClick={() => setOffset(offset - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              className="icon-btn"
              aria-label="Semaine suivante"
              disabled={offset >= 520}
              onClick={() => setOffset(offset + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
        <div className="roster-people">
          {people.map(({ m, days, personal, total }, i) => (
            <article className="roster-person" key={m.id}>
              <header>
                <div className="person">
                  <Avatar size={44} name={m.name} color={i} />
                  <div>
                    <b>{m.name}</b>
                    <small>
                      {roles[m.role]} ·{' '}
                      {personal?.week ? 'Semaine personnalisée' : 'Horaires du cabinet'}
                    </small>
                  </div>
                </div>
                <div className="button-row">
                  <strong>{hours(total)}</strong>
                  <Link
                    className="btn light sm"
                    to={memberHours(m)}
                    aria-label={'Voir les horaires de ' + m.name}
                  >
                    Voir les horaires
                    <ArrowRight size={15} />
                  </Link>
                </div>
              </header>
              <div className="roster-week">
                {days.map(({ day, length, ranges, off, label }) => (
                  <div
                    key={day}
                    className={'roster-day' + (length ? '' : ' rest') + (off.length ? ' away' : '')}
                    aria-current={day === today() ? 'date' : undefined}
                  >
                    <span>
                      {capitalize(formatDay(day, 'ccc d'))}
                      {!!off.length && <CalendarOff size={13} />}
                    </span>
                    <b>{length ? hours(length) : label}</b>
                    <div>
                      {ranges.map((p, j) => (
                        <small key={j}>{formatRanges([p])}</small>
                      ))}
                    </div>
                    {!!off.length && !!length && <em>Absence partielle</em>}
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
        <div className="roster-export">
          <p>
            Les présences indiquent les heures de travail prévues pendant l’ouverture du cabinet.
            Consultez l’agenda pour les réservations et fermetures de fauteuil.
          </p>
          <div className="button-row">
            <button className="btn light sm" onClick={exportRows}>
              <Download size={15} />
              Export CSV
            </button>
            <button className="btn light sm" onClick={report} disabled={busy}>
              <FileText size={15} />
              Planning PDF
            </button>
          </div>
        </div>
        <ErrorBox error={error} />
      </section>
      <section className="panel away-panel">
        <header>
          <h2>
            <CalendarOff size={18} /> Absences de la semaine
          </h2>
          <Link to="/app/parametres?onglet=equipe" className="link inline-icon">
            <UsersRound size={16} /> Gérer l’équipe
          </Link>
        </header>
        {absences.length ? (
          absences.map(({ m, a }) => (
            <Link className="away-row" to={memberHours(m)} key={m.id + a.id}>
              <Avatar size={32} name={m.name} />
              <div>
                <b>
                  {m.name} · {spanLabel(a)}
                </b>
                <small>{durationLabel(a)}</small>
              </div>
              <ChevronRight size={16} />
            </Link>
          ))
        ) : (
          <p>
            Aucune absence sur cette période.
            {clinic.role === 'owner' ? ' Ouvrez les horaires d’un membre pour en ajouter une.' : ''}
          </p>
        )}
      </section>
    </div>
  )
}

function EditAbsence({
  value,
  others,
  submit,
  close,
}: {
  value?: Absence
  others: Absence[]
  submit: (v: Absence) => void
  close: () => void
}) {
  const [id] = useState(() => value?.id ?? crypto.randomUUID())
  const [from, startDay] = useState(value?.from ?? today())
  const [until, lastDay] = useState(value?.until ?? today())
  const [full, allDay] = useState(!value || (value.start === 360 && value.end === 1320))
  const [start, setStart] = useState(value && !full ? timeText(value.start) : '09:00')
  const [end, setEnd] = useState(value && !full ? timeText(value.end) : '12:00')
  const parsed = absenceSchema.safeParse({
    id,
    from,
    until,
    start: full ? 360 : timeValue(start),
    end: full ? 1320 : timeValue(end),
  })
  const warning = !parsed.success
    ? parsed.error.issues[0]?.code === 'custom'
      ? parsed.error.issues[0].message
      : 'Vérifiez les dates et les heures, par pas de cinq minutes.'
    : others.some((a) => a.id !== id && intersectAbsences(a, parsed.data))
      ? 'Une autre absence couvre déjà tout ou partie de cette période.'
      : ''
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (parsed.success && !warning) submit(parsed.data)
  }
  return (
    <Modal
      title={value ? 'Modifier l’absence' : 'Nouvelle absence'}
      icon={CalendarOff}
      onClose={close}
      footer={
        <>
          <button className="btn light" type="button" onClick={close}>
            Annuler
          </button>
          <button className="btn" type="submit" form="away-form" disabled={!!warning}>
            <Check size={16} />
            {value ? 'Modifier la période' : 'Ajouter au planning'}
          </button>
        </>
      }
    >
      <form className="stack" id="away-form" onSubmit={apply}>
        <div className="away-dates">
          <label className="field">
            Du
            <input
              type="date"
              data-focus
              required
              min="1900-01-01"
              max="2100-12-31"
              value={from}
              onChange={(e) => {
                const date = e.target.value
                if (from === until || !until || date > until) lastDay(date)
                startDay(date)
              }}
            />
          </label>
          <label className="field">
            Au inclus
            <input
              type="date"
              required
              min={from}
              max="2100-12-31"
              value={until}
              onChange={(e) => lastDay(e.target.value)}
            />
          </label>
        </div>
        <label className="hours-check">
          <input type="checkbox" checked={full} onChange={(e) => allDay(e.target.checked)} />
          Journée entière
        </label>
        {!full && (
          <div className="away-dates">
            <label className="field">
              De
              <input
                type="time"
                required
                min="06:00"
                max="21:50"
                step="300"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label className="field">
              À
              <input
                type="time"
                required
                min="06:10"
                max="22:00"
                step="300"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
          </div>
        )}
        <p className="hint">
          {!full && from !== until ? 'La même plage sera bloquée chaque jour. ' : ''}Vous pourrez
          vérifier les rendez-vous concernés avant d’enregistrer les présences.
        </p>
        <ErrorBox error={warning} />
      </form>
    </Modal>
  )
}

export function AbsenceList({
  absences,
  change,
  owner,
}: {
  absences: Absence[]
  change: (v: Absence[]) => void
  owner: boolean
}) {
  const [show, open] = useState<Absence | 'new' | null>(null)
  const [history, showHistory] = useState(false)
  const past = absences.filter((a) => a.until < today()).length
  const visible = absences.filter((a) => history || a.until >= today()).sort(byDate)
  return (
    <section className="panel away-panel">
      <header>
        <h2>
          <CalendarOff size={18} /> Absences
        </h2>
        {owner && (
          <button className="btn light sm" onClick={() => open('new')}>
            <Plus size={16} /> Ajouter une absence
          </button>
        )}
      </header>
      <p>
        {!visible.length ? 'Aucune absence prévue. ' : ''}Les absences bloquent la création de
        rendez-vous pour ce membre. Les fauteuils restent disponibles pour les autres praticiens.
      </p>
      {visible.map((a) => (
        <div className="away-row" key={a.id}>
          <AlarmClock size={17} />
          <div>
            <b>{spanLabel(a)}</b>
            <small>
              {durationLabel(a)}
              {a.until < today() ? ' · Passée' : ''}
            </small>
          </div>
          {owner && (
            <>
              <button
                className="icon-btn"
                aria-label={'Modifier l’absence du ' + formatDay(a.from)}
                onClick={() => open(a)}
              >
                <Pencil size={16} />
              </button>
              <button
                className="icon-btn"
                aria-label={'Retirer l’absence du ' + formatDay(a.from)}
                onClick={() => change(absences.filter((item) => item.id !== a.id))}
              >
                <Trash2 size={16} />
              </button>
            </>
          )}
        </div>
      ))}
      {!!past && (
        <button className="link" onClick={() => showHistory(!history)}>
          {history ? 'Masquer les absences passées' : 'Afficher les absences passées (' + past + ')'}
        </button>
      )}
      {show !== null && (
        <EditAbsence
          value={show === 'new' ? undefined : show}
          others={absences}
          submit={(v) => {
            change([...absences.filter((item) => item.id !== v.id), v].sort(byDate))
            open(null)
          }}
          close={() => open(null)}
        />
      )}
    </section>
  )
}
