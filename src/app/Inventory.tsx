import { useSectionView } from './context'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  Download,
  History,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
} from 'lucide-react'
import { toast } from 'sonner'
import { supplyWarnings, type Inventory, type StockMovement, type Supply } from '../../shared/operations'
import { formatDay, today } from '../../shared/dates'
import { patientName, plain } from '../../shared/models'
import { Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { PatientPicker } from './PatientPicker'
import { TaskForm } from './Tasks'
import { csv } from '../lib/csv'
import { download } from '../lib/download'
import '../styles/operations.css'

export function useInventory() {
  return useLiveResource<Inventory>('/inventory')
}
function SupplyForm({ supply: s, onClose }: { supply?: Supply; onClose: () => void }) {
  const { run, busy, error } = useAction()
  const write = useWrite()
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { quantity, minimum, ...rest } = Object.fromEntries(new FormData(e.currentTarget))
    const supply = { ...rest, minimum: Number(minimum) }
    void run(async () => {
      if (s) await write('/inventory/' + s.id, 'PUT', { version: s.version, archived: false, supply })
      else await write('/inventory', 'POST', { supply, quantity: Number(quantity) })
      toast.success(s ? 'Référence mise à jour' : 'Lot créé')
      onClose()
    })
  }
  return (
    <Modal
      title={s ? 'Modifier la référence' : 'Nouveau lot'}
      icon={PackagePlus}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Fermer
          </button>
          <button type="submit" className="btn" form="new-supply" disabled={busy}>
            Enregistrer
          </button>
        </>
      }
    >
      <form className="form-grid" id="new-supply" onSubmit={submit}>
        <label className="field">
          Produit
          <input
            name="label"
            required
            data-focus
            maxLength={140}
            defaultValue={s?.label}
            placeholder="Ex. Boîtes de rangement"
          />
        </label>
        <label className="field">
          Référence
          <input name="code" maxLength={70} defaultValue={s?.code} />
        </label>
        <label className="field">
          Fournisseur
          <input name="supplier" maxLength={120} defaultValue={s?.supplier} />
        </label>
        <label className="field">
          N° de lot
          <input name="lot" maxLength={90} defaultValue={s?.lot} />
        </label>
        <label className="field">
          Emplacement
          <input name="location" maxLength={90} defaultValue={s?.location} />
        </label>
        <label className="field">
          Date de péremption
          <input type="date" name="expiry" min="1900-01-01" max="2100-12-31" defaultValue={s?.expiry} />
        </label>
        <label className="field">
          Unité
          <input
            name="unit"
            maxLength={30}
            defaultValue={s?.unit || 'unités'}
            required
            placeholder="unités, boîtes…"
          />
        </label>
        <label className="field">
          Seuil d’alerte
          <input
            type="number"
            name="minimum"
            required
            defaultValue={s?.minimum ?? 1}
            min={0}
            max={1000000}
          />
        </label>
        {!s && (
          <label className="field full">
            Quantité initiale
            <input type="number" name="quantity" required defaultValue={0} min={0} max={1000000} />
          </label>
        )}
        <p className="hint full">
          Créez un lot distinct pour chaque livraison ayant un numéro ou une date de péremption
          différente.
        </p>
        <div className="full">
          <ErrorBox error={error} />
        </div>
      </form>
    </Modal>
  )
}
function MovementForm({
  supply: s,
  direction,
  onClose,
}: {
  supply: Supply
  direction: 'in' | 'out'
  onClose: () => void
}) {
  const [patient, choose] = useState<string | null>(null)
  const { run, error, busy } = useAction()
  const write = useWrite()
  const input = direction === 'in'
  const [qty, setQty] = useState(1)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const memo = new FormData(e.currentTarget).get('memo')
    void run(async () => {
      await write('/inventory/' + s.id + '/movements', 'POST', {
        version: s.version,
        delta: input ? qty : -qty,
        memo,
        patientId: input ? null : patient,
      })
      toast.success('Stock mis à jour')
      onClose()
    })
  }
  return (
    <Modal
      title={input ? 'Entrée de stock' : 'Sortie de stock'}
      icon={input ? ArrowDownLeft : ArrowUpRight}
      onClose={onClose}
    >
      <form className="stack" onSubmit={submit}>
        <div>
          <b>{s.label}</b>
          <p className="hint">
            {s.lot ? 'Lot ' + s.lot + ' · ' : ''}Disponible · {s.quantity} {s.unit}
          </p>
        </div>
        <label className="field">
          Quantité
          <input
            data-focus
            required
            type="number"
            min={1}
            max={input ? 1000000 - s.quantity : s.quantity}
            value={qty || ''}
            onChange={(e) => setQty(+e.target.value)}
          />
        </label>
        {!input && <PatientPicker optional value={patient} choose={choose} />}
        <label className="field">
          Motif ou référence
          <input name="memo" maxLength={300} placeholder="Facultatif" />
        </label>
        <p className="hint">
          Après mouvement · {s.quantity + (input ? qty : -qty)} {s.unit}
        </p>
        <ErrorBox error={error} />
        <button className="btn" disabled={busy}>
          {input ? 'Confirmer l’entrée' : 'Confirmer la sortie'}
        </button>
      </form>
    </Modal>
  )
}
function MovementRows({ history }: { history: StockMovement[] }) {
  const { patients } = useWorkspace()
  const people = new Map(patients.map((p) => [p.id, p]))
  const [limit, more] = useState(40)
  return (
    <>
      {history.slice(0, limit).map((entry) => {
        const s = entry.snapshot
        const person = entry.patientId ? people.get(entry.patientId) : null

        return (
          <div key={entry.id} className="stock-move">
            <b className={'badge ' + (entry.delta > 0 ? 'status-confirmed' : 'status-seated')}>
              {entry.delta > 0 ? '+' : ''}
              {entry.delta}
            </b>
            <div>
              <b>
                {s.label}
                {s.lot ? ' · ' + s.lot : ''}
              </b>
              <small>
                {[s.supplier, s.code, s.expiry ? 'Péremption le ' + formatDay(s.expiry) : '']
                  .filter(Boolean)
                  .join(' · ')}
              </small>
              <small>
                {formatDay(entry.createdAt, 'dd/LL/yyyy HH:mm')} · {entry.author || 'Compte supprimé'}
              </small>
              {person && (
                <Link className="link" to={'/app/patients/' + person.id}>
                  {patientName(person)}
                </Link>
              )}
              {entry.memo && <p>{entry.memo}</p>}
            </div>
            <span>
              Solde
              <b>
                {entry.balance} {s.unit}
              </b>
            </span>
          </div>
        )
      })}
      {history.length > limit && (
        <button className="link" onClick={() => more(limit + 40)}>
          Plus de mouvements
        </button>
      )}
      {!history.length && <p className="hint">Aucun mouvement enregistré.</p>}
    </>
  )
}
function SupplyRow({ item: s, history }: { item: Supply; history: StockMovement[] }) {
  const [dialog, setDialog] = useState('')
  const [snapshot, capture] = useState(s)
  const warnings = supplyWarnings(s)
  const write = useWrite()
  const open = (what: string) => {
    capture(s)
    setDialog(what)
  }
  const close = () => setDialog('')
  const archive = async () => {
    const { label, code, supplier, location, unit, lot, expiry, minimum } = snapshot
    await write('/inventory/' + snapshot.id, 'PUT', {
      version: snapshot.version,
      archived: !snapshot.archived,
      supply: { label, code, supplier, location, unit, lot, expiry, minimum },
    })
    toast.success(s.archived ? 'Référence restaurée' : 'Référence archivée')
  }
  return (
    <article className="supply-row">
      <div>
        <b>{s.label}</b>
        <small>
          {[s.code, s.lot ? 'Lot ' + s.lot : '', s.supplier, s.isExample ? 'Exemple' : '']
            .filter(Boolean)
            .join(' · ')}
        </small>
        {(s.location || s.expiry) && (
          <small>
            {[s.location, s.expiry ? 'Péremption le ' + formatDay(s.expiry) : '']
              .filter(Boolean)
              .join(' · ')}
          </small>
        )}
        {!!warnings.length && (
          <div className="button-row">
            {warnings.map((w) => (
              <span className="badge status-waiting" key={w}>
                {w}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="supply-qty">
        <b>{s.quantity}</b> {s.unit}
        <small>Seuil · {s.minimum}</small>
      </div>
      <div className="button-row">
        {!s.archived && (
          <>
            <button className="btn light sm" onClick={() => open('out')} disabled={!s.quantity}>
              <Minus size={15} />
              Sortie
            </button>
            <button className="btn light sm" onClick={() => open('in')}>
              <Plus size={15} />
              Entrée
            </button>
            <button
              className="icon-btn"
              onClick={() => open('task')}
              title="Préparer une commande"
              aria-label="Préparer une commande"
            >
              <ShoppingCart size={17} />
            </button>
            <button
              className="icon-btn"
              title="Modifier le lot"
              aria-label="Modifier le lot"
              onClick={() => open('edit')}
            >
              <Pencil size={16} />
            </button>
          </>
        )}
        <button
          className="icon-btn"
          onClick={() => open('history')}
          title="Historique du lot"
          aria-label="Historique du lot"
        >
          <History size={17} />
        </button>
        <button
          className="icon-btn"
          onClick={() => open('archive')}
          aria-label={s.archived ? 'Restaurer le lot' : 'Archiver le lot'}
          title={s.archived ? 'Restaurer le lot' : 'Archiver le lot'}
        >
          {s.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
        </button>
      </div>
      {dialog === 'edit' && <SupplyForm supply={snapshot} onClose={close} />}
      {(dialog === 'out' || dialog === 'in') && (
        <MovementForm supply={snapshot} direction={dialog} onClose={close} />
      )}
      {dialog === 'history' && (
        <Modal title="Historique du lot" icon={History} onClose={close}>
          <MovementRows history={history.filter((e) => e.supplyId === s.id)} />
        </Modal>
      )}
      {dialog === 'task' && (
        <TaskForm
          draft={{
            category: 'Commande',
            title: ('Commander · ' + s.label + (s.supplier ? ' · ' + s.supplier : '')).slice(0, 180),
          }}
          onClose={close}
        />
      )}
      {dialog === 'archive' && (
        <Confirm
          title={s.archived ? 'Restaurer ce lot ?' : 'Archiver ce lot ?'}
          label={s.archived ? 'Restaurer' : 'Archiver'}
          onClose={close}
          onConfirm={archive}
        >
          {s.label} · {s.quantity} {s.unit}. Les mouvements et le solde seront conservés.
        </Confirm>
      )}
    </article>
  )
}
export function Stock() {
  const { data, error, isPending } = useInventory()
  const { clinic } = useWorkspace()
  const [tab, setTab] = useSectionView(['active', 'low', 'all', 'archived']),
    [term, setTerm] = useState(''),
    [add, setAdd] = useState(false)
  if (isPending) return <Working />
  if (error) return <ErrorBox error={error} />
  const { supplies, history } = data
  const active = supplies.filter((s) => !s.archived),
    low = active.filter((s) => supplyWarnings(s).length),
    archived = supplies.filter((s) => s.archived)
  const results = (
    tab === 'all' ? supplies : tab === 'archived' ? archived : tab === 'low' ? low : active
  ).filter((s) =>
    plain([s.label, s.supplier, s.code, s.lot, s.location].join(' ')).includes(plain(term)),
  )
  const ids = new Set(results.map((s) => s.id))
  function exportFile() {
    const table = [
      [
        'Produit',
        'Référence',
        'Fournisseur',
        'Lot',
        'Emplacement',
        'Péremption',
        'Quantité',
        'Unité',
        'Seuil',
      ],
      ...results.map((s) => [
        s.label,
        s.code,
        s.supplier,
        s.lot,
        s.location,
        s.expiry,
        s.quantity,
        s.unit,
        s.minimum,
      ]),
    ]
    download(csv(table), 'text/csv;charset=utf-8', 'super-orto-stock-' + today() + '.csv')
  }
  return (
    <>
      <div className="page-title">
        <div>
          <h1>Stock</h1>
          <p>Inventaire par lot, seuils, péremptions et mouvements.</p>
        </div>
        <div className="button-row">
          {clinic.role === 'owner' && !!results.length && tab !== 'all' && (
            <button className="btn light" onClick={exportFile}>
              <Download size={16} />
              Exporter
            </button>
          )}
          <button className="btn" onClick={() => setAdd(true)}>
            <Plus size={16} />
            Nouveau lot
          </button>
        </div>
      </div>
      <section className="panel">
        <div className="tab-row">
          {[
            ['active', 'Inventaire', active.length],
            ['low', 'Alertes', low.length],
            ['all', 'Mouvements', history.length],
            ['archived', 'Archives', archived.length],
          ].map(([k, label, n]) => (
            <button
              key={k}
              aria-pressed={tab === k}
              onClick={() => {
                setTerm('')
                setTab(String(k))
              }}
            >
              {label}
              <span>{n}</span>
            </button>
          ))}
        </div>
        <div className="list-filters">
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label="Chercher un lot"
              type="search"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Produit, référence, fournisseur, lot…"
            />
          </label>
        </div>
        <div className="stock-body">
          {tab === 'all' ? (
            <MovementRows
              history={history.filter(
                (m) =>
                  ids.has(m.supplyId) ||
                  plain(
                    [m.snapshot.label, m.snapshot.lot, m.snapshot.supplier, m.snapshot.code].join(' '),
                  ).includes(plain(term)),
              )}
            />
          ) : results.length ? (
            results.map((s) => <SupplyRow key={s.id} item={s} history={history} />)
          ) : (
            <Empty icon={Boxes} title={tab === 'low' ? 'Pas d’alerte' : 'Aucun lot dans cette vue'}>
              Les lots au seuil minimum ou à moins de 30 jours de leur date de péremption sont signalés
              ici.
            </Empty>
          )}
        </div>
      </section>
      {add && <SupplyForm onClose={() => setAdd(false)} />}
    </>
  )
}

export function PatientStockHistory({ id }: { id: string }) {
  const { data, error } = useInventory()
  const entries = data?.history.filter((e) => e.patientId === id)
  if (error) return <ErrorBox error={error} />
  return entries?.length ? (
    <section className="panel pad inventory-trace">
      <h2>
        <Boxes size={18} />
        Lots utilisés
      </h2>
      <MovementRows history={entries} />
    </section>
  ) : null
}
