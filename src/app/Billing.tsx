import { useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  Download,
  FileCheck2,
  FilePenLine,
  FileText,
  ReceiptText,
  Undo2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  addAmounts,
  allocate,
  billNumber,
  creditable,
  creditCopy,
  creditSchema,
  documentNumber,
  invoiceCopy,
  invoiceSchema,
  nextInvoice,
  portionsFit,
  sumLines,
  unbilled,
  type Bill,
  type BillRecord,
  type BillSnapshot,
} from '../../shared/billing'
import { euros, moneyInput, parseMoney, quoteNumber, totalPrice, type Quote } from '../../shared/finance'
import { formatDay, today } from '../../shared/dates'
import { patientName, reference, type Dossier, type Patient } from '../../shared/models'
import { invoiceReport } from '../lib/invoice'
import { ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useResource, useWorkspace, useWrite } from './context'
import { downloadReport } from './Reports'
import '../styles/invoices.css'

type Close = { onClose: () => void }
type QuoteBillsProps = { quote: Quote; bills: Bill[]; onSelect: (id: string) => void }
export function QuoteBills({ quote: q, bills, onSelect }: QuoteBillsProps) {
  const net = addAmounts(bills)
  return (
    <section className="bill-log">
      <h3>Factures et avoirs</h3>
      <p className="hint">
        {euros(net)} facturés sur {euros(totalPrice(q.items))} · règlements suivis séparément
      </p>
      {bills.map((b) => (
        <button type="button" className="amount-line" key={b.id} onClick={() => onSelect(b.id)}>
          {b.parentId ? <Undo2 size={16} /> : <ReceiptText size={16} />}
          <span>
            {billNumber(b)}
            <small>
              {formatDay(b.date)}
              {b.parentNumber && ' · sur ' + documentNumber(b.parentNumber)}
            </small>
          </span>
          <b>{euros(b.amount)}</b>
          <ChevronRight size={14} />
        </button>
      ))}
    </section>
  )
}

type DocNav = { quote: Quote; id?: string; onClose: () => void }
export function BillFlow({ quote: q, id: initial, onClose }: DocNav) {
  const [id, select] = useState(initial || '')
  const [credit, setCredit] = useState(false)
  const { clinic, patients } = useWorkspace()
  const patient = patients.find((p) => p.id === q.patientId)
  const history = useResource<Bill[]>('/bills?quote=' + q.id)
  const detail = useResource<BillRecord>('/bills/' + id, !!id)
  const dossier = useResource<Dossier>('/patients/' + q.patientId, !id)
  const other = id ? detail : dossier
  const close = () => (credit ? setCredit(false) : onClose())
  function saved(b: BillRecord) {
    select(b.id)
    setCredit(false)
  }
  function show(id: string) {
    select(id)
    setCredit(false)
  }
  const bills = history.data || []
  const canEdit =
    !patient?.archivedAt && !!patient && clinic.role !== 'assistant' && q.status === 'accepted'
  if (history.error || other.error || history.isPending || other.isPending)
    return (
      <Modal title="Factures et avoirs" onClose={close} icon={ReceiptText}>
        {history.error || other.error ? <ErrorBox error={history.error || other.error} /> : <Working />}
      </Modal>
    )
  if (id && detail.data && !credit)
    return (
      <BillView
        key={id}
        document={detail.data}
        history={bills}
        quote={q}
        show={show}
        onClose={close}
        onCredit={canEdit ? () => setCredit(true) : undefined}
      />
    )
  const parent = credit ? detail.data : undefined
  if (!canEdit || (id && !parent) || (!id && !dossier.data))
    return (
      <Modal title="Factures et avoirs" icon={ReceiptText} onClose={close}>
        <ErrorBox error="Ce dossier n’est plus disponible pour la facturation." />
      </Modal>
    )
  return (
    <BillEditor
      key={id || q.id}
      quote={q}
      history={bills}
      parent={parent}
      patient={dossier.data?.patient}
      onClose={close}
      onSaved={saved}
    />
  )
}

function BillPaper({
  snapshot: s,
  number,
  date,
}: {
  snapshot: BillSnapshot
  number?: number
  date: string
}) {
  const sign = s.original ? -1 : 1
  return (
    <article className={'bill-paper' + (s.original ? ' correcting' : '')}>
      <div className="paper-top">
        <div>
          <small>{number ? 'Émission du ' + formatDay(date) : 'Aperçu avant émission'}</small>
          <h3>
            {s.original ? 'Avoir' : 'Facture'} {number && documentNumber(number, !!s.original)}
          </h3>
        </div>
        <span>Simulation</span>
      </div>
      <div className="paper-content">
        <div className="paper-pair">
          <div>
            <small>Cabinet</small>
            <b>{s.clinic.name}</b>
            {[s.clinic.settings.address, s.clinic.settings.phone].filter(Boolean).join('\n')}
          </div>
          <div>
            <small>Destinataire</small>
            <b>{s.recipient}</b>
            {s.address}
          </div>
        </div>
        <div className="paper-service">
          <b>
            {s.patient} · {reference(s.patientNumber)}
          </b>
          <span>
            {s.title} · {quoteNumber(s.quoteNumber)} du {formatDay(s.quoteDate)}
          </span>
          <span>Prestation du {formatDay(s.performedOn)}</span>
          {s.original && (
            <b>
              Sur facture {documentNumber(s.original.number)} du {formatDay(s.original.date)}
            </b>
          )}
        </div>
        {s.lines.map((i) => (
          <div className="amount-line" key={i.line}>
            <span>
              {i.label}
              <small>
                Au devis · {i.qty} × {euros(i.price)}
              </small>
            </span>
            <b>{euros(i.amount * sign)}</b>
          </div>
        ))}
        <div className="paper-sum">
          <span>{s.original ? 'Total de l’avoir' : 'Total facturé'}</span>
          <b>{euros(addAmounts(s.lines) * sign)}</b>
        </div>
        {s.note && (
          <p>
            <b>{s.original ? 'Motif de la correction' : 'Précisions'}</b>
            {s.note}
          </p>
        )}
        <p className="hint">
          Établi par {s.author} · Simulation sans valeur fiscale. Aucun mouvement de caisse.
        </p>
      </div>
    </article>
  )
}

type ViewProps = Close & {
  document: BillRecord
  history: Bill[]
  quote: Quote
  show: (id: string) => void
  onCredit?: () => void
}
function BillView({ document: b, history, quote, show, onCredit, onClose }: ViewProps) {
  const { run, busy, error } = useAction()
  const name = billNumber(b)
  const linked = history.filter((row) => row.parentId === b.id || row.id === b.parentId)
  const remaining = sumLines(creditable(b, history, quote.items.length))
  return (
    <Modal
      title={(b.parentId ? 'Avoir ' : 'Facture ') + name}
      wide
      icon={ReceiptText}
      onClose={onClose}
      footer={
        <>
          {onCredit && remaining > 0 && (
            <button className="btn light" type="button" onClick={onCredit}>
              <Undo2 size={16} />
              Créer un avoir
            </button>
          )}
          <button
            className="btn"
            type="button"
            disabled={busy}
            onClick={() =>
              run(() =>
                downloadReport(invoiceReport(b.snapshot, b.date, b.number), 'super-orto-' + name),
              )
            }
          >
            <Download size={16} />
            Télécharger le PDF
          </button>
        </>
      }
    >
      <div className="stack">
        <BillPaper number={b.number} date={b.date} snapshot={b.snapshot} />
        {!!linked.length && (
          <div className="bill-log">
            <h3>{b.parentId ? 'Facture d’origine' : 'Avoirs liés'}</h3>
            {!b.parentId && (
              <p className="hint">
                {remaining > 0
                  ? 'Montant encore créditable · ' + euros(remaining)
                  : 'Facture entièrement créditée'}
              </p>
            )}
            {linked.map((row) => (
              <button className="amount-line" key={row.id} type="button" onClick={() => show(row.id)}>
                <FileText size={16} />
                <span>
                  {billNumber(row)} · {formatDay(row.date)}
                </span>
                <b>{euros(row.amount)}</b>
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
        )}
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}

type EditProps = Close & {
  quote: Quote
  history: Bill[]
  parent?: BillRecord
  patient?: Patient
  onSaved: (b: BillRecord) => void
}
type Review = { snapshot: BillSnapshot; date: string; body: unknown }
function BillEditor(props: EditProps) {
  const { onClose, onSaved } = props
  const {
    clinic,
    identity: { user },
  } = useWorkspace()
  // Keep the open form tied to the exact data the operator saw when starting it.
  const [basis] = useState(() => ({ ...props, clinic, user }))
  const { quote: q, patient: p, parent, history } = basis
  const limits = parent ? creditable(parent, history, q.items.length) : unbilled(q, history)
  const available = sumLines(limits)
  const next = parent ? null : nextInvoice(q.schedule, totalPrice(q.items) - available)
  const name = p ? patientName(p) : parent!.snapshot.patient
  const home = p ? [p.address, [p.zip, p.city].filter(Boolean).join(' ')].filter(Boolean).join('\n') : ''
  const [recipient, setRecipient] = useState(name)
  const [address, setAddress] = useState(home)
  const [day, setDay] = useState(today)
  const [note, setNote] = useState('')
  function distribute(amount: number) {
    const list = allocate(amount, limits)
    return limits.map((_, line) => moneyInput(list.find((p) => p.line === line)?.amount ?? 0))
  }
  const [manual, setManual] = useState('')
  const [values, setValues] = useState(() => distribute(next?.amount ?? available))
  const [review, setReview] = useState<Review>()
  const { run, error, busy, setError } = useAction()
  const write = useWrite()
  const portions = values
    .map((v, line) => ({ line, amount: v.trim() ? parseMoney(v) : 0 }))
    .filter((p) => p.amount !== 0)
  const total = addAmounts(portions)
  const stale =
    q.version !== props.quote.version ||
    (p && (p.version !== props.patient?.version || basis.clinic.version !== clinic.version)) ||
    history.length !== props.history.length ||
    basis.user.name !== user.name
  const invalid =
    !!stale ||
    !portionsFit(portions, limits) ||
    (!parent && (day < q.date || day > today() || !recipient.trim())) ||
    (!!parent && !note.trim())
  const when = review?.date || today()
  function prepare(e: FormEvent) {
    e.preventDefault()
    if (invalid) return
    setError('')
    if (parent) {
      const parsed = creditSchema.safeParse({ version: q.version, reason: note, portions })
      if (!parsed.success) return setError('Vérifiez le motif et les lignes de l’avoir.')
      setReview({
        snapshot: creditCopy(parent, user.name, parsed.data),
        date: today(),
        body: parsed.data,
      })
    } else if (p) {
      const parsed = invoiceSchema.safeParse({
        version: q.version,
        clinicVersion: clinic.version,
        patientVersion: p.version,
        performedOn: day,
        recipient,
        address,
        note,
        portions,
      })
      if (!parsed.success) return setError('Vérifiez la date, le destinataire et les montants.')
      setReview({
        snapshot: invoiceCopy(clinic, name, p.number, user.name, q, parsed.data),
        date: today(),
        body: parsed.data,
      })
    }
  }
  async function save() {
    if (!review || invalid) return
    if (when !== today()) return setError('La date d’émission a changé. Vérifiez à nouveau l’aperçu.')
    const path = '/quotes/' + q.id + '/bills' + (parent ? '/' + parent.id + '/credits' : '')
    const result = await write<BillRecord>(path, 'POST', review.body)
    toast.success(
      (parent ? 'Avoir ' : 'Facture ') + billNumber(result) + ' enregistré' + (parent ? '' : 'e'),
    )
    onSaved(result)
  }
  const title = parent ? 'Créer un avoir' : 'Établir une facture'
  const close = () => {
    if (!busy) onClose()
  }
  const bodyError = stale
    ? 'Le devis, le cabinet ou le dossier a changé. Fermez et rouvrez la pièce avant de continuer.'
    : error
  if (!available || (!parent && q.date > today()))
    return (
      <Modal title={title} icon={ReceiptText} onClose={close}>
        <p>
          {!available
            ? parent
              ? 'Cette facture est déjà intégralement créditée.'
              : 'Ce devis est déjà intégralement facturé.'
            : 'Le devis est daté du ' +
              formatDay(q.date) +
              '. Vous pourrez le facturer à compter de cette date.'}
        </p>
      </Modal>
    )
  if (review)
    return (
      <Modal
        key="review"
        title="Vérifier avant émission"
        icon={FileCheck2}
        wide
        onClose={close}
        footer={
          <>
            <button
              className="btn light"
              type="button"
              disabled={busy}
              onClick={() => {
                setReview(undefined)
                setError('')
              }}
            >
              <ArrowLeft size={16} />
              Modifier
            </button>
            <button className="btn" type="button" disabled={busy || invalid} onClick={() => run(save)}>
              <FileCheck2 size={16} />
              {parent ? 'Émettre l’avoir' : 'Émettre la facture'}
            </button>
          </>
        }
      >
        <div className="stack">
          <BillPaper date={when} snapshot={review.snapshot} />
          <div className="bill-review-end">
            <p>
              Cette pièce sera numérotée et figée à la date du {formatDay(when)}.{' '}
              {parent
                ? 'La facture initiale reste consultable.'
                : 'Pour la corriger, il faudra émettre un avoir.'}
            </p>
            <button
              className="btn light sm"
              type="button"
              disabled={busy}
              onClick={() =>
                run(() => downloadReport(invoiceReport(review.snapshot, when), 'super-orto-apercu'))
              }
            >
              <Download size={15} />
              Aperçu PDF
            </button>
          </div>
          <ErrorBox error={bodyError} />
        </div>
      </Modal>
    )
  const custom = parseMoney(manual)
  return (
    <Modal
      key="edit"
      title={title}
      icon={FilePenLine}
      wide
      onClose={close}
      footer={
        <>
          <div className="bill-footer-sum">
            {parent ? 'À créditer' : 'À facturer'} <b>{Number.isFinite(total) ? euros(total) : '—'}</b>
          </div>
          <button className="btn" type="submit" form="edit-bill" disabled={invalid}>
            Vérifier la pièce
            <ChevronRight size={16} />
          </button>
        </>
      }
    >
      <form className="stack bill-edit" id="edit-bill" onSubmit={prepare}>
        <div className="bill-basis">
          <div>
            <small>
              {parent ? 'Facture ' + billNumber(parent) + ' · ' : ''}
              {quoteNumber(q.number)} · {q.title}
            </small>
            <b>{name}</b>
          </div>
          <div>
            <small>{parent ? 'Encore créditable' : 'Reste à facturer'}</small>
            <b>{euros(available)}</b>
          </div>
        </div>
        {parent ? (
          <p className="hint">
            Avoir pour {parent.snapshot.recipient}. Le cabinet, les coordonnées et la date de prestation
            de la facture restent identiques.
          </p>
        ) : (
          <div className="form-grid">
            <label className="field">
              Destinataire
              <input
                data-focus
                required
                maxLength={180}
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
              />
            </label>
            <label className="field">
              Date de prestation
              <input
                type="date"
                min={q.date}
                max={today()}
                value={day}
                required
                onChange={(e) => setDay(e.target.value)}
              />
            </label>
            {p?.guardianName && (
              <div className="button-row full bill-recipient">
                <button
                  className="btn light sm"
                  type="button"
                  onClick={() => {
                    setRecipient(name)
                    setAddress(home)
                  }}
                >
                  Patient
                </button>
                <button
                  className="btn light sm"
                  type="button"
                  onClick={() => {
                    setRecipient(p.guardianName)
                    setAddress('')
                  }}
                >
                  Responsable · {p.guardianName}
                </button>
              </div>
            )}
            <label className="field full">
              Adresse du destinataire
              <textarea
                maxLength={450}
                rows={2}
                placeholder="Adresse facultative, à vérifier"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </label>
          </div>
        )}
        <div className="bill-distribute">
          <h3>{parent ? 'Part à créditer' : 'Part à facturer'}</h3>
          <div className="button-row">
            {next && next.amount < available && (
              <button
                className="btn light sm"
                type="button"
                onClick={() => {
                  setValues(distribute(next.amount))
                  setManual('')
                }}
              >
                Échéance du {formatDay(next.date)} · {euros(next.amount)}
              </button>
            )}
            <button
              type="button"
              className="btn light sm"
              onClick={() => {
                setValues(distribute(available))
                setManual('')
              }}
            >
              {parent ? 'Tout créditer' : 'Solde du devis'}
            </button>
            <div className="bill-manual">
              <input
                aria-label="Montant à répartir"
                placeholder="Montant en €"
                inputMode="decimal"
                value={manual}
                onChange={(e) => setManual(e.target.value)}
              />
              <button
                type="button"
                className="btn plain sm"
                disabled={!(custom > 0 && custom <= available)}
                onClick={() => {
                  setValues(distribute(custom))
                  setManual('')
                }}
              >
                Répartir
              </button>
            </div>
          </div>
          <p className="hint">
            Répartition dans l’ordre des lignes. Vous pouvez ajuster chaque part en euros.
          </p>
          {q.items.map((item, i) => {
            const amount = values[i].trim() ? parseMoney(values[i]) : 0
            const bad = !Number.isFinite(amount) || amount > limits[i]
            return (
              limits[i] > 0 && (
                <label className="bill-item" key={i}>
                  <span>
                    {item.label}
                    <small>
                      {item.qty} × {euros(item.price)} au devis · {euros(limits[i])} disponibles
                    </small>
                  </span>
                  <input
                    aria-label={'Part en euros · ligne ' + (i + 1)}
                    aria-invalid={bad}
                    inputMode="decimal"
                    value={values[i]}
                    onChange={(e) => {
                      setManual('')
                      setValues(values.map((v, j) => (j === i ? e.target.value : v)))
                    }}
                  />
                  {bad && <small>Indiquez un montant entre 0 et {euros(limits[i])}.</small>}
                </label>
              )
            )
          })}
        </div>
        <label className="field">
          {parent ? 'Motif de l’avoir' : 'Précisions sur la facture'}
          <textarea
            rows={2}
            maxLength={600}
            required={!!parent}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={parent ? 'Motif obligatoire' : 'Facultatif'}
          />
        </label>
        <p className="hint">
          Simulation sans valeur fiscale. Cette pièce ne modifie ni l’échéancier ni les règlements.
        </p>
        <ErrorBox error={bodyError} />
      </form>
    </Modal>
  )
}
