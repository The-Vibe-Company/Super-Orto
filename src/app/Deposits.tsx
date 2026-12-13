import { useState, type FormEvent } from 'react'
import {
  Banknote,
  Check,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  Download,
  FileText,
  Landmark,
  Plus,
  Search,
  Undo2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  depositLabels,
  depositNumber,
  readyToDeposit,
  type Deposit,
  type EntryGroup,
} from '../../shared/deposits'
import {
  bundleNumber,
  euros,
  moneyInput,
  net,
  parseMoney,
  paymentMethods,
  paymentNumber,
  type PaymentMethod,
  type Ledger,
} from '../../shared/finance'
import { formatDay, today } from '../../shared/dates'
import { patientName, plain, reference } from '../../shared/models'
import { csv } from '../../shared/tabular'
import { download } from '../lib/download'
import { downloadReport } from './Reports'
import { Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import '../styles/deposits.css'

function DepositForm({
  entries,
  initial,
  onClose,
  onSaved,
}: {
  entries: EntryGroup[]
  initial: PaymentMethod
  onClose: () => void
  onSaved: (d: Deposit) => void
}) {
  const { patients } = useWorkspace()
  const names = new Map(patients.map((p) => [p.id, patientName(p)]))
  const { error, busy, run, setError } = useAction()
  const write = useWrite()
  const [method, setMethod] = useState(initial)
  const [day, setDay] = useState(today)
  const [term, search] = useState('')
  const [pick, setPick] = useState<string[]>([])
  const eligible = entries.filter((e) => e.method === method && e.day <= day)
  const selected = eligible.filter((e) => pick.includes(e.id))
  const payments = selected.flatMap((e) => e.payments)
  const expected = net(payments)
  const label = (e: EntryGroup) =>
    e.payments[0].bundleId ? bundleNumber(e.id) : paymentNumber(e.payments[0].number)
  const namesOf = (e: EntryGroup) =>
    [...new Set(e.payments.map((p) => names.get(p.patientId) ?? 'Dossier'))].join(', ')
  const options = eligible.filter((e) =>
    plain(
      [
        label(e),
        namesOf(e),
        e.day,
        formatDay(e.day),
        moneyInput(e.amount),
        ...e.payments.map((p) => paymentNumber(p.number)),
      ].join(' '),
    ).includes(plain(term)),
  )
  const all = options.length > 0 && options.every((e) => pick.includes(e.id))
  function chooseAll() {
    const ids = new Set(options.map((e) => e.id))
    setPick(all ? pick.filter((id) => !ids.has(id)) : [...new Set([...pick, ...ids])])
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const ref = new FormData(e.currentTarget).get('reference')
    if (!payments.length || payments.length > 500 || selected.length !== pick.length) {
      setError('Vérifiez votre sélection. Une remise comporte de 1 à 500 écritures disponibles.')
      return
    }
    void run(async () => {
      const saved = await write<Deposit>('/deposits', 'POST', {
        day,
        method,
        reference: ref,
        expected,
        receipts: payments.map((p) => p.id),
      })
      toast.success('Remise ' + depositNumber(saved.number) + ' créée')
      onSaved(saved)
    })
  }
  return (
    <Modal
      title="Préparer une remise"
      icon={Landmark}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <span className="deposit-net">
            {selected.length} règlement{selected.length > 1 ? 's' : ''} · {euros(expected)}
          </span>
          <button
            type="submit"
            form="deposit-create"
            disabled={busy || !selected.length || payments.length > 500}
            className="btn"
          >
            <Check size={16} />
            Créer la remise
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit} id="deposit-create">
        <label className="field">
          Mode de règlement
          <select
            value={method}
            onChange={(e) => {
              setPick([])
              setMethod(e.target.value as PaymentMethod)
            }}
          >
            {paymentMethods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Date de remise
          <input
            type="date"
            min="1900-01-01"
            max={today()}
            value={day}
            onChange={(e) => {
              setPick([])
              setDay(e.target.value)
            }}
            required
          />
        </label>
        <label className="field full">
          Référence interne
          <input maxLength={100} name="reference" placeholder="Facultatif · aucun numéro de compte" />
        </label>
        <label className="search-field full">
          <Search size={16} />
          <input
            aria-label="Rechercher un règlement"
            type="search"
            value={term}
            onChange={(e) => search(e.target.value)}
            placeholder="Patient, écriture, date ou montant…"
          />
        </label>
        <section className="full deposit-select">
          {options.length > 0 ? (
            <button type="button" className="link" onClick={chooseAll}>
              {all ? 'Désélectionner la liste' : 'Sélectionner la liste'} ({options.length})
            </button>
          ) : (
            <p className="hint">Aucun règlement disponible pour ces critères.</p>
          )}
          {options.map((e) => (
            <label key={e.id}>
              <input
                type="checkbox"
                checked={pick.includes(e.id)}
                onChange={() =>
                  setPick(pick.includes(e.id) ? pick.filter((id) => id !== e.id) : [...pick, e.id])
                }
              />
              <span>
                {namesOf(e)}
                <small>
                  {formatDay(e.day)} · {label(e)}
                  {e.payments.length > 1 ? ' · ' + e.payments.length + ' écritures' : ''}
                </small>
              </span>
              <b>{euros(e.amount)}</b>
            </label>
          ))}
        </section>
        {payments.length > 500 && (
          <p className="warning-line full">Limitez la remise à 500 écritures.</p>
        )}
        <p className="hint full">
          Les versements groupés restent ensemble. Les règlements compensés ou déjà affectés sont exclus.
          Aucune opération bancaire ne sera lancée.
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

function InspectDeposit({
  record,
  ledger,
  onClose,
}: {
  record: Deposit
  ledger: Ledger
  onClose: () => void
}) {
  const { clinic, identity, patients } = useWorkspace()
  const names = new Map(patients.map((p) => [p.id, p]))
  const { run, error, busy } = useAction()
  const write = useWrite()
  const [step, change] = useState<'view' | 'check' | 'cancel' | 'reopen'>('view')
  const [editing, freeze] = useState(record)
  const [input, amount] = useState(moneyInput(record.amount ?? record.expected))
  const d = step === 'view' ? record : editing
  const key = depositNumber(d.number)
  const fn = 'super-orto-remise-' + key
  const entries = ledger.payments.filter((p) => d.receipts.includes(p.id))
  const items = entries.map((p) => [
    paymentNumber(p.number),
    formatDay(p.date),
    p.bundleId ? bundleNumber(p.bundleId) : '—',
    names.has(p.patientId) ? reference(names.get(p.patientId)!.number) : '—',
    euros(p.amount),
  ])
  const diff = parseMoney(input) - d.expected
  const label = depositLabels[d.status]
  function action(mode: typeof step) {
    freeze(record)
    amount(moneyInput(record.amount ?? record.expected))
    change(mode)
  }
  function pdf() {
    return run(() =>
      downloadReport(
        {
          title: 'Bordereau ' + key,
          subtitle: d.method + ' · ' + label,
          date: d.day,
          clinic,
          author: identity.user.name,
          blocks: [
            {
              text:
                euros(d.expected) +
                ' · ' +
                d.receipts.length +
                ' écriture(s)' +
                (d.reference ? ' · ' + d.reference : ''),
              highlight: true,
            },
            {
              columns: ['Écriture', 'Date', 'Groupe', 'Dossier', 'Montant'],
              widths: [1, 1.15, 1.37, 1, 1.15],
              rows: items,
            },
            ...(d.amount !== null
              ? [
                  {
                    heading: 'Rapprochement',
                    text:
                      formatDay(d.postedOn!) +
                      ' · Relevé ' +
                      euros(d.amount) +
                      ' · Écart ' +
                      euros(d.amount - d.expected) +
                      (d.note ? '\n' + d.note : ''),
                  },
                ]
              : []),
            ...(d.cancellation ? [{ heading: 'Annulation', text: d.cancellation }] : []),
          ],
          notice: 'Remise fictive · Aucun ordre bancaire',
        },
        fn,
      ),
    )
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    void run(async () => {
      const data =
        step === 'cancel'
          ? { action: 'cancel', reason: values.reason }
          : { action: 'match', amount: parseMoney(input), note: values.note, postedOn: values.postedOn }
      const saved = await write<Deposit>('/deposits/' + d.id, 'PATCH', { version: d.version, ...data })
      toast.success(depositLabels[saved.status])
      change('view')
    })
  }
  const check = step === 'check',
    cancel = step === 'cancel'
  return (
    <Modal
      title={'Remise ' + key}
      icon={Landmark}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        cancel || check ? (
          <>
            <button className="btn light" type="button" disabled={busy} onClick={() => change('view')}>
              Retour
            </button>
            <button
              type="submit"
              className={'btn' + (cancel ? ' danger' : '')}
              key="submit-deposit-review"
              form="deposit-review"
              disabled={busy || (check && !Number.isSafeInteger(diff))}
            >
              {cancel
                ? 'Confirmer l’annulation'
                : diff
                  ? 'Signaler l’écart'
                  : 'Valider le rapprochement'}
            </button>
          </>
        ) : (
          <>
            {d.status !== 'cancelled' && (
              <button
                className="link danger-link"
                type="button"
                disabled={busy}
                onClick={() => action('cancel')}
              >
                Annuler la remise
              </button>
            )}
            {d.status === 'matched' ? (
              <button className="btn light" onClick={() => action('reopen')} disabled={busy}>
                <Undo2 size={16} />
                Rouvrir
              </button>
            ) : (
              d.status !== 'cancelled' && (
                <button type="button" className="btn" onClick={() => action('check')} disabled={busy}>
                  <ClipboardCheck size={16} />
                  {d.status === 'disputed' ? 'Vérifier l’écart' : 'Rapprocher'}
                </button>
              )
            )}
          </>
        )
      }
    >
      <div className="stack">
        <div className="deposit-review">
          <div>
            <b>{euros(d.expected)}</b>
            <small>
              {formatDay(d.day)} · {d.method}
            </small>
          </div>
          <span className={'badge deposit-' + d.status}>{label}</span>
        </div>
        {d.reference && <p className="hint">Référence · {d.reference}</p>}
        {check || cancel ? (
          <form className="form-grid" id="deposit-review" onSubmit={submit}>
            {cancel ? (
              <>
                <p className="warning-line full">
                  L’annulation libère les écritures pour une autre remise. Les règlements et l’historique
                  sont conservés.
                </p>
                <label className="field full">
                  Motif de l’annulation
                  <textarea name="reason" maxLength={500} required />
                </label>
              </>
            ) : (
              <>
                <label className="field">
                  Date de valeur
                  <input
                    type="date"
                    min={d.day}
                    max={today()}
                    name="postedOn"
                    defaultValue={d.postedOn ?? today()}
                    required
                  />
                </label>
                <label className="field">
                  Montant du relevé (€)
                  <input
                    inputMode="decimal"
                    value={input}
                    onChange={(e) => amount(e.target.value)}
                    required
                  />
                </label>
                <label className="field full">
                  Note de rapprochement
                  <textarea name="note" maxLength={500} defaultValue={d.note} placeholder="Facultatif" />
                </label>
                <p
                  className={
                    'full ' + (diff || !Number.isSafeInteger(diff) ? 'warning-line' : 'split-check')
                  }
                >
                  {Number.isSafeInteger(diff) ? 'Écart · ' + euros(diff) : 'Vérifiez le montant.'}
                </p>
              </>
            )}
          </form>
        ) : (
          <>
            {d.amount !== null && (
              <p className={d.status === 'disputed' ? 'warning-line' : 'hint'}>
                Relevé du {formatDay(d.postedOn!)} · {euros(d.amount)} · Écart de{' '}
                {euros(d.amount - d.expected)} {d.note ? ' · ' + d.note : ''}
              </p>
            )}
            {d.cancellation && <p className="hint">Annulation · {d.cancellation}</p>}
            <div className="section-title">
              <h3>
                {entries.length} écriture{entries.length > 1 ? 's' : ''}
              </h3>
              <button
                className="btn light sm"
                type="button"
                disabled={busy || entries.length !== d.receipts.length}
                onClick={pdf}
              >
                <FileText size={15} />
                Bordereau PDF
              </button>
            </div>
            {entries.map((p) => (
              <div key={p.id} className="amount-line">
                <span>
                  {names.has(p.patientId) ? patientName(names.get(p.patientId)!) : 'Dossier'}
                  <small>
                    {formatDay(p.date)} · {paymentNumber(p.number)}
                    {p.bundleId ? ' · ' + bundleNumber(p.bundleId) : ''}
                  </small>
                </span>
                <b>{euros(p.amount)}</b>
              </div>
            ))}
            <p className="hint">
              Créée par {d.author || 'Compte supprimé'}. Suivi manuel de démonstration, aucun ordre
              bancaire.
            </p>
          </>
        )}
        <ErrorBox error={error} />
      </div>
      {step === 'reopen' && (
        <Confirm
          title="Rouvrir le rapprochement ?"
          label="Rouvrir"
          onClose={() => change('view')}
          onConfirm={async () => {
            await write('/deposits/' + d.id, 'PATCH', { action: 'reopen', version: d.version })
            toast.success('Rapprochement rouvert')
          }}
        >
          Le montant du relevé et sa note seront retirés. Les écritures restent affectées à la remise.
        </Confirm>
      )}
    </Modal>
  )
}

export function Deposits({ ledger }: { ledger: Ledger }) {
  const { data: deposits = [], isPending, error } = useLiveResource<Deposit[]>('/deposits')
  const [create, prepare] = useState<PaymentMethod>()
  const [id, inspect] = useState('')
  const [filter, show] = useState('')
  const [search, find] = useState('')
  const groups = readyToDeposit(ledger.payments, deposits)
  const summary = paymentMethods.flatMap((method) => {
    const rows = groups.filter((g) => g.method === method)
    return rows.length
      ? [{ method, count: rows.length, sum: rows.reduce((s, r) => s + r.amount, 0) }]
      : []
  })
  const current = deposits.find((d) => d.id === id)
  const visible = deposits.filter(
    (d) =>
      (!filter || d.status === filter) &&
      plain(
        [
          d.reference,
          d.method,
          d.day,
          formatDay(d.day),
          depositNumber(d.number),
          moneyInput(d.expected),
        ].join(' '),
      ).includes(plain(search)),
  )
  const pending = deposits.filter((d) => d.status === 'pending' || d.status === 'disputed')
  function exportRegister() {
    download(
      csv([
        [
          'Remise',
          'Créée le',
          'Référence',
          'Mode',
          'État',
          'Écritures',
          'Attendu EUR',
          'Date de valeur',
          'Relevé EUR',
          'Écart EUR',
          'Note',
          'Motif d’annulation',
        ],
        ...visible.map((d) => [
          depositNumber(d.number),
          d.day,
          d.reference,
          d.method,
          depositLabels[d.status],
          d.receipts.length,
          moneyInput(d.expected),
          d.postedOn ?? '',
          d.amount === null ? '' : moneyInput(d.amount),
          d.amount === null ? '' : moneyInput(d.amount - d.expected),
          d.note,
          d.cancellation,
        ]),
      ]),
      'text/csv;charset=utf-8',
      'super-orto-remises-' + today() + '.csv',
    )
  }
  if (isPending) return <Working />
  if (error) return <ErrorBox error={error} />
  return (
    <div className="deposits-page">
      <div className="section-title">
        <div>
          <h2>Remises et rapprochements</h2>
          <p className="hint">
            Suivi manuel · {pending.length} remise{pending.length > 1 ? 's' : ''} à vérifier. Aucun accès
            bancaire.
          </p>
        </div>
        <button
          className="btn sm light"
          disabled={!summary.length}
          onClick={() => prepare(summary[0].method)}
        >
          <Plus size={16} />
          Nouvelle remise
        </button>
      </div>
      {summary.length > 0 && (
        <div className="deposit-ready">
          {summary.map(({ method, count, sum }) => {
            const Icon =
              method === 'Carte bancaire' ? CreditCard : method === 'Espèces' ? Banknote : Landmark
            return (
              <button key={method} onClick={() => prepare(method)}>
                <span>
                  <Icon size={18} />
                  {method}
                  <ChevronRight size={15} />
                </span>
                <b>{euros(sum)}</b>
                <small>
                  {count} règlement{count > 1 ? 's' : ''} disponible{count > 1 ? 's' : ''}
                </small>
              </button>
            )
          })}
        </div>
      )}
      {deposits.length > 0 && (
        <div className="list-filters">
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label="Rechercher une remise"
              value={search}
              onChange={(e) => find(e.target.value)}
              type="search"
              placeholder="Remise, référence, date…"
            />
          </label>
          <select aria-label="État des remises" value={filter} onChange={(e) => show(e.target.value)}>
            <option value="">Tous les états</option>
            {Object.entries(depositLabels).map(([v, name]) => (
              <option key={v} value={v}>
                {name}
              </option>
            ))}
          </select>
          <button className="btn sm light" disabled={!visible.length} onClick={exportRegister}>
            <Download size={15} />
            CSV
          </button>
        </div>
      )}
      {!visible.length && (
        <Empty
          icon={Landmark}
          title={deposits.length ? 'Aucune remise trouvée' : 'Aucune remise enregistrée'}
        >
          {deposits.length
            ? 'Modifiez vos filtres.'
            : groups.length
              ? 'Choisissez un mode de règlement pour regrouper les encaissements.'
              : 'Les règlements saisis dans les dossiers pourront être regroupés ici.'}
        </Empty>
      )}
      {visible.map((d) => (
        <button className="deposit-row" key={d.id} onClick={() => inspect(d.id)}>
          <span>
            <b>
              {depositNumber(d.number)} · {d.method}
            </b>
            <small>
              {formatDay(d.day)}
              {d.reference ? ' · ' + d.reference : ''}
            </small>
          </span>
          <span>
            {d.receipts.length} écriture{d.receipts.length > 1 ? 's' : ''}
          </span>
          <span>
            <span className={'badge deposit-' + d.status}>{depositLabels[d.status]}</span>
          </span>
          <span>
            <b>{euros(d.expected)}</b>
            {d.amount !== null && <small>Écart · {euros(d.amount - d.expected)}</small>}
          </span>
          <ChevronRight size={16} />
        </button>
      ))}
      {create && (
        <DepositForm
          initial={create}
          entries={groups}
          onClose={() => prepare(undefined)}
          onSaved={(d) => {
            show('')
            find('')
            prepare(undefined)
            inspect(d.id)
          }}
        />
      )}
      {current && (
        <InspectDeposit key={current.id} record={current} ledger={ledger} onClose={() => inspect('')} />
      )}
    </div>
  )
}
