import { Treasury } from './Treasury'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowUpRight,
  Banknote,
  ChevronRight,
  FilePlus2,
  Files,
  HandCoins,
  Hourglass,
  PhoneCall,
  Search,
  Wallet,
} from 'lucide-react'
import {
  euros,
  quoteNumber,
  quoteStates,
  summarize,
  type AccountLine,
  type Ledger,
  type QuoteState,
} from '../../shared/finance'
import { formatDay, today } from '../../shared/dates'
import { matchesPatient, patientName, plain, type PatientSummary } from '../../shared/models'
import { Avatar, Empty, ErrorBox, Working } from '../components/Controls'
import { useLiveResource, useWorkspace } from './context'
import { QuoteBadge, QuoteDetails } from './QuoteDetails'
import { QuoteForm } from './QuoteForm'
import { TaskForm } from './Tasks'
import { Cashbook } from './Cashbook'
import '../styles/finance.css'

const empty: Ledger = { quotes: [], payments: [], closures: [] }
export function useFinance(patientId?: string) {
  const query = useLiveResource<Ledger>('/finance' + (patientId ? '?patient=' + patientId : ''), 30_000)
  return { ...query, ledger: query.data || empty }
}
export function Finance({ patient }: { patient?: PatientSummary }) {
  const { clinic, patients } = useWorkspace()
  const { ledger, isPending, error } = useFinance(patient?.id)
  const [params, setParams] = useSearchParams()
  const people = new Map(patients.map((p) => [p.id, p]))
  const tabs = [
    ['quotes', 'Devis'],
    ['dues', 'Échéances'],
    ['late', 'En retard'],
    ...(!patient ? [['cash', 'Caisse']] : []),
    ...(!patient && clinic.role === 'owner' ? [['treasury', 'Trésorerie']] : []),
  ]
  const tab = tabs.find(([key]) => key === params.get('vue'))?.[0] || 'quotes'
  const [add, setAdd] = useState(false),
    [selected, select] = useState('')
  const [task, setTask] = useState<AccountLine>()
  const [filter, setFilter] = useState(''),
    [search, setSearch] = useState('')
  const [limit, more] = useState(40)
  const day = today()
  const { lines, late, balance, cash, due } = summarize(ledger, day)
  const current = lines.find((r) => r.quote.id === selected)
  const person = current && people.get(current.quote.patientId)
  const canWrite = clinic.role !== 'assistant' && !patient?.archivedAt
  function view(key: string) {
    const p = new URLSearchParams(params)
    p.set('vue', key)
    setParams(p, { replace: true })
    setSearch('')
    setFilter('')
    more(40)
  }
  const metrics = [
    {
      label: 'Enregistré ce jour',
      value: cash,
      icon: Wallet,
      tone: 'mint',
      to: patient ? 'quotes' : 'cash',
    },
    { label: 'Solde des devis acceptés', value: balance, icon: HandCoins, tone: 'blue', to: 'dues' },
    { label: 'À régler à ce jour', value: due, icon: Hourglass, tone: 'lilac', to: 'dues' },
    { label: 'Dont en retard', value: late, icon: PhoneCall, tone: 'apricot', to: 'late' },
  ]
  const visible = lines.filter(({ quote: q, balance, late }) => {
    if ((tab === 'dues' && !balance) || (tab === 'late' && !late)) return false
    if (filter && q.status !== filter) return false
    const p = people.get(q.patientId)
    return (
      !search ||
      plain(q.title + ' ' + quoteNumber(q.number)).includes(plain(search)) ||
      (p && matchesPatient(p, search))
    )
  })
  if (tab === 'dues' || tab === 'late')
    visible.sort((a, b) => (a.next?.date || '').localeCompare(b.next?.date || ''))
  const create = canWrite && (
    <button className="btn" onClick={() => setAdd(true)}>
      <FilePlus2 size={17} />
      Nouveau devis
    </button>
  )
  if (isPending) return <Working />
  if (error) return <ErrorBox error={error} />
  return (
    <>
      <div className={patient ? 'section-title' : 'page-title'}>
        <div>
          {patient ? <h2>Devis et règlements</h2> : <h1>Finances</h1>}
          <p className="hint">Suivi manuel des montants fictifs. Aucun débit bancaire.</p>
        </div>
        {create}
      </div>
      <div className="overview-counts finance-values">
        {metrics.map(({ label, value, icon: Icon, tone, to }) => (
          <button key={label} onClick={() => view(to)} className="panel">
            <div>
              <span className={'stat-symbol ' + tone}>
                <Icon size={18} />
              </span>
              <ArrowUpRight size={16} />
            </div>
            <b>{euros(value)}</b>
            <small>{label}</small>
          </button>
        ))}
      </div>
      <section className="panel">
        <div className="tab-row finance-tabs">
          {tabs.map(([key, title]) => (
            <button key={key} aria-pressed={tab === key} onClick={() => view(key)}>
              {title}
            </button>
          ))}
        </div>
        <div className="finance-body">
          {tab === 'treasury' ? (
            <Treasury ledger={ledger} />
          ) : tab === 'cash' && !patient ? (
            <Cashbook ledger={ledger} onSelect={select} />
          ) : (
            <>
              {!!lines.length && (
                <div className="list-filters">
                  <label className="search-field">
                    <Search size={16} />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value)
                        more(40)
                      }}
                      aria-label="Rechercher un devis"
                      placeholder={
                        patient ? 'N° de devis, prestation…' : 'Patient, devis ou prestation…'
                      }
                    />
                  </label>
                  {tab === 'quotes' && (
                    <select
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                      aria-label="État du devis"
                    >
                      <option value="">Tous les statuts</option>
                      {(Object.keys(quoteStates) as QuoteState[]).map((k) => (
                        <option key={k} value={k}>
                          {quoteStates[k]}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
              {!visible.length ? (
                <Empty
                  icon={tab === 'quotes' ? Files : Banknote}
                  title={
                    tab === 'quotes'
                      ? 'Aucun devis'
                      : tab === 'late'
                        ? 'Aucun retard'
                        : 'Aucune échéance ouverte'
                  }
                >
                  {tab === 'quotes'
                    ? 'Les devis et leur statut apparaîtront ici.'
                    : 'Seuls les devis acceptés ayant un solde à régler apparaissent dans cette liste.'}
                </Empty>
              ) : (
                visible.slice(0, limit).map((r) => {
                  const q = r.quote,
                    p = people.get(q.patientId)
                  if (!p) return null
                  return (
                    <div key={q.id} className="finance-row">
                      <button onClick={() => select(q.id)}>
                        <div className="person">
                          {!patient && (
                            <Avatar
                              name={patientName(p)}
                              portrait={p.portrait}
                              color={p.number}
                              size={38}
                            />
                          )}
                          <div>
                            <b>{patient ? q.title : patientName(p)}</b>
                            <small>
                              {quoteNumber(q.number)} · {patient ? formatDay(q.date) : q.title}
                            </small>
                          </div>
                        </div>
                        <span className="finance-next">
                          {r.next && q.status === 'accepted' ? (
                            <>
                              {formatDay(r.next.date)}
                              <small>Échéance · {euros(r.next.left)}</small>
                            </>
                          ) : (
                            formatDay(q.date)
                          )}
                        </span>
                        <span>
                          <QuoteBadge line={r} />
                        </span>
                        <span className="finance-total">
                          <b>
                            {euros(
                              tab === 'late' ? r.late : q.status === 'accepted' ? r.balance : r.total,
                            )}
                          </b>
                          <small>
                            {tab === 'late'
                              ? 'en retard'
                              : q.status === 'accepted'
                                ? 'sur ' + euros(r.total)
                                : 'montant du devis'}
                          </small>
                        </span>
                        <ChevronRight size={16} />
                      </button>
                      {!!r.late && !p.archivedAt && tab === 'late' && (
                        <button className="btn light sm" onClick={() => setTask(r)}>
                          <PhoneCall size={14} />
                          Relancer
                        </button>
                      )}
                    </div>
                  )
                })
              )}
              {visible.length > limit && (
                <button className="btn light sm" onClick={() => more(limit + 40)}>
                  Afficher plus
                </button>
              )}
            </>
          )}
        </div>
      </section>
      {add && (
        <QuoteForm
          patientId={patient?.id}
          onClose={() => setAdd(false)}
          onSaved={(q) => {
            select(q.id)
            view('quotes')
          }}
        />
      )}
      {current && person && (
        <QuoteDetails
          key={current.quote.id}
          line={current}
          person={person}
          onClose={() => select('')}
          onSelect={select}
        />
      )}
      {task && (
        <TaskForm
          draft={{
            patientId: task.quote.patientId,
            title: 'Relancer pour le devis ' + quoteNumber(task.quote.number),
            category: 'Administratif',
          }}
          onClose={() => setTask(undefined)}
        />
      )}
    </>
  )
}
