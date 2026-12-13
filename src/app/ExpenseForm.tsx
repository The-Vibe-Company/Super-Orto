import { useRef, useState, type FormEvent } from 'react'
import { Check, CircleOff, Download, FileUp, Paperclip, Pencil, ReceiptText, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { at, formatDay, today } from '../../shared/dates'
import { expenseCategories, expenseStatus, type Expense } from '../../shared/expenses'
import { euros, moneyInput, parseMoney, paymentMethods } from '../../shared/finance'
import { sizeLabel, uploadSize } from '../../shared/media'
import { api } from '../lib/api'
import { Modal, ErrorBox, Confirm } from '../components/Controls'
import { useAction, useWorkspace, useWrite } from './context'
import { useInventory } from './Inventory'
import { useLab } from './Lab'

function PaymentFields() {
  return (
    <>
      <label className="field">
        Payée le
        <input
          type="date"
          name="paidOn"
          required
          min="1900-01-01"
          max={today()}
          defaultValue={today()}
        />
      </label>
      <label className="field">
        Mode de paiement
        <select name="method" defaultValue="Virement">
          {paymentMethods.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
    </>
  )
}
type Props = { expenses: Expense[]; onClose: () => void }
export function ExpenseForm({
  expenses,
  expense: e,
  onClose,
  onSelect,
}: { expense?: Expense; onSelect: (id: string) => void } & Props) {
  const write = useWrite()
  const stock = useInventory()
  const { orders } = useLab()
  const suppliers = [
    ...new Set(
      [...expenses, ...orders, ...(stock.data?.supplies || [])]
        .map((item) => item.supplier)
        .filter(Boolean),
    ),
  ].sort()
  const [recurring, repeat] = useState(false)
  const [paid, setPaid] = useState(false)
  const [due, setDue] = useState(e?.dueOn || today())
  const [period, choosePeriod] = useState(1)
  const [count, setCount] = useState('3')
  const [amount, price] = useState(e ? moneyInput(e.amount) : '')
  const { run, error, busy } = useAction()
  const members = Number(count)
  const cents = parseMoney(amount)
  const last =
    due && members >= 2 && members <= 36
      ? at(due)
          .plus({ months: period * (members - 1) })
          .toISODate()!
      : ''
  function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const f = Object.fromEntries(new FormData(ev.currentTarget))
    void run(async () => {
      if (!Number.isInteger(cents) || cents <= 0 || cents > 100_000_000)
        throw new Error('Saisissez un montant valide, avec deux décimales au maximum.')
      const expense = {
        title: f.title,
        supplier: f.supplier,
        amount: cents,
        category: f.category,
        dueOn: due,
        memo: f.memo,
        reference: f.reference,
      }
      if (e) await write('/expenses/' + e.id, 'PATCH', { action: 'edit', version: e.version, expense })
      else {
        const created = await write<{ id: string }>('/expenses', 'POST', {
          expense,
          count: recurring ? members : 1,
          months: period,
          payment: paid ? { paidOn: f.paidOn, method: f.method } : null,
        })
        onSelect(created.id)
      }
      toast.success(e ? 'Dépense modifiée' : recurring ? 'Série de dépenses ajoutée' : 'Dépense ajoutée')
      onClose()
    })
  }
  return (
    <Modal
      title={e ? 'Modifier la dépense' : 'Nouvelle dépense'}
      icon={ReceiptText}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={onClose}>
            Fermer
          </button>
          <button form="expense-form" className="btn" disabled={busy}>
            <Check size={16} />
            Enregistrer la dépense
          </button>
        </>
      }
    >
      <form className="form-grid" id="expense-form" onSubmit={submit}>
        <label className="field">
          Fournisseur
          <input
            name="supplier"
            data-focus
            list="known-suppliers"
            required
            placeholder="Nom du fournisseur"
            maxLength={130}
            defaultValue={e?.supplier}
          />
        </label>
        <datalist id="known-suppliers">
          {suppliers.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </datalist>
        <label className="field">
          Catégorie
          <select name="category" defaultValue={e?.category}>
            {expenseCategories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="field full">
          Libellé de la dépense
          <input
            name="title"
            required
            placeholder="Ex. Fournitures du cabinet"
            maxLength={150}
            defaultValue={e?.title}
          />
        </label>
        <label className="field">
          Montant TTC (€)
          <input
            required
            inputMode="decimal"
            maxLength={14}
            placeholder="0,00"
            value={amount}
            onChange={(ev) => price(ev.target.value)}
          />
        </label>
        <label className="field">
          Date d’échéance
          <input
            type="date"
            required
            min="1900-01-01"
            max="2100-12-31"
            value={due}
            onChange={(ev) => setDue(ev.target.value)}
          />
        </label>
        <label className="field full">
          Référence (facultatif)
          <input name="reference" maxLength={80} defaultValue={e?.reference} />
        </label>
        {!e && (
          <>
            <label className="check-line full">
              <input type="checkbox" checked={recurring} onChange={(ev) => repeat(ev.target.checked)} />
              Répéter la dépense
            </label>
            {recurring && (
              <>
                <label className="field">
                  Fréquence
                  <select value={period} onChange={(ev) => choosePeriod(Number(ev.target.value))}>
                    <option value="1">Tous les mois</option>
                    <option value="3">Tous les trimestres</option>
                    <option value="12">Tous les ans</option>
                  </select>
                </label>
                <label className="field">
                  Nombre d’échéances
                  <input
                    type="number"
                    min="2"
                    max="36"
                    required
                    value={count}
                    onChange={(ev) => setCount(ev.target.value)}
                  />
                </label>
                {last && cents > 0 && (
                  <div className="expense-note full">
                    {members} × {euros(cents)} · total {euros(cents * members)} jusqu’au{' '}
                    {formatDay(last)}.
                  </div>
                )}
              </>
            )}
            <label className="check-line full">
              <input type="checkbox" checked={paid} onChange={(ev) => setPaid(ev.target.checked)} />
              {recurring ? 'Première échéance déjà payée' : 'Dépense déjà payée'}
            </label>
            {paid && <PaymentFields />}
          </>
        )}
        <label className="field full">
          Note interne (facultatif)
          <textarea name="memo" rows={2} maxLength={500} defaultValue={e?.memo} />
        </label>
        <p className="hint full">
          Vous pourrez joindre un justificatif à la dépense enregistrée. Aucun ordre de paiement ne sera
          envoyé.
        </p>
        {!!error && (
          <div className="full">
            <ErrorBox error={error} />
          </div>
        )}
      </form>
    </Modal>
  )
}

function ConfirmMovement({
  expense: e,
  voiding,
  onClose,
}: {
  expense: Expense
  voiding: boolean
  onClose: () => void
}) {
  const [original] = useState(e)
  const { busy, run, error } = useAction()
  const write = useWrite()
  function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const f = Object.fromEntries(new FormData(ev.currentTarget))
    void run(async () => {
      const version = original.version
      await write(
        '/expenses/' + original.id,
        'PATCH',
        voiding
          ? { action: 'void', version, reason: f.reason, following: !!f.following }
          : { action: 'pay', version, payment: { paidOn: f.paidOn, method: f.method } },
      )
      toast.success(voiding ? 'Dépense annulée' : 'Paiement enregistré')
      onClose()
    })
  }
  return (
    <Modal
      title={voiding ? 'Annuler la dépense ?' : 'Enregistrer le paiement'}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" onClick={onClose} disabled={busy}>
            Fermer
          </button>
          <button className={'btn' + (voiding ? ' danger' : '')} form="movement" disabled={busy}>
            {voiding ? 'Confirmer l’annulation' : 'Confirmer le paiement'}
          </button>
        </>
      }
    >
      <form className="form-grid" id="movement" onSubmit={submit}>
        <div className="expense-note full">
          <b>
            {original.supplier} · {euros(original.amount)}
          </b>
          <br />
          {original.title} · Échéance du {formatDay(original.dueOn)}
        </div>
        {voiding ? (
          <>
            <p className="warning-line full">
              Cette saisie sera exclue des totaux. Elle restera consultable avec le motif de l’annulation
              et son justificatif.
            </p>
            <label className="field full">
              Motif de l’annulation
              <textarea name="reason" maxLength={300} data-focus rows={3} required />
            </label>
            {original.sequence < original.total && (
              <label className="check-line full">
                <input type="checkbox" name="following" />
                Annuler aussi les échéances suivantes non payées de la série
              </label>
            )}
          </>
        ) : (
          <>
            <PaymentFields />
            <p className="hint full">
              Ce règlement est saisi manuellement pour le suivi des dépenses. La caisse des patients
              reste inchangée.
            </p>
          </>
        )}
        {!!error && (
          <div className="full">
            <ErrorBox error={error} />
          </div>
        )}
      </form>
    </Modal>
  )
}

export function ExpenseDetail({ current: e, expenses, onClose }: { current: Expense } & Props) {
  const { url, refresh } = useWorkspace()
  const write = useWrite()
  const { busy, error, run } = useAction()
  const file = useRef<HTMLInputElement>(null)
  const [action, edit] = useState<'file' | 'pay' | 'void' | 'remove' | ''>('')
  const [editor, setEditor] = useState<Expense>()
  const close = () => edit('')
  const path = '/expenses/' + e.id + '/file'
  function add(f: File) {
    void run(async () => {
      if (!f.size || f.size > uploadSize || !/[.](jpeg|jpg|webp|png|pdf)$/i.test(f.name))
        throw new Error('Choisissez une image ou un PDF de 8 Mo maximum.')
      await api(url + path + '?version=' + e.version, 'POST', undefined, { file: f, meta: {} })
      await refresh()
      toast.success('Justificatif enregistré')
    })
  }
  return (
    <Modal
      title="Détail de la dépense"
      icon={ReceiptText}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" onClick={onClose} disabled={busy}>
            Fermer
          </button>
          {!e.voidedAt && !e.paidOn && (
            <button className="btn" onClick={() => edit('pay')} disabled={busy}>
              <Check size={16} />
              Marquer comme payée
            </button>
          )}
        </>
      }
    >
      <div className="stack expense-detail">
        <div className="expense-note">
          <h3>{e.supplier}</h3>
          <span>
            {e.title} · {e.category}
          </span>
          <div>
            <b>{euros(e.amount)}</b>
            <span>{expenseStatus(e)}</span>
          </div>
        </div>
        <dl>
          <div>
            <dt>Échéance</dt>
            <dd>{formatDay(e.dueOn)}</dd>
          </div>
          {e.paidOn && (
            <div>
              <dt>Règlement</dt>
              <dd>
                {formatDay(e.paidOn)} · {e.method}
              </dd>
            </div>
          )}
          {e.reference && (
            <div>
              <dt>Référence</dt>
              <dd>{e.reference}</dd>
            </div>
          )}
          {e.series && (
            <div>
              <dt>Série</dt>
              <dd>
                {e.sequence} / {e.total}
              </dd>
            </div>
          )}
          {e.author && (
            <div>
              <dt>Saisie par</dt>
              <dd>{e.author}</dd>
            </div>
          )}
          {e.memo && (
            <div>
              <dt>Note</dt>
              <dd>{e.memo}</dd>
            </div>
          )}
        </dl>
        {e.voidedAt && (
          <p className="warning-line">
            Annulation du {formatDay(e.voidedAt)} · {e.reason}
          </p>
        )}
        <div className="expense-file">
          <h3>
            <Paperclip size={16} />
            Justificatif
          </h3>
          {e.size > 0 ? (
            <div className="button-row">
              <a className="btn sm light" href={'/api' + url + path} download>
                <Download size={16} />
                Télécharger · {sizeLabel(e.size)}
              </a>
              {!e.voidedAt && (
                <button
                  className="icon-btn danger-link"
                  aria-label="Retirer le justificatif"
                  onClick={() => edit('remove')}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          ) : e.voidedAt ? (
            <p className="hint">Aucune pièce jointe</p>
          ) : (
            <>
              <input
                ref={file}
                aria-label="Justificatif fictif"
                type="file"
                hidden
                accept=".jpg,.jpeg,.png,.pdf,.webp"
                onChange={(ev) => {
                  const f = ev.target.files?.[0]
                  ev.target.value = ''
                  if (f) add(f)
                }}
              />
              <button className="btn sm light" disabled={busy} onClick={() => file.current?.click()}>
                <FileUp size={16} />
                {busy ? 'Ajout en cours…' : 'Joindre un justificatif'}
              </button>
              <p className="hint">Image ou PDF fictif de 8 Mo maximum.</p>
            </>
          )}
          <ErrorBox error={error} />
        </div>
        {!e.voidedAt && (
          <div className="button-row">
            {!e.paidOn && (
              <button className="btn light sm" disabled={busy} onClick={() => setEditor(e)}>
                <Pencil size={14} />
                Modifier
              </button>
            )}
            <button className="btn light sm danger-link" disabled={busy} onClick={() => edit('void')}>
              <CircleOff size={15} />
              Annuler la dépense
            </button>
          </div>
        )}
        {action === 'remove' && (
          <Confirm
            title="Retirer le justificatif ?"
            label="Supprimer"
            danger
            onClose={close}
            onConfirm={() => write(path, 'DELETE', { version: e.version })}
          >
            La pièce jointe sera supprimée définitivement. La dépense sera conservée.
          </Confirm>
        )}
        {editor && (
          <ExpenseForm
            expense={editor}
            expenses={expenses}
            onSelect={() => {}}
            onClose={() => setEditor(undefined)}
          />
        )}
        {(action === 'pay' || action === 'void') && (
          <ConfirmMovement expense={e} voiding={action === 'void'} onClose={close} />
        )}
      </div>
    </Modal>
  )
}
