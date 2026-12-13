import { useState, type FormEvent } from 'react'
import { ArrowDownNarrowWide, Check, CheckCircle2, FileText, HandCoins } from 'lucide-react'
import {
  bundleNumber,
  euros,
  moneyInput,
  parseMoney,
  payers,
  paymentMethods,
  groupPaymentSchema,
  paymentNumber,
  quoteNumber,
  type GroupPayment,
} from '../../shared/finance'
import { today, formatDay } from '../../shared/dates'
import { consolidate, oldestFirst, type Statement } from '../../shared/statements'
import { patientName, reference } from '../../shared/models'
import { ErrorBox, Modal } from '../components/Controls'
import { useAction, useWorkspace, useWrite } from './context'
import { downloadReport } from './Reports'

type Result = { bundleId: string; receipts: { quoteId: string; number: number; amount: number }[] }
function inputs(amounts: Record<string, number>) {
  return Object.fromEntries(Object.entries(amounts).map(([id, amount]) => [id, moneyInput(amount)]))
}
export function SplitPayment({ entries, onClose }: { entries: Statement[]; onClose: () => void }) {
  const { clinic, identity } = useWorkspace()
  const { busy, error, setError, run } = useAction()
  const write = useWrite()
  const [previous] = useState(entries)
  const people = new Map(previous.map((s) => [s.patient.id, s.patient]))
  const [balances] = useState(() =>
    consolidate(
      previous
        .filter((s) => !s.patient.archivedAt)
        .flatMap((s) => s.lines)
        .filter((l) => l.balance > 0),
    ),
  )
  const [date, setDate] = useState(today)
  const [money, setMoney] = useState(() => moneyInput(balances.due || balances.balance))
  const [assigned, allocate] = useState(() =>
    inputs(oldestFirst(balances.lines, balances.due || balances.balance)),
  )
  const [done, setDone] = useState<{ result: Result; input: GroupPayment }>()
  const amount = parseMoney(money)
  const parts = balances.lines.map(({ quote: q }) => ({
    quoteId: q.id,
    version: q.version,
    amount: assigned[q.id]?.trim() ? parseMoney(assigned[q.id]) : 0,
  }))
  const allocated = parts.reduce((sum, p) => sum + p.amount, 0)
  const invalid = parts.some(
    (p, i) => !Number.isSafeInteger(p.amount) || p.amount > balances.lines[i].balance || p.amount < 0,
  )
  const delta = amount - allocated
  function distribute(n: number) {
    setMoney(moneyInput(n))
    allocate(inputs(oldestFirst(balances.lines, n)))
    setError('')
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const data = groupPaymentSchema.safeParse({
      amount,
      parts: parts.filter((p) => p.amount > 0),
      date,
      method: form.get('method'),
      payer: form.get('payer'),
    })
    if (!data.success || invalid || delta !== 0) {
      setError('Vérifiez la date, le montant et la répartition sur les devis.')
      return
    }
    void run(async () => {
      const result = await write<Result>('/cash/split', 'POST', data.data)
      setDone({ result, input: data.data })
    })
  }
  if (done) {
    const { result, input } = done
    const code = bundleNumber(result.bundleId)
    const rows = result.receipts.map((r) => {
      const q = balances.lines.find((l) => l.quote.id === r.quoteId)!.quote
      const p = people.get(q.patientId)!
      return [
        reference(p.number),
        patientName(p),
        quoteNumber(q.number),
        paymentNumber(r.number),
        euros(r.amount),
      ]
    })
    function pdf() {
      void run(() =>
        downloadReport(
          {
            title: 'Règlement groupé ' + code,
            subtitle: formatDay(input.date) + ' · ' + input.method + ' · ' + input.payer,
            clinic,
            author: identity.user.name,
            blocks: [
              { text: 'Montant total · ' + euros(input.amount), highlight: true },
              {
                heading: 'Détail du versement',
                columns: ['Dossier', 'Patient', 'Devis', 'Écriture', 'Montant'],
                widths: [1, 1.8, 1, 1, 1.2],
                rows,
              },
              {
                text: 'Saisie manuelle de démonstration. Ce document ne vaut pas justificatif de paiement.',
              },
            ],
          },
          'super-orto-' + code,
        ),
      )
    }
    return (
      <Modal
        title="Règlement enregistré"
        icon={CheckCircle2}
        onClose={onClose}
        footer={
          <>
            <button className="btn light" onClick={onClose}>
              Terminer
            </button>
            <button className="btn" disabled={busy} onClick={pdf}>
              <FileText size={16} />
              Récapitulatif PDF
            </button>
          </>
        }
      >
        <div className="stack">
          <h3>
            {euros(input.amount)} · {code}
          </h3>
          {rows.map((r) => (
            <div key={r[3]} className="amount-line">
              <span>
                {r[1]}
                <small>
                  {r[3]} · {r[2]}
                </small>
              </span>
              <b>{r[4]}</b>
            </div>
          ))}
          <p className="hint">
            Les écritures sont liées dans la caisse. Une correction se fait depuis le devis concerné.
          </p>
          <ErrorBox error={error} />
        </div>
      </Modal>
    )
  }
  return (
    <Modal
      title="Répartir un règlement"
      icon={HandCoins}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" disabled={busy} onClick={onClose}>
            Retour
          </button>
          <button
            className="btn"
            form="split-payment"
            type="submit"
            disabled={busy || invalid || delta !== 0 || !(amount > 0)}
          >
            <Check size={16} />
            Enregistrer la répartition
          </button>
        </>
      }
    >
      <form id="split-payment" className="form-grid" onSubmit={submit}>
        <label className="field">
          Total reçu (€)
          <input
            data-focus
            inputMode="decimal"
            value={money}
            onChange={(e) => setMoney(e.target.value)}
            required
          />
        </label>
        <label className="field">
          Date du règlement
          <input
            type="date"
            min="1900-01-01"
            max={today()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </label>
        <label className="field">
          Mode de règlement
          <select name="method">
            {paymentMethods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Payeur
          <select name="payer">
            {payers.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <div className="button-row full">
          <button
            className="btn sm light"
            disabled={!Number.isSafeInteger(amount) || amount <= 0}
            type="button"
            onClick={() => distribute(amount)}
          >
            <ArrowDownNarrowWide size={15} />
            Par ancienneté
          </button>
          <button
            className="btn sm light"
            disabled={!balances.due}
            type="button"
            onClick={() => distribute(balances.due)}
          >
            Montant dû
          </button>
          <button className="btn sm light" type="button" onClick={() => distribute(balances.balance)}>
            Tout solder
          </button>
        </div>
        <section className="split-lines full">
          {balances.lines.map(({ quote: q, balance, due }, i) => {
            const p = people.get(q.patientId)!
            return (
              <label className="split-line" key={q.id}>
                <span>
                  {patientName(p)} · {quoteNumber(q.number)}
                  <small>
                    {q.title} · {euros(due)} dus · Solde {euros(balance)}
                  </small>
                  {q.date > date && parts[i].amount > 0 && (
                    <small className="late">Devis daté du {formatDay(q.date)}</small>
                  )}
                </span>
                <input
                  aria-label={'Part ' + quoteNumber(q.number) + ' en euros'}
                  inputMode="decimal"
                  placeholder="0,00"
                  value={assigned[q.id] ?? ''}
                  aria-invalid={!Number.isSafeInteger(parts[i].amount) || parts[i].amount > balance}
                  onChange={(e) => allocate({ ...assigned, [q.id]: e.target.value })}
                />
              </label>
            )
          })}
        </section>
        {invalid || !Number.isSafeInteger(amount) || amount <= 0 ? (
          <p className="warning-line full">Vérifiez les montants et le solde de chaque devis.</p>
        ) : delta !== 0 ? (
          <p className="warning-line full">
            {delta > 0 ? 'Reste à répartir' : 'En trop'} · {euros(Math.abs(delta))}
          </p>
        ) : (
          <div className="full split-check">
            <Check size={17} /> {euros(amount)} répartis sur {parts.filter((p) => p.amount > 0).length}{' '}
            devis
          </div>
        )}
        <p className="full hint">
          Vérifiez chaque montant avant validation. La répartition par ancienneté privilégie les
          premières échéances ouvertes. Les dossiers archivés sont exclus. Aucun débit bancaire.
        </p>
        {error && (
          <div className="full">
            <ErrorBox error={error} />
          </div>
        )}
      </form>
    </Modal>
  )
}
