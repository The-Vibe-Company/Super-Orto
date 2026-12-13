import { LabJournal, LabSummary } from './LabDesk'
import { useSectionView } from './context'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  History,
  ArrowRight,
  CalendarCheck,
  Check,
  ClipboardList,
  Download,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  TriangleAlert,
  Truck,
} from 'lucide-react'
import { toast } from 'sonner'
import { dateLabel, formatDay, now, today } from '../../shared/dates'
import { matchesPatient, patientName, plain, reference, type PatientSummary } from '../../shared/models'
import {
  labInfo,
  labKeys,
  labOpen,
  labStates,
  type LabState,
  type LabOrder,
} from '../../shared/operations'
import { isSkipped, timeText, type Visit } from '../../shared/planning'
import { Avatar, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { PatientPicker } from './PatientPicker'
import { useVisits } from './usePlanning'
import { downloadReport } from './Reports'
import { TaskForm } from './Tasks'
import '../styles/operations.css'

export function useLab() {
  const resource = useLiveResource<LabOrder[]>('/lab')
  return { ...resource, orders: resource.data || [] }
}
const statusTone: Record<LabState, string> = {
  planned: 'status-scheduled',
  ordered: 'status-seated',
  retry: 'status-missed',
  received: 'status-confirmed',
  delivered: 'status-done',
  cancelled: 'status-cancelled',
}
const transitions: Partial<Record<LabState, [LabState, string]>> = {
  planned: ['ordered', 'Marquer envoyé'],
  ordered: ['received', 'Réceptionner'],
  retry: ['received', 'Réceptionner'],
  received: ['delivered', 'Marquer remis'],
}
function LabForm({
  item: initial,
  patient,
  onClose,
}: {
  item?: LabOrder
  patient?: PatientSummary
  onClose: () => void
}) {
  const [item] = useState(initial)
  const [patientId, choose] = useState(patient?.id || item?.patientId || null)
  const { visits } = useVisits()
  const { orders } = useLab()
  const { run, error, setError, busy } = useAction()
  const write = useWrite()
  const [visitId, setVisit] = useState(item?.visitId || '')
  const [due, setDue] = useState(item?.due || now().plus({ days: 10 }).toISODate()!)
  const choices = visits.filter(
    (v) =>
      v.patientId &&
      v.patientId === patientId &&
      (v.id === item?.visitId || (!isSkipped(v) && v.day >= today() && v.status !== 'done')),
  )
  const linked = choices.find((v) => v.id === visitId)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!patientId) {
      setError('Choisissez un patient avant de continuer.')
      return
    }
    const order = {
      ...Object.fromEntries(new FormData(e.currentTarget)),
      patientId,
      visitId: visitId || null,
      due,
    }
    void run(async () => {
      if (item) await write('/lab/' + item.id, 'PUT', { order, version: item.version })
      else await write('/lab', 'POST', order)
      onClose()
      toast.success(item ? 'Commande mise à jour' : 'Commande ajoutée au suivi')
    })
  }
  return (
    <Modal
      title={item ? 'Modifier la commande' : 'Nouvelle commande'}
      icon={Truck}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Fermer
          </button>
          <button className="btn" form="lab-form" type="submit" disabled={busy}>
            <Check size={16} />
            Enregistrer
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit} id="lab-form">
        <PatientPicker
          value={patientId}
          choose={(value) => {
            choose(value)
            setVisit('')
          }}
          disabled={!!item || !!patient}
        />
        <label className="field">
          Dispositif
          <input
            name="product"
            required
            maxLength={150}
            defaultValue={item?.product}
            placeholder="Ex. Série d’aligneurs"
            list="products"
          />
        </label>
        <label className="field">
          Laboratoire
          <input
            name="supplier"
            required
            maxLength={130}
            defaultValue={item?.supplier}
            list="suppliers"
          />
        </label>
        <datalist id="products">
          {[...new Set(orders.map((o) => o.product))].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </datalist>
        <datalist id="suppliers">
          {[...new Set(orders.map((o) => o.supplier))].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </datalist>
        <label className="field">
          Référence
          <input name="reference" maxLength={90} defaultValue={item?.reference} />
        </label>
        <label className="field">
          État
          <select name="status" defaultValue={item?.status}>
            {labKeys.map((k) => (
              <option key={k} value={k}>
                {labStates[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Retour prévu
          <input
            type="date"
            required
            min="1900-01-01"
            max="2100-12-31"
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
        </label>
        <label className="field">
          Rendez-vous lié
          <select value={visitId} onChange={(e) => setVisit(e.target.value)}>
            <option value="">Aucun</option>
            {choices.map((v) => (
              <option key={v.id} value={v.id}>
                {formatDay(v.day)} · {timeText(v.minute)} · {v.kind}
                {isSkipped(v) ? ' (annulé ou manqué)' : ''}
              </option>
            ))}
          </select>
        </label>
        {linked && linked.day < due && (
          <p className="warning-line full">
            <TriangleAlert size={16} />
            Le rendez-vous précède le retour prévu.
          </p>
        )}
        <label className="field">
          N° de lot
          <input name="lot" defaultValue={item?.lot} maxLength={90} placeholder="Facultatif" />
        </label>
        <label className="field">
          N° de série
          <input name="serial" defaultValue={item?.serial} maxLength={100} placeholder="Facultatif" />
        </label>
        <label className="field full">
          N° de suivi du colis
          <input
            name="tracking"
            defaultValue={item?.tracking}
            maxLength={100}
            placeholder="Facultatif"
          />
        </label>
        <label className="field full">
          Indications pour la commande
          <textarea name="comment" maxLength={1500} defaultValue={item?.comment} />
        </label>
        <p className="hint full">
          Suivi interne. Les changements de statut ne contactent pas le laboratoire.
        </p>
        <div className="full">
          <ErrorBox error={error} />
        </div>
      </form>
    </Modal>
  )
}
function LabCard({
  order: o,
  person: p,
  visits,
}: {
  order: LabOrder
  person: PatientSummary
  visits: Visit[]
}) {
  const {
    clinic,
    identity: { user },
  } = useWorkspace()
  const write = useWrite()
  const { busy, run, error } = useAction()
  const [dialog, setDialog] = useState('')
  const { appointment, warning } = labInfo(o, visits)
  const next = transitions[o.status]
  function advance() {
    if (!next) return
    const order = {
      product: o.product,
      supplier: o.supplier,
      reference: o.reference,
      tracking: o.tracking,
      lot: o.lot,
      serial: o.serial,
      due: o.due,
      status: next[0],
      comment: o.comment,
      patientId: o.patientId,
      visitId: o.visitId,
    }
    void run(async () => {
      await write('/lab/' + o.id, 'PUT', { order, version: o.version })
      toast.success('Commande · ' + labStates[order.status])
    })
  }
  function report() {
    return run(() =>
      downloadReport(
        {
          title: 'Bon de laboratoire',
          subtitle: reference(p.number) + ' · ' + o.supplier,
          clinic,
          author: user.name,
          blocks: [
            { heading: 'Dispositif', text: o.product, highlight: true },
            {
              heading: 'Suivi',
              text: [
                'Référence · ' + (o.reference || 'Non renseignée'),
                'Retour prévu le ' + formatDay(o.due),
                o.tracking && 'Suivi colis · ' + o.tracking,
                o.lot && 'Lot · ' + o.lot,
                o.serial && 'Numéro de série · ' + o.serial,
                appointment && 'Rendez-vous le ' + formatDay(appointment.day),
              ]
                .filter(Boolean)
                .join('\n'),
            },
            ...(o.comment ? [{ heading: 'Indications', text: o.comment }] : []),
          ],
          notice: 'Bon fictif · Aucune commande transmise',
        },
        'super-orto-labo-' + reference(p.number),
      ),
    )
  }
  return (
    <article className="panel lab-card">
      <div className="case-head">
        <Link className="person" to={'/app/patients/' + p.id + '?onglet=laboratoire'}>
          <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={36} />
          <div>
            <b>{patientName(p)}</b>
            <small>{o.supplier}</small>
          </div>
        </Link>
        <span className={'badge ' + statusTone[o.status]}>{labStates[o.status]}</span>
      </div>
      <div>
        <h3>{o.product}</h3>
        {o.reference && <p className="hint">{o.reference}</p>}
      </div>
      <div className="lab-dates">
        <span>
          <Truck size={15} />
          Retour · {dateLabel(o.due)}
          {o.due < today() || o.due === today() ? ' (' + formatDay(o.due) + ')' : ''}
        </span>
        {appointment && (
          <Link to={'/app/agenda?vue=jour&date=' + appointment.day}>
            <CalendarCheck size={15} />
            Séance · {formatDay(appointment.day)} à {timeText(appointment.minute)}
            <ArrowRight size={14} />
          </Link>
        )}
      </div>
      {warning && (
        <p className="warning-line">
          <TriangleAlert size={16} />
          {warning}
        </p>
      )}
      {(o.lot || o.serial || o.tracking) && (
        <p className="lab-ids">
          {[o.lot && 'Lot ' + o.lot, o.serial && 'N° ' + o.serial, o.tracking && 'Colis ' + o.tracking]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {o.comment && (
        <details>
          <summary>Indications</summary>
          <p>{o.comment}</p>
        </details>
      )}
      <ErrorBox error={error} />
      <div className="button-row">
        {next && !p.archivedAt && (
          <button className="btn sm" onClick={advance} disabled={busy}>
            <PackageCheck size={15} />
            {next[1]}
          </button>
        )}
        {!p.archivedAt && (
          <button
            className="icon-btn"
            aria-label="Modifier la commande"
            title="Modifier"
            onClick={() => setDialog('edit')}
          >
            <Pencil size={16} />
          </button>
        )}
        <button
          className="icon-btn"
          aria-label="Télécharger le bon PDF"
          title="Bon de laboratoire"
          disabled={busy}
          onClick={report}
        >
          <Download size={16} />
        </button>
        <button
          className="icon-btn"
          aria-label="Historique de la commande"
          title="Historique de la commande"
          onClick={() => setDialog('history')}
        >
          <History size={16} />
        </button>
        {!p.archivedAt && labOpen(o) && (
          <button
            className="icon-btn"
            aria-label="Créer une tâche de laboratoire"
            title="Créer une tâche"
            onClick={() => setDialog('task')}
          >
            <ClipboardList size={17} />
          </button>
        )}
      </div>
      {dialog === 'history' && <LabJournal item={o} onClose={() => setDialog('')} />}
      {dialog === 'edit' && <LabForm key={o.id} item={o} onClose={() => setDialog('')} />}
      {dialog === 'task' && (
        <TaskForm
          draft={{
            patientId: p.id,
            category: 'Laboratoire',
            title: ('Suivre la commande · ' + o.product).slice(0, 180),
            dueOn: o.due,
          }}
          onClose={() => setDialog('')}
        />
      )}
    </article>
  )
}
export function VisitLab({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const { orders } = useLab()
  const relevant = orders.filter((o) => o.visitId === visit.id && labOpen(o))
  return relevant.length ? (
    <div className="visit-lab">
      {relevant.map((o) => (
        <Link
          onClick={onClose}
          className={o.status === 'received' ? 'inline-icon' : 'warning-line'}
          key={o.id}
          to={'/app/patients/' + o.patientId + '?onglet=laboratoire'}
        >
          <PackageCheck size={17} />
          {o.product} · {labStates[o.status]}
          <ArrowRight size={15} />
        </Link>
      ))}
    </div>
  ) : null
}
export function Lab({ patient }: { patient?: PatientSummary }) {
  const { orders, error, isPending } = useLab()
  const { visits, people } = useVisits()
  const [add, setAdd] = useState(false),
    [filter, setFilter] = useSectionView(['open', 'check', 'closed', 'received', 'incoming', 'send']),
    [vendor, changeVendor] = useState(''),
    [term, setTerm] = useState('')
  const all = orders.filter((o) => !patient || o.patientId === patient.id)
  const active = all.filter(labOpen),
    warnings = active.filter((o) => labInfo(o, visits).warning)
  const received = active.filter((o) => o.status === 'received')
  const vendors = [...new Set(all.map((o) => o.supplier))].sort((a, b) => a.localeCompare(b, 'fr'))
  const incoming = active.filter((o) => ['ordered', 'retry'].includes(o.status))
  const pending = active.filter((o) => o.status === 'planned')
  const list = (
    filter === 'incoming'
      ? incoming
      : filter === 'send'
        ? pending
        : filter === 'closed'
          ? all.filter((o) => !labOpen(o)).reverse()
          : filter === 'check'
            ? warnings
            : filter === 'received'
              ? received
              : active
  ).filter((o) => {
    const p = people.get(o.patientId)
    return (
      p &&
      (!vendor || vendor === o.supplier) &&
      (matchesPatient(p, term) ||
        plain([o.product, o.supplier, o.reference, o.serial, o.lot, o.tracking].join(' ')).includes(
          plain(term),
        ))
    )
  })
  return (
    <>
      <div className={patient ? 'section-title' : 'page-title'}>
        <div>
          {patient ? <h2>Laboratoire</h2> : <h1>Laboratoire</h1>}
          <p className="hint">Commandes, retours et rendez-vous associés.</p>
        </div>
        {!patient?.archivedAt && (
          <button className="btn" onClick={() => setAdd(true)}>
            <Plus size={16} />
            Nouvelle commande
          </button>
        )}
      </div>
      {!patient && (
        <LabSummary
          orders={all}
          review={warnings.length}
          view={(key) => {
            setFilter(key)
            setTerm('')
            changeVendor('')
          }}
        />
      )}
      <div className="panel ops-tools">
        <div className="tab-row">
          {[
            ['open', 'En cours', active.length],
            ['check', 'À vérifier', warnings.length],
            ['send', 'À envoyer', pending.length],
            ['incoming', 'En fabrication', incoming.length],
            ['received', 'Au cabinet', received.length],
            ['closed', 'Terminées', all.length - active.length],
          ].map(([k, label, n]) => (
            <button aria-pressed={filter === k} key={k} onClick={() => setFilter(String(k))}>
              {label}
              <span>{n}</span>
            </button>
          ))}
        </div>
        <div className="list-filters">
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label="Chercher une commande"
              type="search"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Patient, dispositif, lot, série ou colis…"
            />
          </label>
          {(vendors.length > 1 || !!vendor) && (
            <select
              aria-label="Filtrer par laboratoire"
              value={vendor}
              onChange={(e) => changeVendor(e.target.value)}
            >
              <option value="">Tous les laboratoires</option>
              {vendors.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          )}
        </div>
      </div>
      {isPending ? (
        <Working />
      ) : error ? (
        <ErrorBox error={error} />
      ) : list.length ? (
        <div className="lab-grid">
          {list.map((o) => (
            <LabCard order={o} person={people.get(o.patientId)!} visits={visits} key={o.id} />
          ))}
        </div>
      ) : (
        <section className="panel">
          <Empty
            icon={PackageCheck}
            title={filter === 'check' ? 'Aucune livraison à vérifier' : 'Aucune commande dans cette vue'}
          >
            Les retards et les livraisons prévues après une séance sont signalés automatiquement.
          </Empty>
        </section>
      )}
      {add && <LabForm patient={patient} onClose={() => setAdd(false)} />}
    </>
  )
}
