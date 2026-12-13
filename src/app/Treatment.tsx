import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  History,
  ListChecks,
  PackageCheck,
  Plus,
  Search,
  X,
} from 'lucide-react'
import { at, dateLabel, formatDay, today } from '../../shared/dates'
import { matchesPatient, patientName, reference, stages, type Patient } from '../../shared/models'
import { distributed, isPendingItem, type CareItem, type CareTask } from '../../shared/treatment'
import { Avatar, Empty, ErrorBox, Working } from '../components/Controls'
import { useAction, useResource, useWorkspace } from './context'
import { downloadReport, reportIdentity } from './Reports'
import { TaskForm } from './Tasks'
import { VisitForm } from './Visits'
import { TreatmentForm, type CareDraft } from './TreatmentForm'
import '../styles/treatment.css'

type Present = { p: Patient; items: CareItem[]; edit: (draft: CareDraft) => void }
const label = (item: CareItem) =>
  item.kind === 'delivery'
    ? 'Remise n° ' + item.first + (item.last > item.first ? ' à ' + item.last : '') + ' · ' + item.arch
    : item.kind === 'progress'
      ? item.source + ' · ' + stages[item.stage]
      : item.title
const unit = (item: CareItem) => (item.appliance === 'Aligneurs' ? 'Aligneur' : 'Étape')
const byDay = (a: CareItem, b: CareItem) => a.day.localeCompare(b.day)
function StepView({ p, items, edit }: Present) {
  const count = 14
  const [offset, setOffset] = useState<number>()
  const start = Math.min(
    offset ?? Math.floor(Math.max(0, p.step - 1) / count) * count,
    Math.max(0, Math.floor((p.total - 1) / count) * count),
  )
  const steps = Array.from({ length: Math.min(count, p.total - start) }, (_, i) => start + i + 1)
  const ratio = p.total ? p.step / p.total : 0
  const { upper, lower } = distributed(items, p)
  const aligners = p.appliance === 'Aligneurs'
  const firstFree = Array.from({ length: p.total }, (_, i) => i + 1).find(
    (n) => !upper.has(n) && !lower.has(n),
  )
  return (
    <section className="panel pad care-progress">
      <div className="care-ring">
        <svg
          viewBox="0 0 100 100"
          role="img"
          aria-label={'Avancement ' + Math.round(ratio * 100) + ' %'}
        >
          <circle cx="50" cy="50" r="44" />
          <circle cx="50" cy="50" r="44" pathLength={100} strokeDasharray={ratio * 100 + ' 100'} />
          <text x="50" y="56" textAnchor="middle">
            {Math.round(ratio * 100)} %
          </text>
        </svg>
        <div>
          <span>
            {stages[p.stage]} · {p.appliance}
          </span>
          <h2>
            {p.total
              ? (aligners ? 'Aligneur ' : 'Étape ') + p.step + ' sur ' + p.total
              : 'Parcours de soins'}
          </h2>
          <p>{p.nextCheck ? 'Contrôle prévu le ' + formatDay(p.nextCheck) : 'Aucun contrôle indiqué'}</p>
        </div>
      </div>
      {!!p.total && (
        <>
          {p.total > count && (
            <div className="care-scroll">
              <button
                className="icon-btn"
                disabled={start === 0}
                onClick={() => setOffset(start - count)}
                aria-label="Numéros précédents"
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                N° {start + 1} à {steps.at(-1)}
              </span>
              <button
                className="icon-btn"
                disabled={start + count >= p.total}
                onClick={() => setOffset(start + count)}
                aria-label="Numéros suivants"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
          <div className="care-track">
            {steps.map((n) => (
              <button
                type="button"
                disabled={!!p.archivedAt}
                key={n}
                className={n === p.step ? 'current' : n < p.step ? 'passed' : ''}
                aria-pressed={n === p.step}
                aria-label={
                  'Relever l’étape ' +
                  n +
                  (upper.has(n) ? ' · haut remis' : '') +
                  (lower.has(n) ? ' · bas remis' : '')
                }
                onClick={() => {
                  edit({ action: 'progress', initialStep: n })
                }}
              >
                {aligners && <i className={upper.has(n) ? 'available' : ''} />}
                <span>{n}</span>
                {aligners && <i className={lower.has(n) ? 'available' : ''} />}
              </button>
            ))}
          </div>
          {aligners && (
            <div className="care-legend">
              <span>
                <i /> Remis en haut · {upper.size}
              </span>
              <span>
                <i /> En bas · {lower.size}
              </span>
            </div>
          )}
          {!p.archivedAt && <p className="hint">Sélectionnez un numéro pour relever la progression.</p>}
        </>
      )}
      {!p.archivedAt && (
        <div className="button-row">
          <button className="btn sm" onClick={() => edit({ action: 'progress' })}>
            <Activity size={16} />
            Actualiser
          </button>
          {aligners && !!p.total && (
            <button
              className="btn sm light"
              onClick={() => edit({ action: 'delivery', initialStep: firstFree })}
            >
              <PackageCheck size={16} />
              Remettre un lot
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function Details({ item }: { item: CareItem }) {
  const status = item.withdrawnAt ? 'Annulé' : item.doneOn ? 'Validé le ' + formatDay(item.doneOn) : ''
  return (
    <div className="care-details">
      <b>{label(item)}</b>
      {item.kind !== 'delivery' && item.step !== null && item.total > 0 && (
        <span>
          {unit(item)} {item.step} sur {item.total}
        </span>
      )}
      {item.kind === 'delivery' && item.lot && <small>Lot {item.lot}</small>}
      {item.kind === 'milestone' && item.initialDay && item.initialDay !== item.day && (
        <small>Initialement le {formatDay(item.initialDay)}</small>
      )}
      {item.kind === 'progress' && item.nextCheck && (
        <small>Contrôle au {formatDay(item.nextCheck)}</small>
      )}
      {item.memo && <p>{item.memo}</p>}
      <small>
        {formatDay(item.day)} · {item.author ?? 'Ancien membre'}
      </small>
      {status && (
        <small className={item.withdrawnAt ? 'voided' : 'finished'}>
          {status}
          {(item.withdrawnBy || item.doneBy) && ' · ' + (item.withdrawnBy || item.doneBy)}
        </small>
      )}
    </div>
  )
}
function Events({ p, items, edit }: Present) {
  const [booking, book] = useState<CareItem>()
  const [task, follow] = useState<CareItem>()
  const [tab, choose] = useState<'upcoming' | 'history' | 'delivery'>('upcoming')
  const [limit, more] = useState(12)
  const upcoming = items.filter(isPendingItem).sort(byDay)
  const deliveries = items.filter((i) => i.kind === 'delivery')
  const history = items.filter((i) => !isPendingItem(i))
  const list = tab === 'upcoming' ? upcoming : tab === 'delivery' ? deliveries : history
  return (
    <section className="panel pad care-calendar">
      <div className="section-title">
        <h2>
          <CalendarClock size={18} />
          Calendrier de suivi
        </h2>
        {!p.archivedAt && (
          <button className="btn sm" onClick={() => edit({ action: 'milestone' })}>
            <Plus size={16} />
            Programmer
          </button>
        )}
      </div>
      <div className="tab-row">
        {(
          [
            ['upcoming', 'À venir', upcoming.length],
            ['delivery', 'Remises', deliveries.length],
            ['history', 'Historique', history.length],
          ] as const
        ).map(([k, t, n]) => (
          <button
            key={k}
            aria-pressed={tab === k}
            onClick={() => {
              choose(k)
              more(12)
            }}
          >
            {t} <span>{n}</span>
          </button>
        ))}
      </div>
      {list.slice(0, limit).map((item) => {
        const pending = isPendingItem(item)
        const delayed = pending && item.day < today()
        const Icon = item.withdrawnAt
          ? X
          : item.kind === 'delivery'
            ? PackageCheck
            : item.kind === 'milestone'
              ? CalendarCheck
              : History
        return (
          <article className={'care-row' + (delayed ? ' late' : '')} key={item.id}>
            {pending ? (
              <div className="care-date">
                <b>{formatDay(item.day, 'dd')}</b>
                <span>{formatDay(item.day, 'LLL')}</span>
              </div>
            ) : (
              <div className="care-marker">
                <Icon size={17} />
              </div>
            )}
            <div>
              {pending && (
                <span className="care-due">
                  {delayed ? 'Date passée · à revoir' : dateLabel(item.day)}
                </span>
              )}
              <Details item={item} />
              {!p.archivedAt && pending && (
                <div className="button-row">
                  <button className="btn light sm" onClick={() => edit({ action: 'complete', item })}>
                    <Check size={15} />
                    Valider
                  </button>
                  <button className="btn light sm" onClick={() => edit({ action: 'move', item })}>
                    <Clock size={15} />
                    Décaler
                  </button>
                  <button
                    className="icon-btn"
                    aria-label="Planifier un rendez-vous"
                    title="Planifier un rendez-vous"
                    onClick={() => book(item)}
                  >
                    <CalendarPlus size={17} />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label="Ajouter un rappel"
                    title="Ajouter un rappel"
                    onClick={() => follow(item)}
                  >
                    <ClipboardCheck size={17} />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label="Annuler l’étape"
                    title="Annuler l’étape"
                    onClick={() => edit({ action: 'withdraw', item })}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
              {!p.archivedAt && item.kind === 'delivery' && !item.withdrawnAt && (
                <button className="link" onClick={() => edit({ action: 'withdraw', item })}>
                  Annuler la remise
                </button>
              )}
            </div>
          </article>
        )
      })}
      {!list.length && (
        <Empty
          icon={ListChecks}
          title={
            tab === 'upcoming'
              ? 'Aucune étape programmée'
              : tab === 'delivery'
                ? 'Aucune remise'
                : 'Historique vide'
          }
        >
          {tab === 'upcoming'
            ? 'Ajoutez une étape ou programmez une série de dates de suivi.'
            : tab === 'delivery'
              ? 'Les lots remis sont consignés ici.'
              : 'Les étapes réalisées et les changements du traitement apparaîtront ici.'}
        </Empty>
      )}
      {list.length > limit && (
        <button className="link" onClick={() => more(limit + 20)}>
          Afficher la suite
        </button>
      )}
      {booking && (
        <VisitForm
          draft={{
            patientId: p.id,
            day: booking.day < today() ? today() : booking.day,
            kind: p.appliance === 'Aligneurs' ? 'Aligneurs' : 'Contrôle',
          }}
          onClose={() => book(undefined)}
        />
      )}
      {task && (
        <TaskForm
          draft={{
            patientId: p.id,
            category: 'Rappel',
            title: 'Faire le point sur le parcours',
            dueOn: task.day < today() ? today() : task.day,
          }}
          onClose={() => follow(undefined)}
        />
      )}
    </section>
  )
}

export function Treatment({ patient: p }: { patient: Patient }) {
  const { clinic, identity } = useWorkspace()
  const { data: items = [], isPending, error } = useResource<CareItem[]>('/patients/' + p.id + '/care')
  const [draft, edit] = useState<CareDraft>()
  const pdf = useAction()
  const rows = items.filter((i) => !i.withdrawnAt).sort(byDay)
  if (isPending) return <Working />
  if (error) return <ErrorBox error={error} />
  return (
    <div className="care-layout">
      <div className="stack">
        <StepView p={p} items={items} edit={edit} />
        <section className="panel pad care-summary">
          <h2>
            <ListChecks size={18} />
            Plan de traitement
          </h2>
          {p.startDate && <p>Début · {formatDay(p.startDate)}</p>}
          {p.endDate && <p>Fin prévue · {formatDay(p.endDate)}</p>}
          <p>{p.goals || 'Objectif non renseigné'}</p>
          {p.plan && <p>{p.plan}</p>}
          <button
            className="btn light sm"
            disabled={pdf.busy}
            onClick={() =>
              void pdf.run(() =>
                downloadReport(
                  {
                    title: 'Parcours de traitement',
                    subtitle: reportIdentity(p),
                    clinic,
                    author: identity.user.name,
                    blocks: [
                      {
                        heading: stages[p.stage] + ' · ' + p.appliance,
                        text:
                          [
                            p.total ? 'Étape ' + p.step + ' sur ' + p.total : '',
                            p.startDate ? 'Début le ' + formatDay(p.startDate) : '',
                            p.endDate ? 'Fin prévue le ' + formatDay(p.endDate) : '',
                            p.goals,
                            p.plan,
                          ]
                            .filter(Boolean)
                            .join('\n') || 'Aucune étape numérotée.',
                      },
                      ...(rows.length
                        ? [
                            {
                              heading: 'Chronologie',
                              columns: ['Date', 'Évènement', 'N°', 'État'],
                              widths: [1.25, 2.7, 0.9, 1.9],
                              rows: rows.map((i) => [
                                formatDay(i.day),
                                label(i),
                                i.kind === 'delivery' || i.step === null
                                  ? '–'
                                  : i.step + ' / ' + i.total,
                                i.doneOn
                                  ? 'Réalisé le ' + formatDay(i.doneOn)
                                  : i.kind === 'milestone'
                                    ? 'Prévu'
                                    : 'Enregistré',
                              ]),
                            },
                          ]
                        : []),
                    ],
                  },
                  'Parcours-' + reference(p.number),
                ),
              )
            }
          >
            <Download size={16} />
            Parcours en PDF
          </button>
          <ErrorBox error={pdf.error} />
        </section>
      </div>
      <Events p={p} items={items} edit={edit} />
      {draft && <TreatmentForm patient={p} draft={draft} onClose={() => edit(undefined)} />}
    </div>
  )
}

export function CareQueue({ items }: { items: CareTask[] }) {
  const { patients } = useWorkspace()
  const [term, search] = useState('')
  const [range, select] = useState('30')
  const [limit, more] = useState(40)
  const byId = new Map(patients.map((p) => [p.id, p]))
  const max =
    range === 'all'
      ? ''
      : at(today())
          .plus({ days: Number(range) })
          .toISODate()!
  const visible = items.filter((i) => {
    const p = byId.get(i.patientId)
    return p && (!max || i.day <= max) && matchesPatient(p, term)
  })
  return (
    <>
      <div className="list-filters">
        <label className="search-field">
          <Search size={17} />
          <input
            aria-label="Chercher un parcours"
            placeholder="Nom, dossier, téléphone…"
            type="search"
            value={term}
            onChange={(e) => {
              search(e.target.value)
              more(40)
            }}
          />
        </label>
        <select
          value={range}
          onChange={(e) => {
            select(e.target.value)
            more(40)
          }}
          aria-label="Période de suivi"
        >
          <option value="0">Jusqu’à aujourd’hui</option>
          <option value="7">D’ici 7 jours</option>
          <option value="30">D’ici 30 jours</option>
          <option value="all">Toutes les dates</option>
        </select>
      </div>
      {visible.slice(0, limit).map((item) => {
        const p = byId.get(item.patientId)!
        return (
          <Link
            key={item.id}
            className="care-queue-row"
            to={'/app/patients/' + p.id + '?onglet=parcours'}
          >
            <span className={item.day < today() ? 'late' : ''}>{dateLabel(item.day)}</span>
            <div className="person">
              <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={35} />
              <div>
                <b>{patientName(p)}</b>
                <small>
                  {reference(p.number)} · {item.appliance}
                </small>
              </div>
            </div>
            <span>
              {item.title}
              {item.step !== null ? ' · n° ' + item.step : ''}
            </span>
            <ArrowRight size={16} />
          </Link>
        )
      })}
      {!visible.length && (
        <Empty icon={CalendarCheck} title="Aucune étape sur la période">
          Les prochaines étapes programmées dans « Parcours » apparaîtront ici.
        </Empty>
      )}
      {visible.length > limit && (
        <button className="link" onClick={() => more(limit + 40)}>
          Afficher plus de dates
        </button>
      )}
    </>
  )
}
