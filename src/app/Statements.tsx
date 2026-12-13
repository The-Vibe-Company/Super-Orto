import { useState } from 'react'
import {
  ArrowUpRight,
  ChevronRight,
  Download,
  FileText,
  HandCoins,
  ReceiptText,
  Search,
  UsersRound,
  X,
} from 'lucide-react'
import { ageLabels, consolidate, statements, type Statement } from '../../shared/statements'
import { euros, paymentNumber, quoteNumber, type AccountLine } from '../../shared/finance'
import { formatDay, today } from '../../shared/dates'
import { patientName, reference, matchesPatient, type PatientSummary } from '../../shared/models'
import { statementCSV, statementDocument } from '../lib/statement'
import { download } from '../lib/download'
import { SplitPayment } from './SplitPayment'
import { downloadReport } from './Reports'
import { Avatar, Empty, ErrorBox, Modal } from '../components/Controls'
import { useAction, useWorkspace } from './context'
import '../styles/statements.css'

export function StatementDialog({
  source,
  entries,
  onClose,
  onSelect,
}: {
  source?: string
  entries: Statement[]
  onClose: () => void
  onSelect: (id: string) => void
}) {
  const { clinic, identity } = useWorkspace()
  const { run, busy, error } = useAction()
  const [paying, split] = useState(false)
  const [details, setDetails] = useState(true)
  const data = consolidate(entries.flatMap((e) => e.lines))
  const group = entries.length > 1
  const file =
    'super-orto-releve-' + (group ? 'familial' : reference(entries[0].patient.number)) + '-' + today()
  const labels = new Map(entries.map(({ patient: p }) => [p.id, patientName(p)]))
  function pdf() {
    void run(() => downloadReport(statementDocument(entries, clinic, identity.user.name, details), file))
  }
  return (
    <Modal
      title={group ? 'Relevé familial' : 'Relevé de compte'}
      icon={group ? UsersRound : ReceiptText}
      wide
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn light"
            onClick={() =>
              download(statementCSV(entries, details), 'text/csv;charset=utf-8', file + '.csv')
            }
          >
            <Download size={16} />
            CSV
          </button>
          <button type="button" className="btn" disabled={busy} onClick={pdf}>
            <FileText size={16} />
            Relevé PDF
          </button>
        </>
      }
    >
      <div className="statement-detail">
        {source ? (
          <p className="warning-line">
            Vérifiez les dossiers du foyer « {source} » avant de remettre ce relevé. Seuls les dossiers
            actifs avec un devis accepté y figurent.
          </p>
        ) : (
          group && (
            <p className="warning-line">
              Vérifiez les {entries.length} dossiers sélectionnés avant de remettre ce relevé. Aucun lien
              familial permanent n’est créé.
            </p>
          )
        )}
        <div className="statement-summary">
          <div>
            <small>Solde total</small>
            <strong>{euros(data.balance)}</strong>
          </div>
          <div>
            <small>À régler à ce jour</small>
            <strong>{euros(data.due)}</strong>
          </div>
          <div>
            <small>Dont en retard</small>
            <strong>{euros(data.late)}</strong>
          </div>
        </div>
        {entries.some((e) => !e.patient.archivedAt && e.balance > 0) && (
          <button className="btn light" onClick={() => split(true)}>
            <HandCoins size={17} />
            Répartir un règlement
          </button>
        )}
        {paying && <SplitPayment entries={entries} onClose={() => split(false)} />}
        {entries.map((s) => (
          <div key={s.patient.id} className="statement-person">
            <div className="person">
              <Avatar
                name={patientName(s.patient)}
                color={s.patient.number}
                portrait={s.patient.portrait}
                size={38}
              />
              <div>
                <b>{patientName(s.patient)}</b>
                <small>
                  {reference(s.patient.number)} · {euros(s.paid)} réglés sur {euros(s.total)}
                </small>
              </div>
            </div>
            {s.lines.map(({ quote, balance }) => (
              <button
                key={quote.id}
                onClick={() => {
                  if (!source) onClose()
                  onSelect(quote.id)
                }}
              >
                <span>
                  {quoteNumber(quote.number)} · {quote.title}
                </span>
                <b>{balance ? euros(balance) : 'Soldé'}</b>
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
        ))}
        {data.open.length > 0 && (
          <div className="statement-dues">
            <h3>Échéances à régler</h3>
            {data.open.map((d, i) => (
              <div key={i}>
                <span>
                  {formatDay(d.date)}
                  <small>
                    {quoteNumber(d.quote.number)}
                    {group ? ' · ' + labels.get(d.quote.patientId) : ''}
                  </small>
                </span>
                {d.date < today() && <span className="badge status-missed">En retard</span>}
                <b>{euros(d.left)}</b>
              </div>
            ))}
          </div>
        )}
        <label className="statement-choice">
          <input type="checkbox" checked={details} onChange={(e) => setDetails(e.target.checked)} />
          Joindre le journal des règlements
        </label>
        {details && data.payments.length > 0 && (
          <div className="statement-dues">
            {data.payments.map((d) => (
              <div key={d.id}>
                <span>
                  {formatDay(d.date)} · {d.reversalOf ? 'Correction' : d.method}
                  <small>
                    {paymentNumber(d.number)} · {quoteNumber(d.quote.number)}
                    {group ? ' · ' + labels.get(d.patientId) : ''}
                  </small>
                </span>
                <b>{euros(d.amount)}</b>
              </div>
            ))}
          </div>
        )}
        <p className="hint">
          Devis acceptés uniquement. Le solde comprend les échéances futures. Ces fichiers restent sur
          votre appareil.
        </p>
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}

export function PatientStatement({
  person,
  lines,
  onSelect,
}: {
  person: PatientSummary
  lines: AccountLine[]
  onSelect: (id: string) => void
}) {
  const [opened, open] = useState(false)
  const entries = statements(lines, [person])
  if (!entries.length) return null
  return (
    <>
      <button className="btn light" onClick={() => open(true)}>
        <ReceiptText size={17} />
        Relevé
      </button>
      {opened && <StatementDialog entries={entries} onClose={() => open(false)} onSelect={onSelect} />}
    </>
  )
}
export function Statements({
  lines,
  onSelect,
}: {
  lines: AccountLine[]
  onSelect: (id: string) => void
}) {
  const { patients } = useWorkspace()
  const [search, find] = useState('')
  const [limit, more] = useState(40)
  const [filter, setFilter] = useState(-1)
  const [selection, choose] = useState<string[]>([])
  const [dialog, open] = useState<string[]>([])
  const groups = statements(lines, patients)
  const selected = groups.filter((s) => selection.includes(s.patient.id))
  const entries = groups.filter((s) => dialog.includes(s.patient.id))
  const visible = groups.filter(
    ({ patient, aging, balance }) =>
      matchesPatient(patient, search) &&
      (filter === -1 || (filter === -2 ? balance > 0 : aging[filter] > 0)),
  )
  const all = ageLabels.map((_, i) => groups.reduce((t, s) => t + s.aging[i], 0))
  function toggle(id: string) {
    choose(selection.includes(id) ? selection.filter((k) => k !== id) : [...selection, id])
  }
  function select(index: number) {
    setFilter(index === filter ? -1 : index)
    more(40)
  }
  if (!groups.length)
    return (
      <Empty title="Aucun compte à afficher" icon={ReceiptText}>
        Acceptez un devis pour accéder au relevé du patient.
      </Empty>
    )
  return (
    <div className="statement-book">
      <div className="section-title">
        <div>
          <h2>Comptes patients</h2>
          <p className="hint">Sélectionnez jusqu’à dix dossiers pour préparer un relevé familial.</p>
        </div>
        <button className="btn light sm" aria-pressed={filter === -2} onClick={() => select(-2)}>
          {filter === -2 ? 'Tous les comptes' : 'Avec un solde'}
        </button>
      </div>
      <div className="aging-overview" aria-label="Ancienneté des soldes">
        {ageLabels.map((name, i) => (
          <button key={name} onClick={() => select(i)} aria-pressed={filter === i} disabled={!all[i]}>
            <span>{name}</span>
            <b>{euros(all[i])}</b>
          </button>
        ))}
      </div>
      <label className="search-field">
        <Search size={16} />
        <input
          aria-label="Rechercher un compte"
          placeholder="Nom, responsable ou numéro de dossier…"
          type="search"
          value={search}
          onChange={(e) => {
            find(e.target.value)
            more(40)
          }}
        />
      </label>
      {selected.length > 0 && (
        <div className="statement-picked">
          <div>
            {selected.map(({ patient: p }) => (
              <button aria-label={'Retirer ' + patientName(p)} key={p.id} onClick={() => toggle(p.id)}>
                {patientName(p)}
                <X size={14} />
              </button>
            ))}
          </div>
          <button className="btn sm" onClick={() => open(selected.map((s) => s.patient.id))}>
            <UsersRound size={15} />
            {selected.length > 1 ? 'Relevé familial' : 'Voir le relevé'}
          </button>
        </div>
      )}
      {visible.length === 0 && (
        <Empty
          icon={Search}
          title="Aucun résultat"
          action={
            <button
              className="link"
              onClick={() => {
                find('')
                setFilter(-1)
              }}
            >
              Enlever les filtres
            </button>
          }
        />
      )}
      {visible.slice(0, limit).map((s) => {
        const p = s.patient,
          checked = selection.includes(p.id)
        return (
          <div className="account-row" key={p.id}>
            <input
              type="checkbox"
              aria-label={'Choisir ' + patientName(p)}
              checked={checked}
              disabled={selected.length >= 10 && !checked}
              onChange={() => toggle(p.id)}
            />
            <button onClick={() => open([p.id])}>
              <div className="person">
                <Avatar name={patientName(p)} color={p.number} portrait={p.portrait} size={36} />
                <div>
                  <b>{patientName(p)}</b>
                  <small>
                    {reference(p.number)} · {s.lines.length} devis {p.archivedAt ? ' · Archivé' : ''}
                  </small>
                </div>
              </div>
              <span className="statement-last">
                {s.open[0] ? formatDay(s.open[0].date) : '—'}
                <small>Première échéance ouverte</small>
              </span>
              <span>
                {s.late ? (
                  <span className="badge status-missed">{euros(s.late)} en retard</span>
                ) : (
                  <span className="badge status-confirmed">{s.balance ? 'À jour' : 'Soldé'}</span>
                )}
              </span>
              <span>
                <b>{euros(s.balance)}</b>
                <small>sur {euros(s.total)}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          </div>
        )
      })}
      {visible.length > limit && (
        <button className="btn light sm" onClick={() => more(limit + 40)}>
          Afficher plus
        </button>
      )}
      {!!entries.length && entries.length === dialog.length && (
        <StatementDialog entries={entries} onClose={() => open([])} onSelect={onSelect} />
      )}
    </div>
  )
}
