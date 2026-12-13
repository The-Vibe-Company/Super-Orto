import { useState } from 'react'
import { splitTime } from '../../shared/passages'
import { csvPassages, passageText } from '../lib/passageText'
import {
  CalendarDays,
  CalendarOff,
  Check,
  ChevronRight,
  Download,
  FileText,
  LockKeyhole,
  Table2,
} from 'lucide-react'
import { toast } from 'sonner'
import { at, today, formatDay, capitalize } from '../../shared/dates'
import {
  closureSchema,
  closureDays,
  conflictsFor,
  dayLoad,
  iCalendar,
  type Closure,
} from '../../shared/calendar'
import { isSkipped, timeText, timeValue, states, type Visit } from '../../shared/planning'
import { Confirm, Modal, ErrorBox } from '../components/Controls'
import { download } from '../lib/download'
import { csv } from '../lib/csv'
import { useAction, useWorkspace, useWrite } from './context'
import { downloadReport } from './Reports'
import { useVisits } from './usePlanning'
import '../styles/calendar.css'

const weekdays = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const plural = (n: number, s: string) => n + ' ' + s + (n > 1 ? 's' : '')
export function MonthCalendar({
  day,
  list,
  chair,
  open,
}: {
  day: string
  list: Visit[]
  chair: number
  open: (day: string) => void
}) {
  const {
    clinic: { settings },
  } = useWorkspace()
  const first = at(day).startOf('month')
  const firstMonday = first.startOf('week')
  const count = Math.ceil((first.weekday - 1 + first.daysInMonth!) / 7) * 7
  const current = today()
  const all = groupVisits(list, (v) => v.day)
  return (
    <>
      <div className="calendar-month">
        {weekdays.map((d) => (
          <span key={d}>{d}</span>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const date = firstMonday.plus({ days: i })
          const key = date.toISODate()!
          if (date.month !== first.month) return <div key={key} className="month-out" />
          const { appointments, capacity, blocked, used, blocks } = dayLoad(
            key,
            all.get(key) ?? [],
            settings,
            chair ? 1 : settings.chairs,
          )
          const closed = !!blocks && (!capacity || blocked >= capacity)
          const title =
            capitalize(formatDay(key, 'cccc d LLLL')) +
            ' · ' +
            appointments +
            ' rendez-vous' +
            (blocks ? ' · ' + (blocks === 1 ? '1 plage bloquée' : blocks + ' plages bloquées') : '')
          return (
            <button
              key={key}
              aria-label={title}
              aria-current={key === current ? 'date' : undefined}
              title={title}
              onClick={() => open(key)}
              className={'month-day' + (capacity ? '' : ' off') + (day === key ? ' selected' : '')}
            >
              <span>
                <b>{date.day}</b>
                {!!blocks && <LockKeyhole size={13} />}
              </span>
              {closed && !appointments ? (
                <small className="month-closed">Fermé</small>
              ) : appointments ? (
                <strong>
                  {appointments}
                  <small> RDV</small>
                </strong>
              ) : (
                <small>{capacity ? 'Libre' : ''}</small>
              )}
              <span className="month-meter" aria-hidden="true">
                {!!capacity && (
                  <>
                    <i style={{ width: (100 * used) / capacity + '%' }} />
                    <i style={{ width: (100 * blocked) / capacity + '%' }} />
                  </>
                )}
              </span>
            </button>
          )
        })}
      </div>
      <div className="cal-foot month-legend">
        <span>Rendez-vous</span>
        <span>Plages bloquées</span>Part des heures d’ouverture. Touchez un jour pour l’ouvrir.
      </div>
    </>
  )
}

type ExportProps = {
  range: Visit[]
  heading: string
  filter: string
  title: (v: Visit) => string
  onClose: () => void
}
export function CalendarExport({ range, heading, filter, title, onClose }: ExportProps) {
  const { clinic, identity } = useWorkspace()
  const { run, busy, error } = useAction()
  const [names, setNames] = useState(false)
  const [blocks, setBlocks] = useState(true)
  const list = range.filter((v) => !isSkipped(v) && (blocks || v.patientId))
  const filename = 'agenda-' + (list[0]?.day ?? today())
  const chair = (v: Visit) => 'F' + v.chair
  const provider = (v: Visit) => clinic.members.find((m) => m.id === v.practitionerId)?.name ?? '—'
  const label = (v: Visit) =>
    v.patientId ? (names ? title(v) : 'Rendez-vous') : names ? title(v) : 'Plage bloquée'
  const columns = ['Horaire', 'Fauteuil', names ? 'Nom ou libellé' : 'Créneau', 'Praticien', 'État']
  const rows = (v: Visit, withTimes: boolean) => [
    timeText(v.minute) + ' – ' + timeText(v.minute + v.length),
    chair(v),
    label(v),
    provider(v) + (withTimes && splitTime(v) ? ' · ' + passageText(v, v.minute) : ''),
    v.patientId ? states[v.status] : 'Bloqué',
  ]
  function output(format: 'ics' | 'pdf' | 'csv') {
    void run(async () => {
      if (format === 'ics')
        download(
          iCalendar(list.map((v) => ({ ...v, blocked: !v.patientId }))),
          'text/calendar;charset=utf-8',
          filename + '.ics',
        )
      if (format === 'csv') {
        const detail = list.some(splitTime)
        download(
          csv([
            ['Date', ...columns, ...(detail ? ['Passages praticien'] : [])],
            ...list.map((v) => [
              formatDay(v.day),
              ...rows(v, false),
              ...(detail ? [csvPassages(v)] : []),
            ]),
          ]),
          'text/csv;charset=utf-8',
          filename + '.csv',
        )
      }
      if (format === 'pdf')
        await downloadReport(
          {
            title: 'Agenda du cabinet',
            subtitle: heading + ' · ' + filter,
            clinic,
            author: identity.user.name,
            blocks: [...groupVisits(list, (v) => v.day)].map(([key, events]) => ({
              heading: capitalize(formatDay(key, 'cccc d LLLL')),
              columns,
              rows: events.map((v) => rows(v, true)),
              widths: [19, 11, 30, 23, 17],
            })),
            notice: 'Horaires de Paris · Document de travail réservé à l’équipe du cabinet.',
          },
          filename,
        )
      toast.success('Agenda téléchargé')
      onClose()
    })
  }
  return (
    <Modal title="Exporter l’agenda" icon={Download} onClose={onClose}>
      <div className="stack calendar-exports">
        <div className="closure-summary">
          <b>{heading}</b>
          <p>
            {filter} · {plural(list.length, 'créneau')}
          </p>
        </div>
        <label>
          <input type="checkbox" checked={blocks} onChange={(e) => setBlocks(e.target.checked)} />{' '}
          Inclure les plages bloquées
        </label>
        <label>
          <input type="checkbox" checked={names} onChange={(e) => setNames(e.target.checked)} /> Afficher
          les noms et libellés sur le PDF et le CSV
        </label>
        <p className="hint">
          Les rendez-vous annulés et les absences sont exclus. Les notes et motifs de consultation
          restent dans le cabinet.
        </p>
        <div className="export-options">
          {(
            [
              ['pdf', 'Imprimer en PDF', 'Feuille de route par jour', FileText],
              ['csv', 'Télécharger le CSV', 'Ouvrir dans un tableur', Table2],
              [
                'ics',
                'Télécharger le calendrier',
                'Fichier .ics sans nom pour votre agenda',
                CalendarDays,
              ],
            ] as const
          ).map(([format, name, info, Icon]) => (
            <button key={format} disabled={!list.length || busy} onClick={() => output(format)}>
              <Icon size={20} />
              <span>
                <b>{name}</b>
                <small>{info}</small>
              </span>
              <ChevronRight size={17} />
            </button>
          ))}
        </div>
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}

function toggle(numbers: number[], n: number) {
  return numbers.includes(n) ? numbers.filter((v) => v !== n) : [...numbers, n].sort((a, b) => a - b)
}
export function Closures({
  onClose,
  go,
  day,
  chair,
}: {
  onClose: () => void
  go: (day: string) => void
  day: string
  chair: number
}) {
  const {
    clinic: { settings },
  } = useWorkspace()
  const chairs = Array.from({ length: settings.chairs }, (_, i) => i + 1)
  const { visits } = useVisits()
  const write = useWrite()
  const base = at(day < today() ? today() : day)
  const start = base
    .plus({ days: Math.min(...settings.workdays.map((d) => (d + 7 - base.weekday) % 7)) })
    .toISODate()!
  const [form, set] = useState<Closure>({
    label: 'Congés',
    weekdays: settings.workdays,
    chairs: chair ? [chair] : chairs,
    from: start,
    until: start,
    start: settings.open * 60,
    end: settings.close * 60,
  })
  const [release, setRelease] = useState<Visit[]>()
  const { run, busy, error, setError } = useAction()
  const groups = groupVisits(
    visits.filter((v) => v.closureId && v.day >= today() && v.status === 'scheduled'),
    (v) => v.closureId!,
  )
  function update(patch: Partial<Closure>) {
    set({ ...form, ...patch })
    setError('')
  }
  const valid = closureSchema.safeParse(form).success
  const days = valid ? closureDays(form) : []
  const conflicts = valid ? conflictsFor(form, visits) : []
  function show(day: string) {
    go(day)
    onClose()
  }
  return (
    <Modal
      title="Congés et fermetures"
      icon={CalendarOff}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Fermer
          </button>
          <button
            className="btn"
            type="submit"
            form="closure-form"
            disabled={!days.length || !!conflicts.length || busy}
          >
            <Check size={16} />
            Bloquer la période
          </button>
        </>
      }
    >
      <form
        className="form-grid"
        id="closure-form"
        onSubmit={(e) => {
          e.preventDefault()
          void run(async () => {
            await write('/closures', 'POST', form)
            toast.success('Fermeture ajoutée à l’agenda')
            show(days[0])
          })
        }}
      >
        {groups.size > 0 && (
          <div className="full closure-list">
            <h3>Fermetures à venir</h3>
            {[...groups].map(([group, items]) => (
              <div key={group}>
                <button type="button" onClick={() => show(items[0].day)}>
                  <b>{items[0].remark}</b>
                  <small>
                    {formatDay(items[0].day)}
                    {items.at(-1)!.day !== items[0].day && ' – ' + formatDay(items.at(-1)!.day)} ·{' '}
                    {plural(items.length, 'plage')}
                  </small>
                </button>
                <button className="btn light sm" type="button" onClick={() => setRelease(items)}>
                  Libérer
                </button>
              </div>
            ))}
          </div>
        )}
        <label className="field full">
          Motif de la fermeture
          <input
            required
            maxLength={90}
            value={form.label}
            onChange={(e) => update({ label: e.target.value })}
          />
        </label>
        <label className="field">
          Du
          <input
            type="date"
            min={today()}
            max="2100-12-31"
            required
            value={form.from}
            onChange={(e) =>
              update({
                from: e.target.value,
                until: form.until < e.target.value ? e.target.value : form.until,
              })
            }
          />
        </label>
        <label className="field">
          Au inclus
          <input
            type="date"
            min={form.from}
            max={form.from ? (at(form.from).plus({ days: 89 }).toISODate() ?? '') : ''}
            required
            value={form.until}
            onChange={(e) => update({ until: e.target.value })}
          />
        </label>
        {(['start', 'end'] as const).map((k) => (
          <label className="field" key={k}>
            {k === 'start' ? 'Début' : 'Fin'}
            <input
              type="time"
              min="06:00"
              max="22:00"
              required
              value={Number.isFinite(form[k]) ? timeText(form[k]) : ''}
              onChange={(e) => update({ [k]: timeValue(e.target.value) })}
            />
          </label>
        ))}
        <div className="full field">
          Jours concernés
          <div className="closure-chips">
            {weekdays.map((d, i) => (
              <button
                type="button"
                key={d}
                aria-pressed={form.weekdays.includes(i + 1)}
                onClick={() => update({ weekdays: toggle(form.weekdays, i + 1) })}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
        <div className="full field">
          Fauteuils à bloquer
          <div className="closure-chips">
            {chairs.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => update({ chairs: toggle(form.chairs, n) })}
                aria-pressed={form.chairs.includes(n)}
              >
                Fauteuil {n}
              </button>
            ))}
          </div>
        </div>
        <div className="full closure-summary" aria-live="polite">
          {conflicts.length ? (
            <>
              <b>{plural(conflicts.length, 'conflit')} à résoudre</b>
              <p>
                Aucun rendez-vous ne sera déplacé. Changez la période ou consultez les créneaux occupés.
              </p>
              {conflicts.slice(0, 4).map((v) => (
                <button key={v.id} className="link" type="button" onClick={() => show(v.day)}>
                  {formatDay(v.day)} · {timeText(v.minute)} · F{v.chair} <ChevronRight size={13} />
                </button>
              ))}
            </>
          ) : days.length ? (
            <>
              <b>
                {plural(days.length, 'jour')} · {plural(form.chairs.length, 'fauteuil')}
              </b>
              <p>
                {plural(days.length * form.chairs.length, 'plage')} de {timeText(form.start)} à{' '}
                {timeText(form.end)}. Ces horaires seront aussi retirés des disponibilités en ligne.
              </p>
            </>
          ) : (
            <p>
              Choisissez un motif, un fauteuil et des jours compris dans une période de 1 à 90 jours avec
              au moins 10 minutes par plage.
            </p>
          )}
        </div>
        {error && (
          <div className="full">
            <ErrorBox error={error} />
          </div>
        )}
      </form>
      {release && (
        <Confirm
          title="Lever cette fermeture ?"
          label="Libérer les plages"
          onClose={() => setRelease(undefined)}
          onConfirm={async () => {
            await write('/closures/' + release[0].closureId, 'DELETE', {
              blocks: release.map(({ id, version }) => ({ id, version })),
            })
            toast.success('Fermeture levée')
          }}
        >
          L’agenda rouvrira les plages de « {release[0].remark} » à partir d’aujourd’hui. Les plages
          déplacées individuellement seront conservées.
        </Confirm>
      )}
    </Modal>
  )
}
function groupVisits(items: Visit[], getKey: (v: Visit) => string) {
  const groups = new Map<string, Visit[]>()
  for (const visit of items) {
    const key = getKey(visit)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(visit)
  }
  return groups
}
