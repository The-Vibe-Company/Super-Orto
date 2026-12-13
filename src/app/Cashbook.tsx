import { useState, type FormEvent } from 'react'
import { Check, ChevronLeft, ChevronRight, Download, FileText, LockKeyhole, Unlock } from 'lucide-react'
import { toast } from 'sonner'
import {
  euros,
  moneyInput,
  net,
  parseMoney,
  paymentMethods,
  paymentNumber,
  bundleNumber,
  quoteNumber,
  type Ledger,
  type Payment,
} from '../../shared/finance'
import { at, formatDay, today } from '../../shared/dates'
import { patientName, reference } from '../../shared/models'
import { Confirm, ErrorBox, Modal } from '../components/Controls'
import { useAction, useWorkspace, useWrite } from './context'
import { csv } from '../lib/csv'
import { download } from '../lib/download'
import { downloadReport } from './Reports'

function closeTotals(entries: Payment[]) {
  const cash = net(entries.filter((p) => p.method === 'Espèces'))
  return { expected: net(entries), cash, count: entries.length }
}
function CloseDay({
  date,
  entries,
  onClose,
}: {
  date: string
  entries: Payment[]
  onClose: () => void
}) {
  const [values] = useState(() => closeTotals(entries))
  const [amount, setAmount] = useState('')
  const { run, error, busy } = useAction()
  const write = useWrite()
  const cashCount = amount ? parseMoney(amount) : null
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const note = new FormData(e.currentTarget).get('note')
    void run(async () => {
      if (cashCount !== null && !Number.isSafeInteger(cashCount))
        throw new Error('Montant d’espèces incorrect.')
      await write('/cash/close', 'POST', {
        day: date,
        expected: values.expected,
        count: values.count,
        note,
        cashCount,
      })
      onClose()
      toast.success('Caisse du ' + formatDay(date) + ' clôturée')
    })
  }
  return (
    <Modal title="Clôturer la journée" icon={LockKeyhole} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <p className="hint">
          {formatDay(date)} · {values.count} écriture(s) · Net de {euros(values.expected)}, dont{' '}
          {euros(values.cash)} en espèces.
        </p>
        <label className="field">
          Espèces comptées hors fond de caisse (€)
          <input
            data-focus
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Facultatif"
          />
        </label>
        {cashCount !== null && Number.isFinite(cashCount) && (
          <p className={cashCount === values.cash ? 'hint' : 'warning-line'}>
            Écart · {euros(cashCount - values.cash)}
          </p>
        )}
        <label className="field">
          Commentaire
          <textarea name="note" maxLength={500} />
        </label>
        <p className="warning-line">
          La clôture bloque la saisie des règlements à cette date. Le responsable pourra rouvrir cette
          journée d’essai.
        </p>
        <ErrorBox error={error} />
        <button className="btn" disabled={busy}>
          <Check size={17} />
          Confirmer la clôture
        </button>
      </form>
    </Modal>
  )
}
export function Cashbook({ ledger, onSelect }: { ledger: Ledger; onSelect: (id: string) => void }) {
  const {
    clinic,
    identity: { user },
    patients,
  } = useWorkspace()
  const [date, setDate] = useState(today)
  const [dialog, setDialog] = useState('')
  const entries = ledger.payments.filter((r) => r.date === date)
  const closure = ledger.closures.find((c) => c.day === date)
  const { expected, cash, count } = closeTotals(entries)
  const write = useWrite()
  const { run, busy, error } = useAction()
  const admin = clinic.role === 'owner'
  const change = (delta: number) => setDate(at(date).plus({ days: delta }).toISODate()!)
  const methodTotals = paymentMethods.map((method) => ({
    method,
    amount: net(entries.filter((r) => r.method === method)),
  }))
  const people = new Map(patients.map((p) => [p.id, p]))
  const quotes = new Map(ledger.quotes.map((q) => [q.id, q]))
  const filename = 'super-orto-caisse-' + date
  const lines = entries.map((r) => {
    const p = people.get(r.patientId),
      q = quotes.get(r.quoteId)
    return {
      entry: paymentNumber(r.number),
      quote: q ? quoteNumber(q.number) : '',
      person: p ? patientName(p) : 'Patient',
      record: p ? reference(p.number) : '',
      r,
    }
  })
  function exportFile() {
    const table = [
      [
        'Date',
        'Écriture',
        'Devis',
        'Patient',
        'Dossier',
        'Mode',
        'Payeur',
        'Montant EUR',
        'Auteur',
        'Note de saisie',
        'Groupe',
      ],
      ...lines.map(({ entry, quote, person, record, r }) => [
        formatDay(date),
        entry,
        quote,
        person,
        record,
        r.method,
        r.payer,
        moneyInput(r.amount),
        r.author || '',
        r.memo,
        r.bundleId ? bundleNumber(r.bundleId) : '',
      ]),
    ]
    download(csv(table), 'text/csv;charset=utf-8', filename + '.csv')
  }
  function print() {
    return run(() =>
      downloadReport(
        {
          title: 'Journal de caisse',
          subtitle: formatDay(date) + ' · ' + (closure ? 'Clôturé' : 'Journée ouverte'),
          date,
          clinic,
          author: user.name,
          blocks: [
            { text: count + ' écriture(s) · Net de ' + euros(expected), highlight: true },
            {
              heading: 'Modes de règlement',
              columns: ['Mode', 'Montant'],
              rows: methodTotals.map((m) => [m.method, euros(m.amount)]),
            },
            {
              heading: 'Écritures',
              columns: ['N°', 'Devis', 'Dossier', 'Mode', 'Montant'],
              rows: lines.map(({ entry, quote, record, r }) => [
                entry,
                quote,
                record,
                r.method,
                euros(r.amount),
              ]),
            },
            ...(closure
              ? [
                  {
                    heading: 'Clôture',
                    text: [
                      closure.author,
                      formatDay(closure.createdAt, 'dd/LL/yyyy HH:mm'),
                      closure.cashCount === null
                        ? ''
                        : 'Écart espèces ' + euros(closure.cashCount - cash),
                      closure.note,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  },
                ]
              : []),
          ],
          notice: 'Simulation de caisse · Sans valeur comptable',
        },
        filename,
      ),
    )
  }
  return (
    <>
      <div className="cash-day">
        <div className="button-row">
          <button className="icon-btn" aria-label="Jour précédent" onClick={() => change(-1)}>
            <ChevronLeft size={17} />
          </button>
          <input
            type="date"
            aria-label="Journée de caisse"
            min="1900-01-01"
            max={today()}
            value={date}
            onChange={(e) => {
              if (e.target.value && e.target.value <= today()) setDate(e.target.value)
            }}
          />
          <button
            className="icon-btn"
            disabled={date >= today()}
            aria-label="Jour suivant"
            onClick={() => change(1)}
          >
            <ChevronRight size={17} />
          </button>
          <button className="link" onClick={() => setDate(today())}>
            Aujourd’hui
          </button>
        </div>
        {admin && (
          <div className="button-row">
            <button className="btn light sm" onClick={exportFile}>
              <Download size={15} />
              CSV
            </button>
            <button className="btn light sm" disabled={busy} onClick={print}>
              <FileText size={15} />
              PDF
            </button>
            <button className="btn sm" onClick={() => setDialog(closure ? 'reopen' : 'close')}>
              {closure ? <Unlock size={15} /> : <LockKeyhole size={15} />}
              {closure ? 'Rouvrir' : 'Clôturer'}
            </button>
          </div>
        )}
      </div>
      <div className="cash-totals">
        {methodTotals.map((m) => (
          <div key={m.method}>
            {m.method}
            <b>{euros(m.amount)}</b>
          </div>
        ))}
      </div>
      <div className="quote-sum">
        <span>
          {count} écriture{count === 1 ? '' : 's'} · {closure ? 'Clôturé' : 'Ouvert'}
        </span>
        <b>Net · {euros(expected)}</b>
      </div>
      {closure && (
        <div className="hint close-info">
          Clôture par {closure.author || 'Compte supprimé'} le{' '}
          {formatDay(closure.createdAt, 'dd/LL/yyyy à HH:mm')}.{' '}
          {closure.cashCount !== null && (
            <>
              Espèces comptées · {euros(closure.cashCount)}. Écart · {euros(closure.cashCount - cash)}.
            </>
          )}{' '}
          {closure.note}
        </div>
      )}
      <ErrorBox error={error} />
      {!lines.length ? (
        <p className="hint">Aucune écriture sur cette journée.</p>
      ) : (
        lines.map(({ entry, quote, person, r }) => (
          <button key={r.id} className="amount-line cash-entry" onClick={() => onSelect(r.quoteId)}>
            <span>
              {person}
              <small>
                {entry} · {quote} · {r.method} · {r.payer}
                {r.bundleId ? ' · ' + bundleNumber(r.bundleId) : ''}
              </small>
            </span>
            <b className={r.amount < 0 ? 'late' : ''}>{euros(r.amount)}</b>
            <ChevronRight size={16} />
          </button>
        ))
      )}
      {dialog === 'close' && <CloseDay date={date} entries={entries} onClose={() => setDialog('')} />}
      {dialog === 'reopen' && closure && (
        <Confirm
          title="Rouvrir la journée ?"
          label="Rouvrir"
          onClose={() => setDialog('')}
          onConfirm={async () => {
            await write('/cash/' + closure.id + '/reopen', 'POST')
            toast.success('Journée rouverte')
          }}
        >
          La caisse du {formatDay(date)} acceptera de nouvelles écritures. Cette intervention sera
          conservée dans le journal du cabinet.
        </Confirm>
      )}
    </>
  )
}
