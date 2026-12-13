import '../styles/finance.css'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  PackageCheck,
  Plus,
  Check,
  ClipboardList,
  FileText,
  ShoppingCart,
  Pencil,
  Trash2,
  ArrowRight,
  ChevronRight,
  Truck,
  Search,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  purchaseInfo,
  purchaseNumber,
  purchaseSchema,
  purchaseStates,
  purchaseTotal,
  type Purchase,
  type PurchaseLine,
} from '../../shared/purchases'
import { stockLink, type Supply } from '../../shared/operations'
import { moneyInput, euros, parseMoney } from '../../shared/finance'
import { dateLabel, formatDay, now, today } from '../../shared/dates'
import { plain } from '../../shared/models'
import { Confirm, Modal, ErrorBox, Empty, Working } from '../components/Controls'
import { downloadReport } from './Reports'
import { useWorkspace, useLiveResource, useWrite, useAction } from './context'
import '../styles/purchases.css'

type Line = Omit<PurchaseLine, 'price'> & { price: string }
function item(s?: Supply): Line {
  return {
    label: s?.label || '',
    code: s?.code || '',
    unit: s?.unit || 'unités',
    minimum: s?.minimum ?? 0,
    location: s?.location || '',
    quantity: s ? Math.max(1, s.minimum + 1 - s.quantity) : 1,
    price: '',
  }
}
function Form({
  supplies,
  original,
  initial,
  onClose,
  onSaved,
}: {
  supplies: Supply[]
  original?: Purchase
  initial?: Supply
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const write = useWrite()
  const { run, error, busy, setError } = useAction()
  const [old] = useState(original)
  const [lines, set] = useState<Line[]>(
    () =>
      old?.lines.map((l) => ({ ...l, price: l.price === null ? '' : moneyInput(l.price) })) ?? [
        item(initial),
      ],
  )
  const [vendor, change] = useState(old?.supplier ?? initial?.supplier ?? '')
  const parsed = lines.map((l) => ({ ...l, price: l.price.trim() ? parseMoney(l.price) : null }))
  const total = purchaseTotal(parsed)
  const vendors = [...new Set(supplies.map((s) => s.supplier).filter(Boolean))].sort()
  const available = supplies.filter(
    (s) => !s.archived && (!vendor || plain(s.supplier) === plain(vendor)),
  )
  const toOrder = available.filter(
    (s) => s.quantity <= s.minimum && !lines.some((l) => l.label === s.label && l.code === s.code),
  )
  function edit(index: number, patch: Partial<Line>) {
    set(lines.map((l, i) => (i === index ? { ...l, ...patch } : l)))
  }
  function add(entries: Supply[]) {
    const chosen = entries[0]
    if (!chosen) return
    if (!vendor) change(chosen.supplier)
    const keep = lines.length === 1 && !lines[0].label && !lines[0].code ? [] : lines
    const fresh = entries
      .filter((s) => s.supplier === chosen.supplier)
      .filter((s, i, all) => all.findIndex((a) => a.label === s.label && a.code === s.code) === i)
    set([...keep, ...fresh.map(item)].slice(0, 30))
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const data = purchaseSchema.safeParse({
      supplier: vendor,
      memo: form.get('memo'),
      expected: form.get('expected'),
      lines: parsed,
    })
    if (!data.success) {
      setError('Vérifiez les produits, quantités et prix unitaires. Les prix sont facultatifs.')
      return
    }
    void run(async () => {
      const saved = old
        ? await write<{ id: string }>('/purchases/' + old.id, 'PATCH', {
            action: 'edit',
            version: old.version,
            spec: data.data,
          })
        : await write<{ id: string }>('/purchases', 'POST', data.data)
      toast.success('Commande enregistrée')
      onSaved(saved.id)
    })
  }
  return (
    <Modal
      title={old ? 'Modifier ' + purchaseNumber(old.number) : 'Nouvelle commande fournisseur'}
      onClose={() => {
        if (!busy) onClose()
      }}
      icon={ShoppingCart}
      wide
      footer={
        <>
          <button type="button" className="btn light" onClick={onClose} disabled={busy}>
            Fermer
          </button>
          <button className="btn" type="submit" form="purchase-create" disabled={busy}>
            <Check size={16} />
            Enregistrer le bon
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit} id="purchase-create">
        <label className="field">
          Fournisseur
          <input
            data-focus
            required
            maxLength={120}
            value={vendor}
            list="known-suppliers"
            onChange={(e) => change(e.target.value)}
          />
          <datalist id="known-suppliers">
            {vendors.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </datalist>
        </label>
        <label className="field">
          Livraison attendue
          <input
            type="date"
            name="expected"
            min="1900-01-01"
            max="2100-12-31"
            defaultValue={old ? old.expected : now().plus({ days: 7 }).toISODate()!}
          />
        </label>
        {available.length > 0 && (
          <div className="purchase-source full">
            <select
              aria-label="Ajouter un produit du stock"
              value=""
              disabled={lines.length >= 30}
              onChange={(e) => add(available.filter((s) => s.id === e.target.value))}
            >
              <option value="">Ajouter depuis le stock…</option>
              {available.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} · {s.lot || s.code} · {s.supplier}
                </option>
              ))}
            </select>
            {vendor && toOrder.length > 0 && (
              <button
                type="button"
                disabled={lines.length >= 30}
                onClick={() => add(toOrder)}
                className="btn light sm"
              >
                Ajouter les produits au seuil
              </button>
            )}
          </div>
        )}
        {lines.map((l, i) => (
          <div className="form-grid full purchase-item" key={i}>
            <div className="full section-title">
              <h3>Produit {i + 1}</h3>
              <button
                type="button"
                className="icon-btn danger-link"
                disabled={lines.length <= 1}
                onClick={() => set(lines.filter((_, k) => k !== i))}
                aria-label={'Supprimer le produit ' + (i + 1)}
              >
                <Trash2 size={16} />
              </button>
            </div>
            <label className="field">
              Désignation
              <input
                value={l.label}
                maxLength={140}
                required
                onChange={(e) => edit(i, { label: e.target.value })}
              />
            </label>
            <label className="field">
              Référence produit
              <input value={l.code} maxLength={70} onChange={(e) => edit(i, { code: e.target.value })} />
            </label>
            <div className="purchase-fields full">
              <label className="field">
                Quantité
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  required
                  value={l.quantity || ''}
                  onChange={(e) => edit(i, { quantity: Number(e.target.value) })}
                />
              </label>
              <label className="field">
                Unité
                <input
                  value={l.unit}
                  required
                  maxLength={30}
                  onChange={(e) => edit(i, { unit: e.target.value })}
                />
              </label>
              <label className="field">
                Prix unitaire (€)
                <input
                  inputMode="decimal"
                  value={l.price}
                  placeholder="Facultatif"
                  onChange={(e) => edit(i, { price: e.target.value })}
                />
              </label>
            </div>
          </div>
        ))}
        <div className="section-title full">
          <button
            type="button"
            className="btn light sm"
            disabled={lines.length >= 30}
            onClick={() => set([...lines, item()])}
          >
            <Plus size={15} />
            Ajouter un produit
          </button>
          <b>
            {Number.isSafeInteger(total)
              ? parsed.some((l) => l.price === null)
                ? 'Prix à compléter'
                : euros(total)
              : 'Vérifier les prix'}
          </b>
        </div>
        <label className="field full">
          Indications pour le fournisseur
          <textarea name="memo" rows={2} maxLength={800} defaultValue={old?.memo} />
        </label>
        <p className="hint full">
          Bon de démonstration. Après enregistrement, téléchargez le bon et indiquez manuellement son
          envoi. Aucun achat en ligne.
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

function DeliveryForm({
  order,
  position,
  supplies,
  onClose,
}: {
  order: Purchase
  position: number
  supplies: Supply[]
  onClose: () => void
}) {
  const [p] = useState(order)
  const l = purchaseInfo(p).lines[position]
  const { busy, run, error } = useAction()
  const write = useWrite()
  const [lot, identify] = useState('')
  const [location, locate] = useState(l.location)
  const [expiry, expire] = useState('')
  const matches = supplies.filter(
    (s) =>
      !s.archived &&
      plain(s.label) === plain(l.label) &&
      plain(s.supplier) === plain(p.supplier) &&
      s.lot,
  )
  const current = matches.find((s) => s.lot.toLocaleLowerCase() === lot.trim().toLocaleLowerCase())
  function choose(value: string) {
    const found = matches.find((s) => s.lot.toLocaleLowerCase() === value.trim().toLocaleLowerCase())
    identify(value)
    if (found) {
      expire(found.expiry)
      locate(found.location)
    } else if (current) {
      expire('')
      locate(l.location)
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const amount = Number(new FormData(e.currentTarget).get('amount'))
    void run(async () => {
      await write('/purchases/' + p.id, 'PATCH', {
        action: 'receive',
        version: p.version,
        delivery: { position, amount, lot, location, expiry },
      })
      toast.success('Livraison ajoutée au stock')
      onClose()
    })
  }
  return (
    <Modal
      title="Enregistrer une livraison"
      icon={Truck}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <form className="form-grid" onSubmit={submit}>
        <div className="full">
          <h3>{l.label}</h3>
          <p className="hint">
            {purchaseNumber(p.number)} · Reste {l.left} {l.unit} à recevoir
          </p>
        </div>
        <label className="field">
          Quantité reçue
          <input
            data-focus
            required
            name="amount"
            type="number"
            min={1}
            max={l.left}
            defaultValue={l.left}
          />
        </label>
        <label className="field">
          N° de lot
          <input
            required
            value={lot}
            maxLength={90}
            list="delivery-lots"
            onChange={(e) => choose(e.target.value)}
          />
          <datalist id="delivery-lots">
            {matches.map((s) => (
              <option key={s.id}>{s.lot}</option>
            ))}
          </datalist>
        </label>
        <label className="field">
          Date de péremption
          <input
            type="date"
            min="1900-01-01"
            max="2100-12-31"
            required={false}
            value={expiry}
            onChange={(e) => expire(e.target.value)}
          />
        </label>
        <label className="field">
          Emplacement
          <input value={location} maxLength={90} onChange={(e) => locate(e.target.value)} />
        </label>
        <p className="hint full">
          {current
            ? 'Le lot existant sera crédité si ses informations correspondent.'
            : 'Un nouveau lot sera créé dans l’inventaire.'}{' '}
          Pour plusieurs lots, saisissez une réception par lot.
        </p>
        {error && (
          <div className="full">
            <ErrorBox error={error} />
          </div>
        )}
        <button className="btn full" type="submit" disabled={busy}>
          <PackageCheck size={16} />
          Ajouter au stock
        </button>
      </form>
    </Modal>
  )
}
function PurchaseAction({
  order,
  cancel,
  onClose,
}: {
  order: Purchase
  cancel: boolean
  onClose: () => void
}) {
  const [p] = useState(order)
  const info = purchaseInfo(p)
  const { busy, run, error } = useAction()
  const write = useWrite()
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      const value = parseMoney(String(form.get('amount') ?? ''))
      if (!cancel && (!Number.isSafeInteger(value) || value < 1))
        throw new Error('Vérifiez le montant de la dépense.')
      await write(
        '/purchases/' + p.id,
        'PATCH',
        cancel
          ? { action: 'cancel', version: p.version, reason: form.get('reason') }
          : {
              action: 'expense',
              version: p.version,
              amount: value,
              dueOn: form.get('dueOn'),
              reference: form.get('reference'),
            },
      )
      toast.success(cancel ? 'Commande clôturée' : 'Dépense à régler créée')
      onClose()
    })
  }
  return (
    <Modal
      title={cancel ? 'Annuler le solde de la commande' : 'Créer une dépense à régler'}
      icon={ClipboardList}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <form className="stack" onSubmit={submit}>
        <p>
          {purchaseNumber(p.number)} · {p.supplier}
        </p>
        {cancel ? (
          <>
            <p className="warning-line">
              Les quantités déjà reçues restent en stock. Le reste de la commande sera annulé dans le
              cabinet.
            </p>
            <label className="field">
              Motif de l’annulation
              <textarea name="reason" maxLength={500} required />
            </label>
          </>
        ) : (
          <>
            <label className="field">
              Montant de la facture (€)
              <input
                data-focus
                name="amount"
                inputMode="decimal"
                defaultValue={info.priced ? moneyInput(info.delivered) : ''}
                required
              />
            </label>
            <label className="field">
              Référence de facture
              <input name="reference" maxLength={80} />
            </label>
            <label className="field">
              À régler le
              <input
                type="date"
                min="1900-01-01"
                max="2100-12-31"
                name="dueOn"
                defaultValue={today()}
                required
              />
            </label>
            <p className="hint">
              Vérifiez le montant facturé. Une dépense sera ajoutée à la trésorerie du cabinet, sans
              débit bancaire.
            </p>
          </>
        )}
        <ErrorBox error={error} />
        <button className={cancel ? 'btn danger' : 'btn'} type="submit" disabled={busy}>
          {cancel ? 'Confirmer l’annulation' : 'Créer la dépense'}
        </button>
      </form>
    </Modal>
  )
}
function PurchaseBadge({ order }: { order: Purchase }) {
  const { status, late } = purchaseInfo(order)
  return (
    <span
      className={
        'badge ' +
        (late
          ? 'status-missed'
          : status === 'received'
            ? 'status-confirmed'
            : status === 'ordered'
              ? 'q-sent'
              : status === 'partial'
                ? 'status-waiting'
                : '')
      }
    >
      {late ? 'Livraison en retard' : purchaseStates[status]}
    </span>
  )
}
function PurchaseView({
  order: p,
  supplies,
  onClose,
}: {
  order: Purchase
  supplies: Supply[]
  onClose: () => void
}) {
  const { clinic, identity } = useWorkspace()
  const write = useWrite()
  const { run, busy, error } = useAction()
  const [step, show] = useState<'order' | 'cancel' | 'expense' | 'edit' | number>()
  const [version, capture] = useState(p.version)
  const done = () => show(undefined)
  const info = purchaseInfo(p)
  const code = purchaseNumber(p.number)
  function print() {
    void run(() =>
      downloadReport(
        {
          title: 'Bon de commande ' + code,
          subtitle: p.supplier,
          clinic,
          author: identity.user.name,
          blocks: [
            {
              text:
                (p.cancelledAt ? 'COMMANDE CLÔTURÉE · ' : '') +
                (p.expected ? 'Livraison attendue le ' + formatDay(p.expected) : 'Livraison à convenir'),
              highlight: true,
            },
            {
              columns: ['Produit', 'Référence', 'Quantité', 'Unité', 'Prix unitaire', 'Montant'],
              widths: [1.8, 1.1, 0.92, 0.9, 1.14, 1.1],
              rows: p.lines.map((l) => [
                l.label,
                l.code,
                String(l.quantity),
                l.unit,
                l.price === null ? '—' : euros(l.price),
                l.price === null ? '—' : euros(l.price * l.quantity),
              ]),
            },
            ...(info.priced ? [{ text: 'Total · ' + euros(info.total), highlight: true }] : []),
            ...(p.memo ? [{ heading: 'Indications', text: p.memo }] : []),
            ...(clinic.settings.address
              ? [{ heading: 'Adresse du cabinet', text: clinic.settings.address }]
              : []),
          ],
          notice: 'Bon fictif · Aucune commande transmise',
        },
        'super-orto-fournisseur-' + code,
      ),
    )
  }
  return (
    <Modal title={'Commande ' + code} icon={ShoppingCart} wide onClose={onClose}>
      <div className="stack purchase-view">
        <div className="section-title">
          <h2>{p.supplier}</h2>
          <PurchaseBadge order={p} />
        </div>
        <p className="hint">
          {p.orderedAt
            ? 'Envoi indiqué le ' + formatDay(p.orderedAt)
            : 'Préparée le ' + formatDay(p.createdAt)}
          {p.expected ? ' · Livraison attendue le ' + formatDay(p.expected) : ''}
        </p>
        {info.lines.map((l, i) => (
          <div key={i} className="purchase-line">
            <div>
              <h3>{l.label}</h3>
              <p className="hint">
                {l.code ? l.code + ' · ' : ''}
                {l.received} / {l.quantity} {l.unit} reçues
                {l.price !== null ? ' · ' + euros(l.quantity * l.price) : ''}
              </p>
              <progress value={l.received} max={l.quantity} aria-label={'Quantité reçue · ' + l.label} />
            </div>
            {info.active && p.orderedAt && l.left > 0 && (
              <button type="button" className="btn light sm" onClick={() => show(i)}>
                <PackageCheck size={15} />
                Réceptionner
              </button>
            )}
          </div>
        ))}
        {info.priced && (
          <div className="quote-sum">
            <span>Montant commandé</span>
            <b>{euros(info.total)}</b>
          </div>
        )}
        {p.memo && <p className="hint">{p.memo}</p>}
        {p.cancellation && <p className="warning-line">Annulation · {p.cancellation}</p>}
        <div className="button-row">
          {info.status === 'draft' && (
            <>
              <button
                className="btn sm"
                onClick={() => {
                  capture(p.version)
                  show('order')
                }}
              >
                Marquer comme envoyée
              </button>
              <button className="btn light sm" onClick={() => show('edit')}>
                <Pencil size={14} />
                Modifier
              </button>
            </>
          )}
          {clinic.role === 'owner' &&
            !info.active &&
            p.deliveries.length > 0 &&
            (p.expenseId ? (
              <Link className="btn light sm" to={'/app/finances?vue=treasury&depense=' + p.expenseId}>
                Voir la dépense
                <ArrowRight size={14} />
              </Link>
            ) : (
              <button className="btn sm" onClick={() => show('expense')}>
                Préparer la dépense
              </button>
            ))}
          <button className="btn light sm" disabled={busy} onClick={print}>
            <FileText size={15} />
            Bon PDF
          </button>
          {info.active && (
            <button className="btn plain sm danger-link" onClick={() => show('cancel')}>
              {p.deliveries.length ? 'Annuler le reliquat' : 'Annuler la commande'}
            </button>
          )}
        </div>
        <ErrorBox error={error} />
        {!!p.deliveries.length && (
          <div>
            <h3>Entrées de stock</h3>
            {p.deliveries.map((d) => (
              <div key={d.id} className="amount-line">
                <span>
                  {p.lines[d.position].label} · Lot {d.lot}
                  <small>
                    {formatDay(d.createdAt)} · {d.author || 'Compte supprimé'}
                  </small>
                </span>
                <b>+{d.amount}</b>
                {d.supplyId && (
                  <Link
                    className="icon-btn"
                    to={stockLink(d.supplyId, clinic.id)}
                    aria-label={'Voir le lot ' + d.lot}
                  >
                    <ChevronRight size={16} />
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {step === 'edit' && <Form original={p} supplies={supplies} onClose={done} onSaved={done} />}
      {step === 'order' && (
        <Confirm
          title="Marquer l’envoi ?"
          label="Confirmer l’envoi"
          onClose={done}
          onConfirm={async () => {
            await write('/purchases/' + p.id, 'PATCH', { action: 'order', version })
            toast.success('Commande en attente de livraison')
          }}
        >
          Indiquez que vous avez transmis le bon vous-même. Les produits et les quantités seront figés.
          Aucun message ne sera envoyé.
        </Confirm>
      )}
      {typeof step === 'number' && (
        <DeliveryForm order={p} position={step} supplies={supplies} onClose={done} />
      )}
      {(step === 'cancel' || step === 'expense') && (
        <PurchaseAction order={p} cancel={step === 'cancel'} onClose={done} />
      )}
    </Modal>
  )
}

export function Purchases({
  supplies,
  initial,
  clear,
}: {
  supplies: Supply[]
  initial?: Supply
  clear: () => void
}) {
  const { data = [], error, isPending } = useLiveResource<Purchase[]>('/purchases')
  const [create, start] = useState(!!initial)
  const [term, search] = useState('')
  const [state, filter] = useState('active')
  const [id, select] = useState('')
  const visible = data.filter((p) => {
    const info = purchaseInfo(p)
    if (
      (state === 'active' && !info.active) ||
      (state === 'closed' && info.active) ||
      (state === 'late' && !info.late)
    )
      return false
    return plain(
      [
        purchaseNumber(p.number),
        p.supplier,
        ...p.lines.map((l) => l.label + ' ' + l.code),
        ...p.deliveries.map((d) => d.lot),
      ].join(' '),
    ).includes(plain(term))
  })
  const current = data.find((p) => p.id === id)
  function stop() {
    start(false)
    clear()
  }
  if (isPending) return <Working />
  if (error) return <ErrorBox error={error} />
  return (
    <div className="purchases">
      <div className="section-title">
        <div>
          <h2>Achats fournisseurs</h2>
          <p className="hint">
            Les réceptions créditent les lots en stock. L’envoi du bon reste manuel.
          </p>
        </div>
        <button className="btn light sm" type="button" onClick={() => start(true)}>
          <Plus size={16} />
          Nouveau bon
        </button>
      </div>
      {!!data.length && (
        <div className="list-filters">
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label="Rechercher un achat"
              value={term}
              onChange={(e) => search(e.target.value)}
              type="search"
              placeholder="Fournisseur, produit ou n° de lot…"
            />
          </label>
          <select aria-label="État des achats" value={state} onChange={(e) => filter(e.target.value)}>
            <option value="active">En cours</option>
            <option value="late">En retard</option>
            <option value="closed">Clôturés</option>
            <option value="all">Tous les bons</option>
          </select>
        </div>
      )}
      {visible.length ? (
        visible.map((p) => {
          const info = purchaseInfo(p)
          return (
            <button key={p.id} className="purchase-row" onClick={() => select(p.id)}>
              <span>
                <b>
                  {purchaseNumber(p.number)} · {p.supplier}
                </b>
                <small>{p.lines.map((l) => l.label).join(', ')}</small>
              </span>
              <span>
                {p.expected ? dateLabel(p.expected) : 'À convenir'}
                <small>Livraison prévue</small>
              </span>
              <span>
                <PurchaseBadge order={p} />
              </span>
              <b>{info.priced ? euros(info.total) : '—'}</b>
              <ChevronRight size={16} />
            </button>
          )
        })
      ) : (
        <Empty icon={ShoppingCart} title="Aucun bon dans cette vue">
          Créez un bon depuis cet écran ou le panier d’un lot.
        </Empty>
      )}
      {create && (
        <Form
          supplies={supplies}
          initial={initial}
          onClose={stop}
          onSaved={(id) => {
            stop()
            select(id)
            filter('active')
            search('')
          }}
        />
      )}
      {current && <PurchaseView order={current} supplies={supplies} onClose={() => select('')} />}
    </div>
  )
}
