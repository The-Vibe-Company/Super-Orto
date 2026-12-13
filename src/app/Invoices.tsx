import { useState } from 'react'
import {
  ChevronRight,
  Download,
  FilePlus2,
  FileText,
  ReceiptText,
  Search,
  Sheet,
  Undo2,
} from 'lucide-react'
import { addAmounts, billNumber, documentNumber, type Bill } from '../../shared/billing'
import { formatDay, today } from '../../shared/dates'
import { euros, quoteNumber, totalPrice, type Quote } from '../../shared/finance'
import { matchesPatient, patientName, plain, reference, type PatientSummary } from '../../shared/models'
import { download } from '../lib/download'
import { registerCsv, registerReport } from '../lib/invoice'
import { Avatar, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace } from './context'
import { BillFlow } from './Billing'
import { downloadReport } from './Reports'

type Candidate = { quote: Quote; person: PatientSummary; remaining: number }
function ChooseQuote({
  options,
  select,
  onClose,
}: {
  options: Candidate[]
  select: (id: string) => void
  onClose: () => void
}) {
  const [query, search] = useState('')
  const [limit, more] = useState(40)
  const visible = options.filter(
    ({ quote: q, person: p }) =>
      !query ||
      matchesPatient(p, query) ||
      plain(quoteNumber(q.number) + ' ' + q.title).includes(plain(query)),
  )
  return (
    <Modal title="Choisir un devis à facturer" onClose={onClose} icon={FilePlus2} wide>
      <div className="stack">
        <label className="search-field">
          <Search size={16} />
          <input
            autoComplete="off"
            type="search"
            data-focus
            aria-label="Rechercher un devis accepté"
            placeholder="Patient, numéro, prestation…"
            value={query}
            onChange={(e) => {
              search(e.target.value)
              more(40)
            }}
          />
        </label>
        <p className="hint">
          Les montants restants tiennent compte des factures et avoirs déjà émis. Les règlements sont
          suivis séparément.
        </p>
        <div className="bill-picker">
          {visible.slice(0, limit).map(({ quote: q, person: p, remaining }) => (
            <button type="button" className="amount-line" key={q.id} onClick={() => select(q.id)}>
              <div className="person">
                <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={38} />
                <div>
                  <b>{patientName(p)}</b>
                  <small>
                    {quoteNumber(q.number)} · {q.title}
                  </small>
                </div>
              </div>
              <b>
                {euros(remaining)}
                <small>à facturer</small>
              </b>
              <ChevronRight size={16} />
            </button>
          ))}
          {!visible.length && (
            <p className="hint">Aucun devis accepté correspondant à cette recherche.</p>
          )}
          {visible.length > limit && (
            <button type="button" className="btn light sm" onClick={() => more(limit + 40)}>
              Afficher plus
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}

export function Invoices({
  patient,
  quotes,
  onSelect,
}: {
  patient?: PatientSummary
  quotes: Quote[]
  onSelect: (quote: string) => void
}) {
  const { clinic, patients } = useWorkspace()
  const records = useLiveResource<Bill[]>('/bills' + (patient ? '?patient=' + patient.id : ''))
  const { run, busy, error } = useAction()
  const [search, query] = useState(''),
    [month, period] = useState(''),
    [type, filter] = useState('')
  const [limit, more] = useState(40)
  const [choosing, choose] = useState(false)
  const [open, view] = useState<{ quote: string; id?: string }>()
  if (records.error) return <ErrorBox error={records.error} />
  if (!records.data) return <Working />
  const bills = records.data
  const pro = clinic.role !== 'assistant' && !patient?.archivedAt
  const people = new Map(patients.map((p) => [p.id, p]))
  const quoteMap = new Map(quotes.map((q) => [q.id, q]))
  const net = new Map<string, number>(),
    credits = new Map<string, number>()
  for (const entry of bills) {
    net.set(entry.quoteId, (net.get(entry.quoteId) || 0) + entry.amount)
    if (entry.parentId) credits.set(entry.parentId, (credits.get(entry.parentId) || 0) - entry.amount)
  }
  const eligible: Candidate[] = []
  const day = today()
  for (const q of quotes) {
    const p = people.get(q.patientId)
    if (!p || p.archivedAt || q.status !== 'accepted' || q.date > day) continue
    const remaining = totalPrice(q.items) - (net.get(q.id) || 0)
    if (remaining > 0) eligible.push({ quote: q, person: p, remaining })
  }
  const active = open && quoteMap.get(open.quote)
  const needle = plain(search)
  const visible = bills.filter((b) => {
    if (
      (month && !b.date.startsWith(month)) ||
      (type === 'invoices' && b.parentId) ||
      (type === 'credits' && !b.parentId)
    )
      return false
    const p = people.get(b.patientId)
    return (
      !needle ||
      (p && matchesPatient(p, search)) ||
      plain(
        [
          billNumber(b),
          b.parentNumber && documentNumber(b.parentNumber),
          b.patient,
          reference(b.patientNumber),
          quoteNumber(b.quoteNumber),
          quoteMap.get(b.quoteId)?.title,
        ]
          .filter(Boolean)
          .join(' '),
      ).includes(needle)
    )
  })
  const total = addAmounts(visible)
  const amounts = visible.filter((b) => !b.parentId)
  const all = addAmounts(amounts)
  const desc = [
    month ? formatDay(month + '-01', 'LLLL yyyy') : 'Toutes périodes',
    type === 'credits' ? 'Avoirs' : type === 'invoices' ? 'Factures' : 'Toutes les pièces',
    needle ? 'Recherche active' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const file = 'super-orto-registre-' + (month || today())
  const disabled = !visible.length || busy
  return (
    <div className="bill-register">
      <div className="bill-bar">
        <div>
          <h2>Factures et avoirs</h2>
          <p className="hint">
            Pièces de démonstration sans valeur fiscale. Caisse et échéances inchangées.
          </p>
        </div>
        {pro && (
          <button
            type="button"
            className="btn sm"
            disabled={!eligible.length}
            onClick={() => choose(true)}
          >
            <FilePlus2 size={16} />
            Établir une facture
          </button>
        )}
      </div>
      {pro && !eligible.length && (
        <p className="hint">
          Pour émettre une facture, il faut un devis accepté avec au moins une ligne restant à facturer.
        </p>
      )}
      {!!bills.length && (
        <>
          <div className="bill-controls">
            <label className="search-field">
              <Search size={16} />
              <input
                type="search"
                aria-label="Rechercher une facture ou un avoir"
                placeholder="Patient, pièce ou devis…"
                value={search}
                onChange={(e) => {
                  query(e.target.value)
                  more(40)
                }}
              />
            </label>
            <select
              aria-label="Mois d’émission"
              value={month}
              onChange={(e) => {
                period(e.target.value)
                more(40)
              }}
            >
              <option value="">Tous les mois</option>
              {[...new Set(bills.map((b) => b.date.slice(0, 7)))]
                .sort()
                .reverse()
                .map((v) => (
                  <option key={v} value={v}>
                    {formatDay(v + '-01', 'LLLL yyyy')}
                  </option>
                ))}
            </select>
            <select
              aria-label="Type de pièce"
              value={type}
              onChange={(e) => {
                filter(e.target.value)
                more(40)
              }}
            >
              <option value="">Tous types</option>
              <option value="invoices">Factures</option>
              <option value="credits">Avoirs</option>
            </select>
          </div>
          <div className="bill-tally">
            <div>
              <small>Factures · {amounts.length}</small>
              <b>{euros(all)}</b>
            </div>
            <div>
              <small>Avoirs · {visible.length - amounts.length}</small>
              <b>{euros(total - all)}</b>
            </div>
            <div>
              <small>Net de la sélection</small>
              <b>{euros(total)}</b>
            </div>
            <div className="button-row">
              <button
                type="button"
                aria-label="Registre CSV"
                className="btn sm light"
                disabled={disabled}
                onClick={() => download(registerCsv(visible), 'text/csv;charset=utf-8', file + '.csv')}
              >
                <Sheet size={15} />
                CSV
              </button>
              <button
                type="button"
                aria-label="Registre PDF"
                className="btn sm light"
                disabled={disabled}
                onClick={() => run(() => downloadReport(registerReport(clinic, visible, desc), file))}
              >
                <Download size={15} />
                PDF
              </button>
            </div>
          </div>
          <ErrorBox error={error} />
        </>
      )}
      {visible.slice(0, limit).map((b) => {
        const sum = credits.get(b.id) || 0
        return (
          <div className="bill-row" key={b.id}>
            <button
              type="button"
              disabled={!quoteMap.has(b.quoteId)}
              onClick={() => view({ quote: b.quoteId, id: b.id })}
            >
              <div className="person">
                <i className={b.parentId ? 'credit' : 'invoice'}>
                  {b.parentId ? <Undo2 size={18} /> : <ReceiptText size={18} />}
                </i>
                <div>
                  <b>{billNumber(b)}</b>
                  <small>{formatDay(b.date)}</small>
                </div>
              </div>
              <div className="bill-recipient-row">
                <b>{b.patient}</b>
                <small>
                  {reference(b.patientNumber)} · {quoteNumber(b.quoteNumber)}
                </small>
              </div>
              <div className="bill-kind">
                {b.parentNumber ? (
                  <span className="badge">Avoir sur {documentNumber(b.parentNumber)}</span>
                ) : sum ? (
                  <span className="badge">{b.amount === sum ? 'Créditée' : 'Avoir partiel'}</span>
                ) : (
                  <span>Facture</span>
                )}
              </div>
              <strong>{euros(b.amount)}</strong>
              <ChevronRight size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Ouvrir le devis"
              aria-label={'Ouvrir le devis depuis ' + billNumber(b)}
              onClick={() => onSelect(b.quoteId)}
            >
              <FileText size={16} />
            </button>
          </div>
        )
      })}
      {visible.length > limit && (
        <button type="button" className="btn light sm" onClick={() => more(limit + 40)}>
          Afficher plus
        </button>
      )}
      {!visible.length && (
        <Empty
          icon={ReceiptText}
          title={bills.length ? 'Aucune pièce trouvée' : 'Aucune facture pour le moment'}
        >
          {bills.length
            ? 'Modifiez la recherche ou les filtres.'
            : 'Les factures et les avoirs émis depuis les devis apparaîtront ici.'}
        </Empty>
      )}
      {choosing && (
        <ChooseQuote
          options={eligible}
          onClose={() => choose(false)}
          select={(quote) => {
            choose(false)
            view({ quote })
          }}
        />
      )}
      {active && (
        <BillFlow key={active.id} quote={active} id={open?.id} onClose={() => view(undefined)} />
      )}
    </div>
  )
}
