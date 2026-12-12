import { useState, type FormEvent } from 'react'
import { Banknote, Check, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  euros,
  moneyInput,
  parseMoney,
  payers,
  paymentMethods,
  quoteNumber,
  paymentNumber,
  type AccountLine,
  type Payment,
} from '../../shared/finance'
import { today } from '../../shared/dates'
import { Modal, ErrorBox } from '../components/Controls'
import { useAction, useWrite } from './context'

export function PaymentForm({
  line,
  payment,
  onClose,
}: {
  line: AccountLine
  payment?: Payment
  onClose: () => void
}) {
  const [original] = useState(line)
  const { quote: q, balance, due, next } = original
  const { busy, run, error, setError } = useAction()
  const write = useWrite()
  const [amount, setAmount] = useState(moneyInput(due || next?.left || balance))
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { date, method, payer, memo } = Object.fromEntries(new FormData(e.currentTarget))
    const value = parseMoney(amount)
    if (!payment && (!(value > 0) || value > balance)) {
      setError('Saisissez un montant positif qui ne dépasse pas le solde.')
      return
    }
    void run(async () => {
      const path = '/quotes/' + q.id + '/payments'
      if (payment)
        await write(path + '/' + payment.id + '/reverse', 'POST', { version: q.version, reason: memo })
      else await write(path, 'POST', { version: q.version, amount: value, date, method, payer, memo })
      toast.success(payment ? 'Écriture de correction enregistrée' : 'Règlement enregistré')
      onClose()
    })
  }
  return (
    <Modal
      title={payment ? 'Corriger un règlement' : 'Enregistrer un règlement'}
      icon={payment ? Undo2 : Banknote}
      onClose={onClose}
    >
      <form className="form-grid" onSubmit={submit}>
        <div className="full">
          <b>
            {quoteNumber(q.number)} · {q.title}
          </b>
          <p className="hint">Solde du devis · {euros(balance)}</p>
        </div>
        {payment ? (
          <p className="warning-line full">
            Une écriture de {euros(-payment.amount)} sera ajoutée aujourd’hui pour compenser{' '}
            {paymentNumber(payment.number)}. Le règlement initial reste au journal. Aucun remboursement
            bancaire n’est effectué.
          </p>
        ) : (
          <>
            <label className="field">
              Montant (€)
              <input
                data-focus
                required
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <label className="field">
              Date du règlement
              <input
                type="date"
                name="date"
                required
                min={q.date}
                max={today()}
                defaultValue={today()}
              />
            </label>
            <div className="full button-row money-choices">
              {next && (
                <button
                  type="button"
                  className="btn light sm"
                  onClick={() => setAmount(moneyInput(next.left))}
                >
                  Échéance · {euros(next.left)}
                </button>
              )}
              <button
                type="button"
                className="btn light sm"
                onClick={() => setAmount(moneyInput(balance))}
              >
                Solde · {euros(balance)}
              </button>
            </div>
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
                {payers.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
          </>
        )}
        <label className="field full">
          {payment ? 'Motif de la correction' : 'Note interne'}
          <textarea
            required={!!payment}
            name="memo"
            maxLength={300}
            placeholder={payment ? 'Préciser l’erreur de saisie' : 'Facultatif · aucun numéro de carte'}
          />
        </label>
        {!payment && (
          <p className="hint full">
            Saisie manuelle uniquement. Le montant est imputé aux échéances les plus anciennes. Aucun
            prélèvement n’est effectué.
          </p>
        )}
        <div className="full">
          <ErrorBox error={error} />
        </div>
        <button className={'btn full' + (payment ? ' danger' : '')} disabled={busy}>
          <Check size={16} />
          {payment ? 'Compenser ce règlement' : 'Valider le règlement'}
        </button>
      </form>
    </Modal>
  )
}
