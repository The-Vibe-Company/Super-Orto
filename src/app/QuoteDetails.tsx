import { BillFlow, QuoteBills } from './Billing'
import { addAmounts, type Bill } from '../../shared/billing'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Banknote, ChevronRight, Copy, Download, FileText, Pencil, Receipt, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  euros,
  paymentNumber,
  bundleNumber,
  quoteNumber,
  quoteStates,
  quoteTransitions,
  type AccountLine,
  type Payment,
  type Quote,
  type QuoteState,
} from '../../shared/finance'
import { formatDay, today } from '../../shared/dates'
import { patientName, reference, type PatientSummary } from '../../shared/models'
import type { ReportBlock } from '../lib/report'
import { Avatar, Confirm, ErrorBox, Modal } from '../components/Controls'
import { useAction, useWorkspace, useWrite, useResource } from './context'
import { downloadReport } from './Reports'
import { QuoteForm } from './QuoteForm'
import { PaymentForm } from './PaymentForm'

const names: Record<QuoteState, string> = {
  draft: 'Brouillon',
  sent: 'Marquer comme remis',
  accepted: 'Marquer comme accepté',
  declined: 'Marquer comme refusé',
  cancelled: 'Annuler le devis',
}
export function QuoteBadge({ line }: { line: AccountLine }) {
  const state = line.quote.status
  if (state === 'accepted' && !line.balance) return <span className="badge status-confirmed">Soldé</span>
  if (state === 'accepted' && line.late) return <span className="badge status-missed">En retard</span>
  return <span className={'badge q-' + state}>{quoteStates[state]}</span>
}
function identity(p: PatientSummary) {
  return patientName(p) + ' · ' + reference(p.number)
}
function statusLabel(d: AccountLine['schedule'][number], state: QuoteState) {
  if (state !== 'accepted') return 'Prévu'
  if (!d.left) return 'Réglé'
  if (d.date < today()) return 'En retard'
  if (d.paid) return 'Partiel'
  return d.date === today() ? 'Échu' : 'À venir'
}
export function QuoteDetails({
  line,
  person: p,
  onClose,
  onSelect,
}: {
  line: AccountLine
  person: PatientSummary
  onClose: () => void
  onSelect: (id: string) => void
}) {
  const {
    clinic,
    identity: { user },
  } = useWorkspace()
  const { run, busy, error } = useAction()
  const write = useWrite()
  const [dialog, setDialog] = useState<'edit' | 'copy' | 'pay' | ''>('')
  const [reverse, setReverse] = useState<Payment>()
  const [status, setStatus] = useState<{ target: QuoteState; version: number }>()
  const { quote: q, total, paid, balance, late, schedule, payments } = line
  const allowed = clinic.role !== 'assistant' && !p.archivedAt
  const accepted = q.status === 'accepted'
  const docs = useResource<Bill[]>('/bills?quote=' + q.id, accepted || q.status === 'cancelled')
  const [piece, viewPiece] = useState<string>()
  const billed = addAmounts(docs.data || [])
  const no = quoteNumber(q.number)
  const compensated = new Set(payments.map((p) => p.reversalOf))
  function exportFile(payment?: Payment) {
    const number = payment ? paymentNumber(payment.number) : no
    const blocks: ReportBlock[] = payment
      ? [
          {
            heading: no + ' · ' + q.title,
            text:
              'Versement du ' +
              formatDay(payment.date) +
              ' · ' +
              payment.payer +
              (payment.bundleId ? ' · ' + bundleNumber(payment.bundleId) : ''),
          },
          { text: payment.method + ' · ' + euros(payment.amount), highlight: true },
          {
            text: 'Écriture manuelle enregistrée dans le cabinet de démonstration. Ce document ne vaut pas justificatif de paiement.',
          },
        ]
      : [
          { text: q.title + ' · ' + quoteStates[q.status], highlight: true },
          {
            heading: 'Prestations',
            columns: ['Désignation', 'Quantité', 'Prix unitaire', 'Montant'],
            widths: [3, 1, 1.3, 1.6],
            rows: q.items.map((i) => [i.label, String(i.qty), euros(i.price), euros(i.qty * i.price)]),
          },
          { text: 'Total des prestations · ' + euros(total), highlight: true },
          {
            heading: 'Échéancier',
            columns: ['Date', 'Versement prévu', 'Déjà réglé', 'Reste'],
            rows: schedule.map((d) => [
              formatDay(d.date),
              euros(d.amount),
              euros(d.paid),
              euros(d.left),
            ]),
          },
          ...(q.comment ? [{ heading: 'Précisions', text: q.comment }] : []),
          {
            text: 'Exemple non contractuel. Ce document ne remplace ni un devis conventionnel, ni une facture, ni une feuille de soins.',
          },
        ]
    return run(() =>
      downloadReport(
        {
          title: (payment ? 'Reçu de démonstration ' : 'Devis ') + number,
          subtitle: identity(p),
          date: payment?.date || q.date,
          clinic,
          author: user.name,
          blocks,
        },
        'super-orto-' + number,
      ),
    )
  }
  function focus(newQuote: Quote) {
    onSelect(newQuote.id)
  }
  if (piece !== undefined) return <BillFlow quote={q} id={piece} onClose={() => viewPiece(undefined)} />
  if (dialog === 'copy' || dialog === 'edit')
    return (
      <QuoteForm
        patientId={p.id}
        quote={q}
        copy={dialog === 'copy'}
        onClose={() => setDialog('')}
        onSaved={focus}
      />
    )
  if (dialog === 'pay' || reverse)
    return (
      <PaymentForm
        line={line}
        payment={reverse}
        onClose={() => {
          setDialog('')
          setReverse(undefined)
        }}
      />
    )
  return (
    <Modal
      title={'Devis ' + no}
      wide
      icon={FileText}
      onClose={onClose}
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={() => exportFile()}>
            <Download size={16} />
            Devis PDF
          </button>
          {accepted && allowed && docs.data && billed < total && q.date <= today() && (
            <button className="btn light" type="button" onClick={() => viewPiece('')}>
              <Receipt size={16} />
              Facturer
            </button>
          )}
          {accepted && balance > 0 && !p.archivedAt && (
            <button className="btn" onClick={() => setDialog('pay')}>
              <Banknote size={16} />
              Règlement
            </button>
          )}
          {allowed && quoteTransitions[q.status].includes('accepted') && (
            <button
              className="btn"
              onClick={() => setStatus({ target: 'accepted', version: q.version })}
            >
              Marquer comme accepté
            </button>
          )}
        </>
      }
    >
      <div className="stack quote-details">
        <Link to={'/app/patients/' + p.id + '?onglet=finances'} onClick={onClose} className="person">
          <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={39} />
          <div>
            <b>{patientName(p)}</b>
            <small>{reference(p.number)} · Ouvrir le dossier</small>
          </div>
          <ChevronRight size={16} />
        </Link>
        <div className="quote-head">
          <div>
            <h3>{q.title}</h3>
            <span>{formatDay(q.date)}</span>
          </div>
          <QuoteBadge line={line} />
        </div>
        <div className="quote-values">
          <div>
            Total<b>{euros(total)}</b>
          </div>
          <div>
            Réglé<b>{euros(paid)}</b>
          </div>
          <div>
            {accepted ? 'Reste à payer' : 'Statut'}
            <b>{accepted ? euros(balance) : quoteStates[q.status]}</b>
          </div>
        </div>
        {!!late && <p className="warning-line">{euros(late)} en retard sur ce devis.</p>}
        <div>
          {q.items.map((item, i) => (
            <div className="amount-line" key={i}>
              <span>
                {item.label}
                <small>
                  {item.qty} × {euros(item.price)}
                </small>
              </span>
              <b>{euros(item.qty * item.price)}</b>
            </div>
          ))}
          {q.comment && <p className="hint quote-comment">{q.comment}</p>}
        </div>
        <div>
          <h3>Échéancier</h3>
          {schedule.map((d, i) => (
            <div className="amount-line" key={i}>
              <span>
                {formatDay(d.date)}
                {d.paid > 0 && d.left > 0 && <small>Déjà réglé · {euros(d.paid)}</small>}
              </span>
              <span
                className={
                  'badge ' +
                  (accepted
                    ? d.left === 0
                      ? 'status-confirmed'
                      : d.date < today()
                        ? 'status-missed'
                        : ''
                    : '')
                }
              >
                {statusLabel(d, q.status)}
              </span>
              <b>
                {euros(d.paid && d.left ? d.left : d.amount)}
                {d.paid > 0 && d.left > 0 && <small>restants</small>}
              </b>
            </div>
          ))}
        </div>
        {docs.data && !!docs.data.length && (
          <QuoteBills bills={docs.data} quote={q} onSelect={viewPiece} />
        )}
        <ErrorBox error={docs.error} />
        {!!payments.length && (
          <div>
            <h3>Journal des règlements</h3>
            {payments.map((r) => (
              <div key={r.id} className="amount-line">
                <span>
                  {paymentNumber(r.number)} ·{' '}
                  {r.reversalOf ? 'Correction' : compensated.has(r.id) ? 'Compensé' : r.method}
                  <small>
                    {formatDay(r.date)} · {r.payer} · {r.author || 'Compte supprimé'}
                  </small>
                  {r.bundleId && <small>Règlement groupé · {bundleNumber(r.bundleId)}</small>}
                  {!!r.memo && <small>{r.memo}</small>}
                </span>
                <b>{euros(r.amount)}</b>
                {!r.reversalOf && !compensated.has(r.id) && (
                  <div className="button-row">
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={busy}
                      aria-label={'Reçu PDF ' + paymentNumber(r.number)}
                      title="Reçu PDF"
                      onClick={() => exportFile(r)}
                    >
                      <Receipt size={17} />
                    </button>
                    {allowed && (
                      <button
                        type="button"
                        className="icon-btn danger-link"
                        aria-label={'Corriger ' + paymentNumber(r.number)}
                        title="Corriger cette écriture"
                        onClick={() => setReverse(r)}
                      >
                        <Undo2 size={16} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <ErrorBox error={error} />
        {allowed && (
          <div className="button-row">
            {q.status === 'draft' && (
              <button className="btn light sm" onClick={() => setDialog('edit')}>
                <Pencil size={15} />
                Modifier
              </button>
            )}
            <button className="btn light sm" onClick={() => setDialog('copy')}>
              <Copy size={15} />
              Dupliquer
            </button>
            {quoteTransitions[q.status]
              .filter((s) => s !== 'accepted' && !((paid || billed) && s === 'cancelled'))
              .map((s) => (
                <button
                  key={s}
                  onClick={() => setStatus({ target: s, version: q.version })}
                  className={'btn sm ' + (s === 'cancelled' ? 'plain danger-link' : 'light')}
                >
                  {names[s]}
                </button>
              ))}
          </div>
        )}
        <p className="hint">
          Suivi interne de démonstration. Les statuts sont saisis manuellement. Aucun envoi ni
          encaissement bancaire.
        </p>
      </div>
      {status && (
        <Confirm
          title={names[status.target] + ' ?'}
          label="Confirmer"
          danger={status.target === 'cancelled'}
          onClose={() => setStatus(undefined)}
          onConfirm={async () => {
            await write('/quotes/' + q.id, 'PATCH', { version: status.version, status: status.target })
            toast.success('Devis · ' + quoteStates[status.target])
          }}
        >
          Devis {no} · {euros(total)} pour {patientName(p)}.{' '}
          {status.target === 'accepted'
            ? 'L’échéancier deviendra actif et vous pourrez enregistrer les règlements.'
            : 'Le devis restera dans le dossier. Pour modifier ses lignes, vous pourrez le dupliquer.'}
        </Confirm>
      )}
    </Modal>
  )
}
