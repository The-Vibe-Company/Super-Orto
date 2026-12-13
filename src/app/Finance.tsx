import { Invoices } from './Invoices'
import { useFinance } from './useCabinet'
import { PatientStatement, Statements } from './Statements'
import { Deposits } from './Deposits'
import { Fees } from './Fees'
import { Treasury } from './Treasury'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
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
  type FeePlan,
  type QuoteState,
} from '../../shared/finance'
import { formatDay, today } from '../../shared/dates'
import { matchesPatient, patientName, plain, type PatientSummary } from '../../shared/models'
import { Avatar, Empty, ErrorBox, Working } from '../components/Controls'
import { useWorkspace } from './context'
import { QuoteBadge, QuoteDetails } from './QuoteDetails'
import { QuoteForm } from './QuoteForm'
import { TaskForm } from './Tasks'
import { Cashbook } from './Cashbook'
import '../styles/finance.css'
import '../styles/finance-studio.css'

export function Finance({ patient }: { patient?: PatientSummary }) {
  const { clinic, patients } = useWorkspace()
  const { ledger, isPending, error } = useFinance(patient?.id)
  const [params, setParams] = useSearchParams()
  const people = new Map(patients.map((p) => [p.id, p]))
  const tabs = [
    ['quotes', 'Devis'],
    ['bills', 'Factures'],
    ['dues', 'Échéances'],
    ['late', 'En retard'],
    ...(!patient
      ? [
          ['accounts', 'Comptes'],
          ['cash', 'Caisse'],
        ]
      : []),
    ...(!patient && clinic.role === 'owner' ? [['deposits', 'Remises']] : []),
    ...(!patient && clinic.role !== 'assistant' ? [['catalogue', 'Catalogue']] : []),
    ...(!patient && clinic.role === 'owner' ? [['treasury', 'Trésorerie']] : []),
  ]
  const tab = tabs.find(([key]) => key === params.get('vue'))?.[0] || 'quotes'
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const nav = strip.current
    const target = nav?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (!nav || !target || nav.scrollWidth <= nav.clientWidth) return
    const d = target.getBoundingClientRect().left - nav.getBoundingClientRect().left
    if (d < 0 || d + target.offsetWidth > nav.clientWidth)
      nav.scrollLeft += d - (nav.clientWidth - target.offsetWidth) / 2
  }, [tab])
  const [add, setAdd] = useState<boolean | FeePlan>(false),
    [selected, select] = useState('')
  const [task, setTask] = useState<AccountLine>()
  const [filter, setFilter] = useState(''),
    [search, setSearch] = useState('')
  const [limit, more] = useState(40)
  const day = today()
  const { lines, late, balance, cash, due, received } = summarize(ledger, day)
  const current = lines.find((r) => r.quote.id === selected)
  const person = current && people.get(current.quote.patientId)
  const canWrite = clinic.role !== 'assistant' && !patient?.archivedAt
  function view(key: string) {
    const p = new URLSearchParams(params)
    p.set('vue', key)
    p.delete('depense')
    setParams(p, { replace: true })
    setSearch('')
    setFilter('')
    more(40)
  }
  const accepted = lines.filter((l) => l.quote.status === 'accepted')
  const metrics = [
    {
      label: 'Solde des devis acceptés',
      value: balance,
      icon: HandCoins,
      tone: 'blue',
      to: 'dues',
      count: lines.filter((l) => l.balance > 0).length,
      base: accepted.reduce((t, l) => t + l.total, 0),
    },
    {
      label: 'À régler à ce jour',
      value: due,
      icon: Hourglass,
      tone: 'lilac',
      to: 'dues',
      count: lines.filter((l) => l.due > 0).length,
      base: balance,
    },
    {
      label: 'Dont en retard',
      value: late,
      icon: PhoneCall,
      tone: 'apricot',
      to: 'late',
      count: lines.filter((l) => l.late > 0).length,
      base: balance,
    },
  ]
  const visible = lines.filter(({ quote: q, balance, late }) => {
    if ((tab === 'dues' && !balance) || (tab === 'late' && !late)) return false
    if (filter && q.status !== filter) return false
    const p = people.get(q.patientId)
    return (
      !search ||
      plain(
        q.title + ' ' + quoteNumber(q.number) + ' ' + q.items.map((i) => i.label).join(' '),
      ).includes(plain(search)) ||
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
        <div className="button-row">
          {patient && <PatientStatement person={patient} lines={lines} onSelect={select} />}
          {create}
        </div>
      </div>
      <div className="finance-snapshot">
        <div className="money-overview">
          <button className="cash-today" onClick={() => view(patient ? 'quotes' : 'cash')}>
            <span>
              <Wallet size={19} /> Enregistré ce jour
              <ArrowUpRight size={17} />
            </span>
            <strong>{euros(cash)}</strong>
            <small>
              {received.length} opération{received.length > 1 ? 's' : ''} · {formatDay(day, 'd LLLL')}
            </small>
          </button>
          <div className="money-summary panel">
            {metrics.map(({ label, value, icon: Icon, tone, to, count, base }) => (
              <button key={label} onClick={() => view(to)} className={'money-stat money-' + tone}>
                <span>
                  <Icon size={16} /> {label}
                </span>
                <strong>{euros(value)}</strong>
                <span className="money-foot">
                  <i className="money-gauge" aria-hidden="true">
                    <i style={{ width: (base ? (100 * value) / base : 0) + '%' }} />
                  </i>
                  {count} devis
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <section className="panel">
        <div ref={strip} className="tab-row finance-tabs">
          {tabs.map(([key, title]) => (
            <button
              key={key}
              data-exercise={key === 'bills' ? 'bills' : undefined}
              aria-pressed={tab === key}
              onClick={() => view(key)}
            >
              {title}
            </button>
          ))}
        </div>
        <div className="finance-body">
          {tab === 'bills' ? (
            <Invoices patient={patient} quotes={ledger.quotes} onSelect={select} />
          ) : tab === 'deposits' ? (
            <Deposits ledger={ledger} />
          ) : tab === 'accounts' ? (
            <Statements lines={lines} onSelect={select} />
          ) : tab === 'catalogue' ? (
            <Fees onUse={setAdd} />
          ) : tab === 'treasury' ? (
            <Treasury ledger={ledger} />
          ) : tab === 'cash' && !patient ? (
            <Cashbook ledger={ledger} onSelect={select} />
          ) : (
            <>
              {tab === 'late' && !!late && (
                <div className="button-row" style={{ paddingBlock: '10px' }}>
                  <Link
                    className="btn light sm"
                    to={
                      '/app/taches?vue=reminders&type=debt' + (patient ? '&dossier=' + patient.id : '')
                    }
                  >
                    Préparer les relances <ArrowUpRight size={15} />
                  </Link>
                </div>
              )}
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
                          {q.status === 'accepted' && r.paid > 0 && r.balance > 0 && tab !== 'late' && (
                            <span
                              className="paid-gauge"
                              title={euros(r.paid) + ' réglés sur ' + euros(r.total)}
                            >
                              <i className="money-gauge" aria-hidden="true">
                                <i style={{ width: (100 * r.paid) / r.total + '%' }} />
                              </i>
                              {Math.floor((r.paid * 100) / r.total)} % réglés
                            </span>
                          )}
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
          initial={typeof add === 'object' ? add : undefined}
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
