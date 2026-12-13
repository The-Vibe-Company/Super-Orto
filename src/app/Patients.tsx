import { useVisits, useNow } from './usePlanning'
import { isSkipped, isUpcoming, timeText, recalls, type Visit } from '../../shared/planning'
import { CalendarCheck, CalendarX2, PhoneCall } from 'lucide-react'
import { CareQueue } from './Treatment'
import type { CareTask } from '../../shared/treatment'
import { useResource } from './context'
import { ErrorBox, Working } from '../components/Controls'
import { Transfer } from './Transfer'
import { ExampleButton } from './examples'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  SearchX,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react'
import {
  matchesPatient,
  patientName,
  reference,
  stages,
  stagesKeys,
  type Profile,
} from '../../shared/models'
import { age, formatDay, today, dateLabel } from '../../shared/dates'
import { Avatar, Empty } from '../components/Controls'
import { useWorkspace } from './context'

export function Stage({ stage }: { stage: Profile['stage'] }) {
  return (
    <span className={'badge stage-' + stage}>
      <i />
      {stages[stage]}
    </span>
  )
}
const pageSize = 20
export function Patients() {
  const { patients, newPatient, clinic } = useWorkspace()
  const practitioner = clinic.role !== 'assistant'
  const queue = useResource<CareTask[]>('/care', practitioner)
  const [params, setParams] = useSearchParams()
  const archived = params.get('vue') === 'archives'
  const care = practitioner && params.get('vue') === 'parcours'
  const pending = queue.data?.filter((item) => item.day <= today()).length || 0
  const [search, setSearch] = useState(''),
    [page, setPage] = useState(0),
    [filter, setFilter] = useState(''),
    [order, setOrder] = useState<'az' | 'recent'>('recent')
  const rows = patients.filter((p) => !!p.archivedAt === archived)
  const { visits, isPending: loading, error: planningError } = useVisits()
  const stamp = useNow(),
    day = stamp.toISODate()!,
    minute = stamp.hour * 60 + stamp.minute
  const next = new Map<string, Visit>(),
    currentDay = new Map<string, Visit>()
  for (const v of visits) {
    if (!v.patientId || isSkipped(v)) continue
    if (v.day === day && !currentDay.has(v.patientId)) currentDay.set(v.patientId, v)
    if (!next.has(v.patientId) && isUpcoming(v, day, minute)) next.set(v.patientId, v)
  }
  const callback = new Map(recalls(rows, visits, day, minute).map((r) => [r.patient.id, r.reason]))
  const groups = [
    {
      key: 'jour',
      title: 'Patients du jour',
      icon: CalendarCheck,
      match: (id: string) => currentDay.has(id),
    },
    {
      key: 'sans-rdv',
      title: 'Sans prochain RDV',
      icon: CalendarX2,
      match: (id: string) => !next.has(id),
    },
    { key: 'rappel', title: 'À rappeler', icon: PhoneCall, match: (id: string) => callback.has(id) },
  ]
  const group = !archived && !care ? groups.find((g) => g.key === params.get('groupe')) : undefined
  const results = rows.filter(
    (p) => (!group || group.match(p.id)) && (!filter || p.stage === filter) && matchesPatient(p, search),
  )
  if (order === 'recent' && group?.key === 'jour')
    results.sort((a, b) => currentDay.get(a.id)!.minute - currentDay.get(b.id)!.minute)
  function appointment(id: string) {
    const v = (group?.key === 'jour' ? currentDay : next).get(id)
    return (
      <div className="pt-next">
        {loading || planningError ? (
          '—'
        ) : v ? (
          <>
            <b>
              {dateLabel(v.day)} · {timeText(v.minute)}
            </b>
            <small>{v.kind}</small>
          </>
        ) : (
          <span className={callback.has(id) ? 'call' : ''}>{callback.get(id) ?? 'Aucun prévu'}</span>
        )}
      </div>
    )
  }
  if (order === 'az')
    results.sort(
      (a, b) =>
        a.lastName.localeCompare(b.lastName, 'fr') || a.firstName.localeCompare(b.firstName, 'fr'),
    )
  const last = Math.max(0, Math.ceil(results.length / pageSize) - 1)
  const current = Math.min(page, last)
  const add = (
    <button className="btn" onClick={newPatient}>
      <UserPlus size={17} />
      Nouveau patient
    </button>
  )
  const count = patients.filter((p) => !p.archivedAt).length
  function select(archives: boolean) {
    setParams(archives ? { vue: 'archives' } : {})
    setPage(0)
    setFilter('')
    setSearch('')
  }
  return (
    <>
      <div className="page-title">
        <div>
          <h1>Patients</h1>
          <p>Retrouvez les dossiers et le suivi de vos patients.</p>
        </div>
        <div className="button-row">
          {!care && (
            <Transfer
              ids={results.map((p) => p.id)}
              onSuccess={() => {
                select(false)
                setOrder('recent')
              }}
            />
          )}
          {add}
        </div>
      </div>
      <ErrorBox error={planningError} />
      <div className={'panel patient-list' + (archived ? '' : ' has-dates')}>
        <div className="tab-row">
          <button aria-pressed={!archived && !care} onClick={() => select(false)}>
            En suivi <span>{count}</span>
          </button>
          {practitioner && (
            <button aria-pressed={care} onClick={() => setParams({ vue: 'parcours' })}>
              Parcours {pending > 0 && <span>{pending}</span>}
            </button>
          )}
          <button aria-pressed={archived} onClick={() => select(true)}>
            Archivés <span>{patients.length - count}</span>
          </button>
        </div>
        {care ? (
          queue.error ? (
            <ErrorBox error={queue.error} />
          ) : queue.isPending ? (
            <Working />
          ) : (
            <CareQueue items={queue.data} />
          )
        ) : (
          <>
            {(rows.length > 0 || !!search || !!filter) && (
              <div className="list-filters">
                <label className="search-field">
                  <Search size={17} />
                  <input
                    aria-label="Rechercher dans les patients"
                    type="search"
                    placeholder="Nom, téléphone, n° de dossier…"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value)
                      setPage(0)
                    }}
                  />
                  {search && (
                    <button
                      type="button"
                      aria-label="Effacer la recherche"
                      onClick={() => setSearch('')}
                    >
                      <X size={16} />
                    </button>
                  )}
                </label>
                <select
                  aria-label="Filtrer par statut"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value)
                    setPage(0)
                  }}
                >
                  <option value="">Tous les statuts</option>
                  {stagesKeys.map((s) => (
                    <option key={s} value={s}>
                      {stages[s]}
                    </option>
                  ))}
                </select>
                <button
                  className="btn light"
                  onClick={() => {
                    setOrder(order === 'az' ? 'recent' : 'az')
                    setPage(0)
                  }}
                >
                  <ArrowUpDown size={16} />
                  {order === 'az' ? 'Nom A–Z' : group?.key === 'jour' ? 'Horaire' : 'Récents'}
                </button>
              </div>
            )}
            {!archived && rows.length > 0 && (
              <div className="patient-groups">
                {groups.map((g) => (
                  <button
                    type="button"
                    disabled={loading || !!planningError}
                    key={g.key}
                    aria-pressed={group === g}
                    onClick={() => {
                      setParams(group === g ? {} : { groupe: g.key })
                      setPage(0)
                    }}
                  >
                    <g.icon size={14} />
                    {g.title}
                    <b>{loading || planningError ? '–' : rows.filter((p) => g.match(p.id)).length}</b>
                  </button>
                ))}
                {!!group && (
                  <button type="button" className="link" onClick={() => select(false)}>
                    Tout afficher
                  </button>
                )}
              </div>
            )}
            {!results.length ? (
              rows.length ? (
                <Empty
                  icon={SearchX}
                  title="Aucun résultat"
                  action={
                    <button className="btn light" onClick={() => select(archived)}>
                      Effacer les filtres
                    </button>
                  }
                >
                  Essayez avec un autre nom ou numéro de téléphone.
                </Empty>
              ) : archived ? (
                <Empty icon={UsersRound} title="Pas de dossier archivé">
                  Les dossiers archivés restent consultables et peuvent être restaurés.
                </Empty>
              ) : (
                <Empty
                  icon={UsersRound}
                  title="Votre premier dossier"
                  action={
                    <>
                      <button className="btn light" onClick={newPatient}>
                        <UserPlus size={17} />
                        Ajouter un patient
                      </button>
                      <ExampleButton primary />
                    </>
                  }
                >
                  Un prénom et un nom suffisent pour commencer. Vous pourrez compléter la fiche au fil
                  des séances. Utilisez des patients fictifs.
                </Empty>
              )
            ) : (
              <>
                <div className="pt-row pt-head">
                  <span>Patient</span>
                  <span>Naissance</span>
                  <span>Contact</span>
                  <span>Suivi</span>
                  <span>Appareillage</span>
                  {!archived && (
                    <span className="pt-next">
                      {group?.key === 'jour' ? 'Séance du jour' : 'Prochain rendez-vous'}
                    </span>
                  )}
                </div>
                {results.slice(current * pageSize, (current + 1) * pageSize).map((p) => (
                  <Link className="pt-row" key={p.id} to={'/app/patients/' + p.id}>
                    <div className="person">
                      <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={39} />
                      <div>
                        <b>{patientName(p)}</b>
                        <small>
                          {reference(p.number)}
                          {p.isExample ? ' · Exemple' : ''}
                        </small>
                      </div>
                    </div>
                    <div className="pt-birth">
                      {p.birthDate ? formatDay(p.birthDate) : '—'}
                      <small>{age(p.birthDate)}</small>
                    </div>
                    <div className="pt-contact">
                      {p.phone || p.guardianPhone || '—'}
                      <small>{p.email || p.guardianName}</small>
                    </div>
                    <div>
                      <Stage stage={p.stage} />
                    </div>
                    <div className="pt-device">{p.appliance}</div>
                    {!archived && appointment(p.id)}
                    <ChevronRight className="pt-arrow" size={17} />
                  </Link>
                ))}
                <div className="pagination">
                  <span>
                    {results.length} dossier{results.length > 1 ? 's' : ''}
                  </span>
                  {last > 0 && (
                    <div className="button-row">
                      <button
                        className="icon-btn"
                        aria-label="Page précédente"
                        disabled={!current}
                        onClick={() => setPage(current - 1)}
                      >
                        <ChevronLeft size={17} />
                      </button>
                      {current + 1} / {last + 1}
                      <button
                        aria-label="Page suivante"
                        className="icon-btn"
                        disabled={current === last}
                        onClick={() => setPage(current + 1)}
                      >
                        <ChevronRight size={17} />
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </>
  )
}
