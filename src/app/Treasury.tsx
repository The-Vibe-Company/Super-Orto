import { useSearchParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  LockKeyhole,
  Paperclip,
  Plus,
  ReceiptText,
  Repeat,
  Search,
  Wallet,
} from 'lucide-react'
import { at, capitalize, formatDay, today } from '../../shared/dates'
import { plain } from '../../shared/models'
import {
  expenseCategories,
  expenseStatus,
  forecast,
  type CashPeriod,
  type Expense,
} from '../../shared/expenses'
import { euros, moneyInput, paymentNumber, quoteNumber, type Ledger } from '../../shared/finance'
import { csv } from '../lib/csv'
import { download } from '../lib/download'
import { Empty, ErrorBox, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace } from './context'
import { downloadReport } from './Reports'
import { ExpenseDetail, ExpenseForm } from './ExpenseForm'
import '../styles/treasury.css'

const monthDate = (key: string) => at(key + '-01')
const label = (key: string) => capitalize(monthDate(key).toFormat('LLLL yyyy'))
const monthKey = (key: string, by: number) => monthDate(key).plus({ months: by }).toFormat('yyyy-LL')
const currentMonth = () => today().slice(0, 7)
function ExpensesChart({
  points,
  month,
  change,
}: {
  points: CashPeriod[]
  month: string
  change: (key: string) => void
}) {
  const max = Math.max(
    1,
    ...points.flatMap((p) => [Math.abs(p.income) + p.toCollect, p.spending + p.toPay]),
  )
  const height = (cents: number) => ({ height: (Math.abs(cents) * 100) / max + '%' })
  return (
    <div className="budget-chart">
      <div className="budget-plot" role="group" aria-label="Encaissements et dépenses par mois">
        {points.map((p) => (
          <button
            key={p.key}
            aria-description={
              label(p.key) +
              ' · encaissé ' +
              euros(p.income) +
              ' · attendu ' +
              euros(p.toCollect) +
              ' · dépensé ' +
              euros(p.spending) +
              ' · à payer ' +
              euros(p.toPay)
            }
            title={
              label(p.key) +
              ' · entrées ' +
              euros(p.income) +
              ' + ' +
              euros(p.toCollect) +
              ' attendus · sorties ' +
              euros(p.spending) +
              ' + ' +
              euros(p.toPay) +
              ' prévues'
            }
            aria-pressed={p.key === month}
            onClick={() => change(p.key)}
          >
            <div className="budget-columns">
              <div className="incoming">
                <i className="planned" style={height(p.toCollect)} />
                <i style={height(p.income)} className={p.income < 0 ? 'negative' : ''} />
              </div>
              <div className="outgoing">
                <i className="planned" style={height(p.toPay)} />
                <i style={height(p.spending)} />
              </div>
            </div>
            <small>{monthDate(p.key).toFormat('LLL').replace('.', '')}</small>
          </button>
        ))}
      </div>
      <div className="budget-keys">
        <span>
          <i />
          Encaissements
        </span>
        <span>
          <i />
          Dépenses
        </span>
        <span>
          <i />
          Prévisions
        </span>
        {points.some((p) => p.income < 0) && (
          <span>
            <i />
            Corrections nettes
          </span>
        )}
      </div>
    </div>
  )
}

function MonthReport({ period: p }: { period: CashPeriod }) {
  const { clinic, identity } = useWorkspace()
  const { error, busy, run } = useAction()
  const filename = 'Tresorerie-' + p.key
  const lines = [
    ...p.recorded.map((r) => [
      r.date,
      'Enregistré',
      'Encaissement',
      paymentNumber(r.number),
      r.method,
      moneyInput(r.amount),
      '',
    ]),
    ...p.paid.map((e) => [
      e.paidOn!,
      'Enregistré',
      e.category,
      e.reference,
      e.supplier + ' · ' + e.title,
      '',
      moneyInput(e.amount),
    ]),
    ...p.expected.map((r) => [
      r.day,
      'Attendu',
      'Échéance',
      quoteNumber(r.quote),
      'Devis accepté',
      moneyInput(r.amount),
      '',
    ]),
    ...p.unpaid.map((e) => [
      e.dueOn,
      'Attendu',
      e.category,
      e.reference,
      e.supplier + ' · ' + e.title,
      '',
      moneyInput(e.amount),
    ]),
  ].sort((a, b) => a[0].localeCompare(b[0]))
  const print = () =>
    run(() =>
      downloadReport(
        {
          title: 'Trésorerie du cabinet',
          subtitle: label(p.key),
          clinic,
          author: identity.user.name,
          blocks: [
            {
              text:
                'Solde des mouvements saisis · ' +
                euros(p.actual) +
                '\nSolde incluant les prévisions · ' +
                euros(p.projected),
              highlight: true,
            },
            {
              columns: ['Mouvements', 'Enregistrés', 'Encore attendus'],
              widths: [2, 1.5, 1.5],
              rows: [
                ['Entrées', euros(p.income), euros(p.toCollect)],
                ['Sorties', euros(p.spending), euros(p.toPay)],
              ],
            },
            ...(lines.length
              ? [
                  {
                    heading: 'Écritures du mois',
                    columns: ['Date', 'État', 'Détail', 'Entrée', 'Sortie'],
                    widths: [1.2, 1.3, 2.4, 1.25, 1.25],
                    rows: lines.map(([d, state, category, ref, subject, income, expense]) => [
                      formatDay(d, 'dd/LL'),
                      state,
                      [category, ref, subject].filter(Boolean).join(' · '),
                      income,
                      expense,
                    ]),
                  },
                ]
              : []),
            {
              text: 'Prévisions calculées sur les échéances restantes des devis acceptés et les dépenses non réglées. Les éléments annulés sont exclus. Montants fictifs en euros, sans solde bancaire initial.',
            },
          ],
        },
        filename,
      ),
    )
  return (
    <div className="button-row">
      <button
        className="btn light sm"
        type="button"
        onClick={() =>
          download(
            csv([
              ['Date', 'État', 'Catégorie', 'Référence', 'Libellé', 'Entrée EUR', 'Sortie EUR'],
              ...lines,
            ]),
            'text/csv;charset=utf-8',
            filename + '.csv',
          )
        }
      >
        <Download size={15} />
        CSV du mois
      </button>
      <button className="btn light sm" disabled={busy} onClick={() => void print()}>
        <FileText size={15} />
        Bilan PDF
      </button>
      <ErrorBox error={error} />
    </div>
  )
}
type PeriodFilter = 'month' | 'late' | 'open' | 'paid' | 'all' | 'voided'
const periods: Record<PeriodFilter, string> = {
  month: 'Dépenses du mois',
  late: 'En retard',
  open: 'À payer',
  paid: 'Déjà payées',
  all: 'Toutes les dates',
  voided: 'Annulées',
}
function filterItem(e: Expense, key: string, filter: PeriodFilter) {
  if (e.voidedAt) return filter === 'voided'
  switch (filter) {
    case 'open':
      return !e.paidOn
    case 'paid':
      return !!e.paidOn
    case 'late':
      return !e.paidOn && e.dueOn < today()
    case 'month':
      return (e.paidOn || e.dueOn).startsWith(key)
    case 'all':
      return true
    default:
      return false
  }
}
export function Treasury({ ledger }: { ledger: Ledger }) {
  const { data: expenses = [], error, isPending } = useLiveResource<Expense[]>('/expenses')
  const [month, choose] = useState(currentMonth)
  const [creating, create] = useState(false)
  const [params, setParams] = useSearchParams()
  const [selection, select] = useState(params.get('depense') || '')
  const [filter, show] = useState<PeriodFilter>('month')
  const [category, narrow] = useState('')
  const [term, search] = useState('')
  const [limit, more] = useState(40)
  const calculate = useMemo(() => forecast(ledger, expenses), [ledger, expenses])
  const p = calculate(month)
  const points = [-3, -2, -1, 0, 1, 2].map((n) => calculate(monthKey(month, n)))
  const late = expenses.filter((e) => expenseStatus(e) === 'En retard')
  const current = expenses.find((e) => e.id === selection)
  const list = expenses
    .filter(
      (e) =>
        filterItem(e, month, filter) &&
        (!category || category === e.category) &&
        plain(e.title + ' ' + e.supplier + ' ' + e.reference).includes(plain(term)),
    )
    .sort((a, b) => {
      if (!!a.paidOn !== !!b.paidOn) return a.paidOn ? 1 : -1
      return a.paidOn && b.paidOn ? b.paidOn.localeCompare(a.paidOn) : a.dueOn.localeCompare(b.dueOn)
    })
  const pick = (k: string) => {
    if (!/^\d{4}-\d{2}$/.test(k) || k < '1900-01' || k > '2100-12') return
    choose(k)
    show('month')
    more(40)
  }
  if (isPending) return <Working />
  if (error) return <ErrorBox error={error} />
  return (
    <div className="treasury">
      <div className="budget-title">
        <div>
          <h2>
            <Wallet size={19} />
            Trésorerie
          </h2>
          <p className="hint">
            <LockKeyhole size={13} />
            Réservé au responsable
          </p>
        </div>
        <button className="btn sm" onClick={() => create(true)}>
          <Plus size={16} />
          Nouvelle dépense
        </button>
      </div>
      <div className="budget-head">
        <div className="month-picker">
          <button
            className="icon-btn"
            disabled={month === '1900-01'}
            onClick={() => pick(monthKey(month, -1))}
            aria-label="Mois précédent"
          >
            <ChevronLeft size={18} />
          </button>
          <label>
            <span>{label(month)}</span>
            <input
              type="month"
              min="1900-01"
              max="2100-12"
              aria-label="Mois de trésorerie"
              value={month}
              onChange={(ev) => pick(ev.target.value)}
            />
          </label>
          <button
            className="icon-btn"
            disabled={month === '2100-12'}
            onClick={() => pick(monthKey(month, 1))}
            aria-label="Mois suivant"
          >
            <ChevronRight size={18} />
          </button>
          {month !== currentMonth() && (
            <button className="link" onClick={() => pick(currentMonth())}>
              Ce mois
            </button>
          )}
        </div>
        <MonthReport period={p} />
      </div>
      <div className="budget-layout">
        <div className="budget-breakdown">
          <div>
            <span>
              <ArrowDownLeft size={17} />
              Encaissé
            </span>
            <b>{euros(p.income)}</b>
            <small>{euros(p.toCollect)} à recevoir</small>
          </div>
          <div>
            <span>
              <ArrowUpRight size={17} />
              Dépensé
            </span>
            <b>{euros(p.spending)}</b>
            <small>{euros(p.toPay)} à payer</small>
          </div>
          <div>
            <span>Solde du mois</span>
            <b>{euros(p.actual)}</b>
            <small>Avec prévisions · {euros(p.projected)}</small>
          </div>
        </div>
        <ExpensesChart points={points} month={month} change={pick} />
      </div>
      <details className="budget-info">
        <summary>Comment sont calculés ces montants ?</summary>
        <p>
          Les mouvements du mois regroupent les règlements des patients, leurs corrections et les
          dépenses payées à leur date de règlement. Les prévisions ajoutent le reste dû des devis
          acceptés et les dépenses encore à payer, à leurs dates d’échéance. Le solde couvre uniquement
          les mouvements saisis dans cette période.
        </p>
      </details>
      <div className="budget-sub">
        <h3>Dépenses du cabinet</h3>
        {!!late.length && (
          <button
            className="late-expenses"
            onClick={() => {
              show('late')
              narrow('')
              search('')
              more(40)
            }}
          >
            {late.length} en retard · {euros(late.reduce((s, e) => s + e.amount, 0))}
          </button>
        )}
      </div>
      <div className="list-filters">
        <label className="search-field">
          <Search size={16} />
          <input
            aria-label="Rechercher une dépense"
            type="search"
            value={term}
            placeholder="Libellé, fournisseur…"
            onChange={(ev) => {
              search(ev.target.value)
              more(40)
            }}
          />
        </label>
        <select
          aria-label="Filtrer les dépenses"
          value={filter}
          onChange={(ev) => {
            show(ev.target.value as PeriodFilter)
            more(40)
          }}
        >
          {Object.entries(periods).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <select
          aria-label="Catégorie de dépenses"
          value={category}
          onChange={(ev) => {
            narrow(ev.target.value)
            more(40)
          }}
        >
          <option value="">Toutes les catégories</option>
          {expenseCategories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      {list.slice(0, limit).map((e) => (
        <button key={e.id} className="expense-entry" onClick={() => select(e.id)}>
          <div>
            <b>
              {e.title} {e.size > 0 && <Paperclip size={14} />} {e.series && <Repeat size={14} />}
            </b>
            <small>
              {e.supplier} · {e.category}
            </small>
          </div>
          <div>
            <b>{formatDay(e.paidOn || e.dueOn)}</b>
            <small>{e.paidOn ? 'Paiement' : 'Échéance'}</small>
          </div>
          <span
            className={
              'badge ' +
              (e.voidedAt ? '' : e.paidOn ? 'q-accepted' : e.dueOn < today() ? 'q-declined' : 'q-sent')
            }
          >
            {expenseStatus(e)}
          </span>
          <strong>{euros(e.amount)}</strong>
          <ChevronRight size={16} />
        </button>
      ))}
      {list.length === 0 ? (
        <Empty icon={ReceiptText} title="Aucune dépense dans cette sélection">
          Enregistrez une dépense ou choisissez une autre période.
        </Empty>
      ) : (
        <div className="expense-count">
          <span>
            {list.length} ligne{list.length > 1 ? 's' : ''} ·{' '}
            {euros(list.reduce((s, e) => s + e.amount, 0))}
          </span>
          {list.length > limit && (
            <button className="link" onClick={() => more(limit + 40)}>
              Afficher plus
            </button>
          )}
        </div>
      )}
      {creating && (
        <ExpenseForm
          expenses={expenses}
          onClose={() => create(false)}
          onSelect={(id) => {
            select(id)
            show('all')
            narrow('')
            search('')
          }}
        />
      )}
      {current && (
        <ExpenseDetail
          key={current.id}
          current={current}
          expenses={expenses}
          onClose={() => {
            select('')
            const next = new URLSearchParams(params)
            next.delete('depense')
            setParams(next, { replace: true })
          }}
        />
      )}
    </div>
  )
}
