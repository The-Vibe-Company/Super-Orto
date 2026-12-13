import '../styles/finance.css'
import '../styles/finance-studio.css'
import { useState, type FormEvent } from 'react'
import { Check, FilePlus2, Layers3, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  euros,
  moneyInput,
  parseMoney,
  quoteNumber,
  quoteSchema,
  quoteTemplateSchema,
  type FeePlan,
  type QuoteTemplate,
  splitAmount,
  totalPrice,
  type Quote,
} from '../../shared/finance'
import { formatDay, today } from '../../shared/dates'
import { ErrorBox, Modal } from '../components/Controls'
import { useAction, useWrite } from './context'
import { FeeCards } from './FeeCards'
import { PatientPicker } from './PatientPicker'

type Line = { label: string; qty: number; price: string }
type Editable = { date: string; price: string }
const blank = (): Line => ({ label: '', qty: 1, price: '' })
export function QuoteForm({
  mode,
  initial,
  template,
  patientId,
  quote,
  copy = false,
  onClose,
  onSaved,
}: {
  patientId?: string
  quote?: Quote
  copy?: boolean
  onClose: () => void
  initial?: FeePlan
} & (
  | { mode: 'template'; template?: QuoteTemplate; onSaved?: never }
  | { mode?: 'quote'; template?: never; onSaved: (q: Quote) => void }
)) {
  const model = mode === 'template'
  const [picker, showPicker] = useState(false)
  const [title, setTitle] = useState(
    quote?.title ?? initial?.title ?? (model ? '' : 'Traitement orthodontique'),
  )
  const [comment, setComment] = useState(quote?.comment ?? initial?.comment ?? '')
  const [original] = useState(quote)
  const edit = original && !copy
  const [patient, choose] = useState<string | null>(patientId || original?.patientId || null)
  const [items, setItems] = useState<Line[]>(
    () => (original ?? initial)?.items.map((i) => ({ ...i, price: moneyInput(i.price) })) ?? [blank()],
  )
  const [date, setDate] = useState(edit ? original.date : today())
  const [first, setFirst] = useState(edit ? original.schedule[0].date : today())
  const [count, setCount] = useState(original?.schedule.length || initial?.count || 1)
  const [gap, setGap] = useState<number>(initial?.gap || 1)
  const [deposit, setDeposit] = useState(initial?.deposit ? moneyInput(initial.deposit) : '')
  const [custom, setCustom] = useState<Editable[] | null>(() =>
    edit ? original.schedule.map((d) => ({ date: d.date, price: moneyInput(d.amount) })) : null,
  )
  const { busy, run, error, setError } = useAction()
  const write = useWrite()
  const lines = items.map((i) => ({ ...i, price: parseMoney(i.price) }))
  const total = totalPrice(lines.map((i) => ({ ...i, price: i.price || 0 })))
  const generated = splitAmount(total, first, count, gap, deposit.trim() ? parseMoney(deposit) : 0)
  const schedule = custom
    ? custom.map((d) => ({ date: d.date, amount: parseMoney(d.price) }))
    : generated
  const remain = total - schedule.reduce((sum, d) => sum + (d.amount || 0), 0)
  function change(index: number, patch: Partial<Line>) {
    setItems(items.map((l, i) => (i === index ? { ...l, ...patch } : l)))
    setError('')
  }
  function dueChange(index: number, patch: Partial<Editable>) {
    setCustom(custom!.map((d, i) => (i === index ? { ...d, ...patch } : d)))
    setError('')
  }
  function applyPlan(plan: FeePlan) {
    setTitle(plan.title)
    setComment(plan.comment)
    setItems(plan.items.map((i) => ({ ...i, price: moneyInput(i.price) })))
    setCustom(null)
    setGap(plan.gap)
    setCount(plan.count)
    setDeposit(plan.deposit ? moneyInput(plan.deposit) : '')
    showPicker(false)
    setError('')
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!patient && !model) {
      setError('Sélectionnez un patient.')
      return
    }
    if (!Number.isSafeInteger(total) || total <= 0 || lines.some((i) => !(i.price > 0))) {
      setError('Vérifiez les tarifs et les quantités. Utilisez deux décimales au maximum.')
      return
    }
    if (!schedule.length || schedule.length > 60 || schedule.some((d) => !(d.amount > 0))) {
      setError('Vérifiez le montant de l’acompte et les échéances.')
      return
    }
    if (model) {
      const result = quoteTemplateSchema.safeParse({
        title,
        items: lines,
        comment,
        count,
        gap,
        deposit: deposit.trim() ? parseMoney(deposit) : 0,
      })
      if (!result.success) {
        const issue = result.error.issues[0]
        setError(
          issue.code === 'custom' ? issue.message : 'Vérifiez le titre et les prestations du modèle.',
        )
        return
      }
      void run(async () => {
        if (template)
          await write('/quote-templates/' + template.id, 'PATCH', {
            version: template.version,
            spec: result.data,
          })
        else await write('/quote-templates', 'POST', result.data)
        toast.success(template ? 'Modèle mis à jour' : 'Modèle ajouté au catalogue')
        onClose()
      })
      return
    }
    const result = quoteSchema.safeParse({
      patientId: patient,
      title,
      comment,
      date,
      items: lines,
      schedule,
    })
    if (!result.success) {
      const issue = result.error.issues[0]
      setError(issue.code === 'custom' ? issue.message : 'Vérifiez les lignes de devis et les dates.')
      return
    }
    void run(async () => {
      const q = edit
        ? await write<Quote>('/quotes/' + original.id, 'PUT', {
            version: original.version,
            quote: result.data,
          })
        : await write<Quote>('/quotes', 'POST', result.data)
      toast.success('Devis ' + quoteNumber(q.number) + ' enregistré')
      onClose()
      onSaved(q)
    })
  }
  return (
    <Modal
      title={
        model
          ? template
            ? 'Modifier le modèle'
            : 'Nouveau modèle de devis'
          : edit
            ? 'Modifier ' + quoteNumber(original.number)
            : copy
              ? 'Dupliquer le devis'
              : 'Nouveau devis'
      }
      icon={model ? Layers3 : FilePlus2}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Fermer
          </button>
          <button className="btn" type="submit" form="new-quote" disabled={busy}>
            <Check size={16} />
            {model ? 'Enregistrer le modèle' : 'Enregistrer le devis'}
          </button>
        </>
      }
    >
      <form className="form-grid" id="new-quote" onSubmit={submit}>
        {!model && <PatientPicker value={patient} choose={choose} disabled={!!edit || !!patientId} />}
        {!model && !original && (
          <button type="button" className="full fee-choose" onClick={() => showPicker(true)}>
            <Layers3 size={17} />
            Choisir un modèle de devis
          </button>
        )}
        {picker && (
          <Modal title="Choisir un modèle" wide icon={Layers3} onClose={() => showPicker(false)}>
            <p className="hint">
              Appliquer un modèle remplace les prestations, l’échéancier et les précisions en cours. Les
              dates et le patient sont conservés.
            </p>
            <FeeCards onUse={applyPlan} />
          </Modal>
        )}
        <label className={model ? 'field full' : 'field'}>
          {model ? 'Intitulé du modèle' : 'Intitulé du devis'}
          <input
            name="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
          />
        </label>
        {!model && (
          <label className="field">
            Date du devis
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              required
              value={date}
              onChange={(e) => {
                setDate(e.target.value)
                if (first < e.target.value) setFirst(e.target.value)
              }}
            />
          </label>
        )}
        <div className="full quote-editor">
          <h3>Prestations</h3>
          <datalist id="service-names">
            {[
              'Premier bilan',
              'Traitement par aligneurs',
              'Appareil multi-attaches',
              'Contention',
              'Suivi',
              'Contrôle',
              'Empreintes',
            ].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </datalist>
          {items.map((l, i) => (
            <div className="quote-item" key={i}>
              <label className="field">
                Libellé
                <input
                  aria-label={'Libellé ' + (i + 1)}
                  list="service-names"
                  required
                  maxLength={170}
                  value={l.label}
                  onChange={(e) => change(i, { label: e.target.value })}
                  placeholder="Prestation"
                />
              </label>
              <label className="field">
                Qté
                <input
                  aria-label={'Quantité ' + (i + 1)}
                  type="number"
                  min={1}
                  max={999}
                  required
                  value={l.qty || ''}
                  onChange={(e) => change(i, { qty: +e.target.value })}
                />
              </label>
              <label className="field">
                Prix unitaire (€)
                <input
                  aria-label={'Prix unitaire ' + (i + 1)}
                  required
                  inputMode="decimal"
                  placeholder="0,00"
                  value={l.price}
                  onChange={(e) => change(i, { price: e.target.value })}
                />
              </label>
              <button
                type="button"
                className="icon-btn danger-link"
                disabled={items.length <= 1}
                onClick={() => setItems(items.filter((_, idx) => idx !== i))}
                aria-label={'Retirer la ligne ' + (i + 1)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <div className="quote-sum">
            <button
              className="btn light sm"
              type="button"
              disabled={items.length >= 30}
              onClick={() => setItems([...items, blank()])}
            >
              <Plus size={15} />
              Ajouter une ligne
            </button>
            <b>{euros(total)}</b>
          </div>
        </div>
        <div className="full schedule-editor">
          <div className="section-title">
            <h3>Échéancier</h3>
            {model ? (
              <span className="hint">Aperçu à partir de ce jour</span>
            ) : custom ? (
              <button type="button" className="link" onClick={() => setCustom(null)}>
                Recalculer
              </button>
            ) : (
              <button
                type="button"
                className="link"
                disabled={!generated.length}
                onClick={() =>
                  setCustom(generated.map((d) => ({ date: d.date, price: moneyInput(d.amount) })))
                }
              >
                Personnaliser
              </button>
            )}
          </div>
          {custom ? (
            <div className="custom-due">
              {custom.map((d, i) => (
                <div key={i}>
                  <input
                    aria-label={'Date échéance ' + (i + 1)}
                    type="date"
                    min={date}
                    max="2100-12-31"
                    value={d.date}
                    required
                    onChange={(e) => dueChange(i, { date: e.target.value })}
                  />
                  <input
                    aria-label={'Montant échéance ' + (i + 1)}
                    inputMode="decimal"
                    required
                    value={d.price}
                    onChange={(e) => dueChange(i, { price: e.target.value })}
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={custom.length <= 1}
                    aria-label={'Supprimer échéance ' + (i + 1)}
                    onClick={() => setCustom(custom.filter((_, idx) => idx !== i))}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="link"
                disabled={custom.length === 60}
                onClick={() =>
                  setCustom([
                    ...custom,
                    { date: custom.at(-1)?.date || date, price: remain > 0 ? moneyInput(remain) : '' },
                  ])
                }
              >
                Ajouter une échéance
              </button>
              {!!remain && <p className="warning-line">Reste à répartir · {euros(remain)}</p>}
            </div>
          ) : (
            <>
              <div className="schedule-fields">
                <label className="field">
                  Premier versement
                  <input
                    type="date"
                    min={date}
                    max="2100-12-31"
                    disabled={model}
                    required
                    value={first}
                    onChange={(e) => setFirst(e.target.value)}
                  />
                </label>
                <label className="field">
                  Acompte (€)
                  <input
                    inputMode="decimal"
                    value={deposit}
                    placeholder="Facultatif"
                    onChange={(e) => setDeposit(e.target.value)}
                  />
                </label>
                <label className="field">
                  Échéances
                  <input
                    type="number"
                    min={1}
                    max={deposit ? 59 : 60}
                    required
                    value={count || ''}
                    onChange={(e) => setCount(Number(e.target.value))}
                  />
                </label>
                <label className="field">
                  Fréquence
                  <select value={gap} onChange={(e) => setGap(+e.target.value)}>
                    {[1, 2, 3, 4, 6, 12].map((m) => (
                      <option value={m} key={m}>
                        {m === 1 ? 'Mensuelle' : m + ' mois'}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {deposit && (
                <p className="hint">
                  L’acompte est dû à la première date. Les échéances du solde commencent ensuite.
                </p>
              )}
              {generated.length ? (
                <div className="due-chips">
                  {generated.map((d, i) => (
                    <span key={i}>
                      {formatDay(d.date, 'dd/LL/yy')}
                      <b>{euros(d.amount)}</b>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="hint">Indiquez les tarifs pour prévisualiser les versements.</p>
              )}
            </>
          )}
        </div>
        <label className="field full">
          Précisions pour le patient
          <textarea
            name="comment"
            maxLength={3000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Facultatif"
          />
        </label>
        <p className="hint full">
          {model
            ? 'Ces informations sont partagées avec les praticiens du cabinet. Ne renseignez aucune information personnelle.'
            : 'Devis de démonstration. Aucun envoi, aucun paiement en ligne et aucun calcul de remboursement.'}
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
