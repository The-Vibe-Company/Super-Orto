import { useFinance } from './useCabinet'
import { useMemo, useState, useRef, useLayoutEffect, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Armchair,
  ArrowUpRight,
  CalendarRange,
  ChartNoAxesCombined,
  Check,
  CircleHelp,
  Download,
  FileText,
  SlidersHorizontal,
  UsersRound,
  Wallet,
} from 'lucide-react'
import { formatDay, now, today } from '../../shared/dates'
import { euros, moneyInput, net, paymentMethods, summarize } from '../../shared/finance'
import {
  activity,
  breakdown,
  groupPoints,
  hours,
  percent,
  periodLabel,
  periodSize,
  ratio,
  shiftPeriod,
  trailing,
  type Metrics,
  type Period,
} from '../../shared/insights'
import { stages } from '../../shared/models'
import { ErrorBox, Modal, Working } from '../components/Controls'
import { csv } from '../lib/csv'
import { download } from '../lib/download'
import { useWorkspace, useAction } from './context'
import { downloadReport } from './Reports'
import { useVisits } from './usePlanning'
import '../styles/insights.css'

const ranges = [
  [7, '7 jours'],
  [30, '30 jours'],
  [90, '90 jours'],
  [365, '1 an'],
] as const
const measures = ['Séances', 'Encaissements', 'Absences'] as const
type Measure = (typeof measures)[number]
function DateFilter({
  period,
  change,
  onClose,
}: {
  period: Period
  change: (p: Period) => void
  onClose: () => void
}) {
  const [from, setFrom] = useState(period.from),
    [to, setTo] = useState(period.to)
  const size = periodSize({ from, to })
  function submit(e: FormEvent) {
    e.preventDefault()
    if (size >= 1 && size <= 366) change({ from, to })
  }
  return (
    <Modal title="Période d’analyse" icon={CalendarRange} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="form-grid">
          <label className="field">
            Du
            <input
              name="from"
              required
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="field">
            Au
            <input
              name="to"
              required
              type="date"
              min={from || '1900-01-01'}
              max="2100-12-31"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        <div className="button-row">
          {(
            [
              ['month', 'Mois'],
              ['quarter', 'Trimestre'],
              ['year', 'Année'],
            ] as const
          ).map(([unit, label]) => (
            <button
              type="button"
              className="btn light sm"
              key={unit}
              onClick={() => {
                setFrom(now().startOf(unit).toISODate()!)
                setTo(now().endOf(unit).toISODate()!)
              }}
            >
              {label} en cours
            </button>
          ))}
        </div>
        <p className="hint">
          Jusqu’à 366 jours. La comparaison porte sur les {size > 0 && size <= 366 ? size : ''} jours
          précédant la date de début.
        </p>
        {size > 366 && <ErrorBox error="Choisissez une période plus courte." />}
        <button className="btn" disabled={!(size > 0 && size <= 366)}>
          Appliquer la période
        </button>
      </form>
    </Modal>
  )
}
function Evolution({
  current: n,
  previous: p,
  unit = '',
}: {
  current: number | null
  previous: number | null
  unit?: string
}) {
  if (n === null || p === null) return <small>Comparaison indisponible</small>
  const d = n - p
  return (
    <small>
      {!d ? (
        'Stable'
      ) : (
        <>
          <strong>
            {d > 0 ? '+' : ''}
            {unit === '€' ? euros(d) : d + unit}
          </strong>{' '}
          sur la période
        </>
      )}
    </small>
  )
}
function Timeline({ stats, byMember }: { stats: Metrics; byMember: boolean }) {
  const [measure, pick] = useState<Measure>('Séances')
  const [selected, select] = useState(-1)
  const money = measure === 'Encaissements',
    absent = measure === 'Absences'
  const step = stats.days.length > 196 ? 14 : stats.days.length > 35 ? 7 : 1
  const points = groupPoints(stats.days, step)
  const series = points.map((d) => (money ? d.amount : absent ? d.missed : d.done))
  const scale = money ? 100 : 1
  const top = Math.ceil(Math.max(1, ...series) / (2 * scale)) * 2 * scale,
    min = Math.min(0, ...series),
    range = top - min
  const best = series.reduce((a, v, i) => (Math.abs(v) >= Math.abs(series[a]) ? i : a), 0)
  const index = selected >= 0 && selected < points.length ? selected : best
  const strip = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = strip.current
    if (!node) return
    const activeButton = node.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (activeButton)
      node.scrollLeft = activeButton.offsetLeft - node.clientWidth / 2 + activeButton.offsetWidth / 2
  }, [measure, stats.period.from, stats.period.to, best])
  const active = points[index]
  const show = (v: number) => (money ? euros(v) : String(v))
  const tick = (v: number) =>
    money
      ? new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2, notation: 'compact' }).format(
          v / 100,
        ) + ' €'
      : String(v)
  const total = series.reduce((a, b) => a + b, 0)
  return (
    <section className="panel pad insight-timeline">
      <div className="insight-caption">
        <div>
          <h2>{money ? 'Encaissements nets' : absent ? 'Patients absents' : 'Séances réalisées'}</h2>
          <p>
            {step === 1 ? 'Jour par jour' : 'Par tranches de ' + step + ' jours'} · Total de la période{' '}
            <b>{show(total)}</b>
          </p>
        </div>
        <div className="segment">
          {measures
            .filter((m) => !byMember || m !== 'Encaissements')
            .map((m) => (
              <button
                key={m}
                aria-pressed={measure === m}
                onClick={() => {
                  pick(m)
                  select(-1)
                }}
              >
                {m}
              </button>
            ))}
        </div>
      </div>
      <div className="series" data-kind={money ? 'cash' : absent ? 'missed' : 'done'}>
        <div className="series-scale">
          <span>{tick(top)}</span>
          {!min && top > 2 && <span>{tick(Math.round(top / 2))}</span>}
          <span>{tick(min)}</span>
        </div>
        <div className="series-window" ref={strip}>
          <div className="series-plot" style={{ minWidth: points.length * 28 }}>
            <div className="series-axis" style={{ bottom: (-min * 100) / range + '%' }} />
            {points.map((d, i) => {
              const v = series[i],
                highlight = i === index
              return (
                <button
                  aria-pressed={highlight}
                  key={d.from}
                  aria-label={periodLabel(d) + ' · ' + show(v)}
                  onClick={() => select(i)}
                  onFocus={() => select(i)}
                  onMouseEnter={() => select(i)}
                  onKeyDown={(e) => {
                    const pos =
                      e.key === 'Home'
                        ? 0
                        : e.key === 'End'
                          ? points.length - 1
                          : e.key === 'ArrowRight'
                            ? i + 1
                            : e.key === 'ArrowLeft'
                              ? i - 1
                              : undefined
                    if (pos === undefined) return
                    e.preventDefault()
                    strip.current
                      ?.querySelectorAll('button')
                      [Math.min(points.length - 1, Math.max(0, pos))]?.focus()
                  }}
                >
                  <span
                    style={{
                      bottom: ((Math.min(v, 0) - min) * 100) / range + '%',
                      height: (Math.abs(v) * 100) / range + '%',
                    }}
                    data-negative={v < 0}
                  />
                  {i % Math.max(1, Math.ceil(points.length / 5)) === 0 && (
                    <small>{formatDay(d.from, 'dd/LL')}</small>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <div className="series-reading">
        <span>{periodLabel(active)}</span>
        <b>
          {show(series[index])}
          {money
            ? ''
            : absent
              ? ' absence' + (series[index] === 1 ? '' : 's')
              : ' séance' + (series[index] === 1 ? '' : 's')}
        </b>
        {step === 1 && (
          <Link className="inline-icon" to={'/app/agenda?vue=jour&date=' + active.from}>
            Agenda <ArrowUpRight size={14} />
          </Link>
        )}
      </div>
      <details className="series-details">
        <summary>Consulter les chiffres</summary>
        <div>
          <table>
            <thead>
              <tr>
                <th>Période</th>
                <th>Terminés</th>
                <th>En cours ou prévus</th>
                <th>Absences</th>
                <th>Annulés</th>
                {!byMember && <th>Encaissements</th>}
              </tr>
            </thead>
            <tbody>
              {points.map((d) => (
                <tr key={d.from}>
                  <td>{periodLabel(d)}</td>
                  <td>{d.done}</td>
                  <td>{d.planned}</td>
                  <td>{d.missed}</td>
                  <td>{d.cancelled}</td>
                  {!byMember && <td>{euros(d.amount)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}
function Distribution({ stats: s }: { stats: Metrics }) {
  const split = [
    { label: 'Terminés', count: s.done, color: '#2068f2' },
    { label: 'En cours ou prévus', count: s.kept - s.done, color: '#8caeff' },
    { label: 'Absences', count: s.missed, color: '#ef995f' },
    { label: 'Annulés', count: s.cancelled, color: '#a0afc4' },
  ]
  let angle = 0
  const gradient = split.map(({ color, count }) => {
    const start = angle
    angle += (count * 360) / Math.max(1, s.appointments)
    return color + ' ' + start + 'deg ' + angle + 'deg'
  })
  return (
    <section className="panel pad distribution">
      <h2>Rendez-vous</h2>
      <div
        className="split-circle"
        style={{ background: s.appointments ? 'conic-gradient(' + gradient.join(',') + ')' : '#e7edf5' }}
      >
        <div>
          <strong>{s.appointments}</strong>
          <span>au total</span>
        </div>
      </div>
      <div className="split-legend">
        {split.map(({ color, count, label }) => (
          <div key={label}>
            <i style={{ background: color }} />
            {label}
            <b>{count}</b>
          </div>
        ))}
      </div>
    </section>
  )
}
function Ranks({
  heading,
  items,
  text,
}: {
  heading: string
  items: { label: string; count: number }[]
  text: string
}) {
  const max = Math.max(1, ...items.map((i) => i.count))
  return (
    <section className="panel pad insight-ranks">
      <h2>{heading}</h2>
      <p>{text}</p>
      {!items.length && <p className="hint">Aucune donnée sur la période.</p>}
      {items.map((i) => (
        <div className="insight-rank" key={i.label}>
          <span>{i.label}</span>
          <b>{i.count}</b>
          <i>
            <em style={{ width: (100 * i.count) / max + '%' }} />
          </i>
        </div>
      ))}
    </section>
  )
}
function Figures({ children }: { children: ReactNode }) {
  return <div className="insight-figures">{children}</div>
}
function Capacity({ stats: s }: { stats: Metrics }) {
  const booked = percent(s.occupancy)
  return (
    <section className="panel pad capacity">
      <div className="insight-caption">
        <div>
          <h2>
            <Armchair size={18} />
            Réservation des fauteuils
          </h2>
          <p>
            {s.openDays} jours d’ouverture · {hours(s.booked)} réservées sur {hours(s.available)}
          </p>
        </div>
        <strong>{booked}</strong>
      </div>
      <div className="capacity-rows">
        {s.chairs.map((c) => (
          <div key={c.chair}>
            <div>
              Fauteuil {c.chair}
              <b>{percent(ratio(c.booked, c.available))}</b>
            </div>
            <i>
              <em style={{ width: (ratio(c.booked, c.available) || 0) + '%' }} />
            </i>
            <p>
              {hours(c.booked)} / {hours(c.available)}
              {c.blocked ? ' · ' + hours(c.blocked) + ' bloquées' : ''}
            </p>
          </div>
        ))}
      </div>
      <p className="hint">
        Estimation selon les horaires actuels, hors pauses et plages bloquées.{' '}
        {s.outside
          ? hours(s.outside) + ' de rendez-vous hors de ces horaires ne sont pas incluses.'
          : ''}{' '}
        <Link className="link inline-icon" to="/app/disponibilites">
          Trouver un créneau <ArrowUpRight size={14} />
        </Link>
      </p>
    </section>
  )
}
function ActivityExport({ stats: s }: { stats: Metrics }) {
  const {
    clinic,
    identity: { user },
  } = useWorkspace()
  const { run, busy, error } = useAction()
  const base = 'super-orto-activite-' + s.period.from + '-' + s.period.to
  function exportCsv() {
    download(
      csv([
        [
          'Jour',
          'Séances terminées',
          'En cours ou prévues',
          'Absences',
          'Annulations',
          'Encaissements nets en euros',
        ],
        ...s.days.map((d) => [d.from, d.done, d.planned, d.missed, d.cancelled, moneyInput(d.amount)]),
      ]),
      'text/csv;charset=utf-8',
      base + '.csv',
    )
  }
  function exportPDF() {
    return run(() =>
      downloadReport(
        {
          title: 'Activité du cabinet',
          subtitle: periodLabel(s.period),
          clinic,
          author: user.name,
          blocks: [
            {
              heading: 'Synthèse',
              text:
                s.done +
                ' séances terminées · ' +
                s.unique +
                ' patients reçus · ' +
                euros(s.amount) +
                ' encaissés',
              highlight: true,
            },
            {
              columns: ['Indicateur', 'Résultat'],
              widths: [0.62, 0.38],
              rows: [
                ['Rendez-vous enregistrés', String(s.appointments)],
                ['Absences / annulations', s.missed + ' / ' + s.cancelled],
                [
                  'Temps d’attente moyen',
                  s.wait === null ? 'Aucune mesure' : s.wait + ' min (' + s.waitSamples + ' mesures)',
                ],
                ['Nouveaux dossiers', String(s.created)],
                ['Devis acceptés parmi les réponses', s.accepted + ' sur ' + s.decisions],
                ['Taux de réservation', percent(s.occupancy)],
              ],
            },
            {
              heading: 'Fauteuils',
              columns: ['Fauteuil', 'Disponible', 'Réservé', 'Bloqué'],
              rows: s.chairs.map((c) => [
                String(c.chair),
                hours(c.available),
                hours(c.booked),
                hours(c.blocked),
              ]),
            },
            ...(s.types.length
              ? [
                  {
                    heading: 'Séances réalisées',
                    columns: ['Motif', 'Nombre'],
                    rows: s.types.map((t) => [t.label, String(t.count)]),
                  },
                ]
              : []),
            {
              text: 'Réservations estimées sur les horaires actuels. Montants nets des corrections à leur date de saisie comptable. Le nombre de nouveaux dossiers inclut les imports.',
            },
          ],
          notice: 'Activité fictive · Document de travail interne',
        },
        base,
      ),
    )
  }
  return (
    <div>
      <div className="button-row">
        <button className="btn light sm" onClick={exportCsv}>
          <Download size={15} />
          Export CSV
        </button>
        <button className="btn sm" onClick={exportPDF} disabled={busy}>
          <FileText size={16} />
          Bilan PDF
        </button>
      </div>
      <ErrorBox error={error} />
    </div>
  )
}

export function Insights() {
  const { clinic, patients } = useWorkspace()
  const { visits, isPending, error } = useVisits()
  const finance = useFinance()
  const [period, choose] = useState(() => trailing(30)),
    [edit, setEdit] = useState(false),
    [member, setMember] = useState('')
  const isTeam = !member
  const previous = useMemo(() => shiftPeriod(period, -periodSize(period)), [period])
  const { ledger } = finance
  const [s, p] = useMemo(() => {
    const input = { settings: clinic.settings, visits, patients, ledger, practitioner: member }
    return [activity(input, period), activity(input, previous)]
  }, [visits, clinic.settings, patients, ledger, member, period, previous])
  if (isPending || finance.isPending) return <Working />
  if (error || finance.error) return <ErrorBox error={error || finance.error} />
  const { lines, late } = summarize(ledger)
  const month = now().plus({ days: 30 }).toISODate()!,
    day = today()
  const next = lines
    .filter((l) => l.balance > 0)
    .flatMap((l) => l.schedule)
    .reduce((n, d) => (d.date > day && d.date <= month ? n + d.left : n), 0)
  const body = [
    {
      icon: Check,
      label: 'Séances réalisées',
      value: String(s.done),
      tone: 'blue',
      current: s.done,
      previous: p.done,
    },
    {
      icon: UsersRound,
      label: 'Patients reçus',
      value: String(s.unique),
      tone: 'mint',
      current: s.unique,
      previous: p.unique,
    },
    {
      icon: Armchair,
      label: 'Absences',
      value: percent(s.absence),
      tone: 'lilac',
      current: s.absence,
      previous: p.absence,
      unit: ' pts',
    },
    isTeam
      ? {
          icon: Wallet,
          label: 'Encaissements nets',
          value: euros(s.amount),
          tone: 'apricot',
          current: s.amount,
          previous: p.amount,
          unit: '€',
        }
      : {
          icon: ChartNoAxesCombined,
          label: 'Premiers bilans',
          value: String(s.newAssessments),
          tone: 'apricot',
          current: s.newAssessments,
          previous: p.newAssessments,
        },
  ]
  const members = clinic.members.filter(
    (m) => m.role !== 'assistant' || visits.some((v) => v.practitionerId === m.id),
  )
  const wait = s.wait === null ? '—' : s.wait + ' min'
  return (
    <>
      <header className="page-title">
        <div>
          <h1>Activité</h1>
          <p>
            {periodLabel(period)} · Comparaison avec le {periodLabel(previous)}
          </p>
        </div>
        {clinic.role === 'owner' && isTeam && <ActivityExport stats={s} />}
      </header>
      <div className="insight-control">
        <div className="segment">
          {ranges.map(([size, label]) => (
            <button
              key={size}
              data-exercise={size === 90 ? 'quarter' : undefined}
              aria-pressed={periodSize(period) === size && period.to === day}
              onClick={() => choose(trailing(size))}
            >
              {label}
            </button>
          ))}
          <button
            aria-pressed={!ranges.some(([n]) => n === periodSize(period) && period.to === day)}
            onClick={() => setEdit(true)}
            aria-label="Dates · Période personnalisée"
          >
            <CalendarRange size={16} /> <span>Dates</span>
          </button>
        </div>
        <label className="insight-team">
          <SlidersHorizontal size={15} />
          <select
            aria-label="Filtrer par praticien"
            value={member}
            onChange={(e) => setMember(e.target.value)}
          >
            <option value="">Tout le cabinet</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
            <option value="none">Sans praticien attribué</option>
          </select>
        </label>
      </div>
      <div className="insight-numbers">
        {body.map(({ icon: Icon, label, tone, value, current, previous, unit }) => (
          <section className="panel" key={label}>
            <div>
              <i className={tone}>
                <Icon size={16} />
              </i>
              {label}
            </div>
            <b>{value}</b>
            <Evolution current={current} previous={previous} unit={unit} />
          </section>
        ))}
      </div>
      <div className="insight-grid">
        <Timeline key={[period.from, period.to, member].join('/')} stats={s} byMember={!isTeam} />
        <Distribution stats={s} />
      </div>
      <div className="insight-grid rows">
        <section className="panel pad">
          <h2>Accueil et suivi</h2>
          <Figures>
            <div>
              <span>Attente moyenne</span>
              <b>{wait}</b>
              <small>{s.waitSamples} passages chronométrés</small>
            </div>
            <div>
              <span>Premiers bilans</span>
              <b>{s.newAssessments}</b>
              <small>séances terminées</small>
            </div>
            {isTeam && (
              <div>
                <span>Dossiers créés</span>
                <b>{s.created}</b>
                <small>imports compris</small>
              </div>
            )}
          </Figures>
          <p className="hint">
            L’attente va de l’arrivée signalée à l’installation au fauteuil. Le taux d’absence ne porte
            que sur les rendez-vous terminés ou marqués absents.
          </p>
        </section>
        {isTeam ? (
          <Capacity stats={s} />
        ) : (
          <Ranks
            heading="Créneaux les plus fréquents"
            text="Heure de début des rendez-vous maintenus."
            items={s.startingHours.slice(0, 4)}
          />
        )}
        <Ranks
          heading="Motifs de consultation"
          text="Séances terminées pendant la période."
          items={s.types}
        />
        {isTeam && (
          <section className="panel pad insight-money">
            <div className="insight-caption">
              <h2>Devis et règlements</h2>
              <Link to="/app/finances" className="link inline-icon">
                Finances <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="acceptance">
              <b>{percent(s.acceptance)}</b>
              <p>
                {s.accepted} devis acceptés sur {s.decisions} réponses
                <br />
                {s.quotes} devis datés de la période
              </p>
            </div>
            {paymentMethods.map((method) => {
              const payments = s.payments.filter((m) => m.method === method)
              return payments.length ? (
                <div key={method} className="money-row">
                  {method}
                  <b>{euros(net(payments))}</b>
                </div>
              ) : null
            })}
            {!s.payments.length && <p className="hint">Aucun règlement sur cette période.</p>}
            <div className="due-today">
              <span>À ce jour · devis acceptés</span>
              <Link to="/app/finances?vue=late">
                En retard <b>{euros(late)}</b>
                <ArrowUpRight size={15} />
              </Link>
              <Link to="/app/finances?vue=dues">
                Prévus sur les 30 prochains jours <b>{euros(next)}</b>
                <ArrowUpRight size={15} />
              </Link>
            </div>
          </section>
        )}
        {isTeam && (
          <Ranks
            heading="Suivi de la patientèle"
            text="Situation actuelle des dossiers non archivés, toutes dates confondues."
            items={breakdown(patients.filter((p) => !p.archivedAt).map((p) => stages[p.stage]))}
          />
        )}
        {isTeam && (
          <Ranks
            heading="Heures de début"
            text="Créneaux les plus fréquents sur la période, hors annulations et absences."
            items={s.startingHours.slice(0, 6)}
          />
        )}
      </div>
      <p className="hint inline-icon insight-note">
        <CircleHelp size={15} />
        Ces indicateurs utilisent les informations enregistrées, y compris les exemples. Les échéances
        futures restent prévisionnelles.
      </p>
      {edit && (
        <DateFilter
          period={period}
          onClose={() => setEdit(false)}
          change={(p) => {
            choose(p)
            setEdit(false)
          }}
        />
      )}
    </>
  )
}
