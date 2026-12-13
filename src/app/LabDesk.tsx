import { useState } from 'react'
import { Check, FileText, History, PackageOpen, Truck } from 'lucide-react'
import { toast } from 'sonner'
import { labStates, type LabChange, type LabOrder } from '../../shared/operations'
import { formatDay, today } from '../../shared/dates'
import { patientName, reference } from '../../shared/models'
import { ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { downloadReport } from './Reports'

export function LabJournal({ item, onClose }: { item: LabOrder; onClose: () => void }) {
  const { data = [], error, isPending } = useLiveResource<LabChange[]>('/lab/' + item.id + '/changes')
  return (
    <Modal title="Historique de la commande" icon={History} onClose={onClose}>
      {isPending ? (
        <Working />
      ) : error ? (
        <ErrorBox error={error} />
      ) : (
        <div className="lab-history">
          {data.map(({ version, data: o, author, changedAt }, i) => {
            const prior = data[i + 1]?.data
            return (
              <article key={version}>
                <span>{version}</span>
                <div>
                  <h3>{labStates[o.status]}</h3>
                  <small>
                    {formatDay(changedAt, 'd LLL yyyy à HH:mm')} · {author ?? 'Compte supprimé'}
                  </small>
                  <p>
                    {o.product} · {o.supplier}
                  </p>
                  <p>
                    Retour{' '}
                    {prior && prior.due !== o.due
                      ? 'reporté du ' + formatDay(prior.due) + ' au'
                      : 'prévu le'}{' '}
                    {formatDay(o.due)}
                  </p>
                  {!!o.reference && <p>Réf. {o.reference}</p>}
                  {!!o.tracking && <p>Suivi colis · {o.tracking}</p>}
                  {(o.lot || o.serial) && (
                    <p>
                      {[o.lot && 'Lot ' + o.lot, o.serial && 'N° ' + o.serial]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                  {prior && o.visitId !== prior.visitId && <p>Rendez-vous associé modifié</p>}
                  {o.comment && <p className="hint">{o.comment}</p>}
                </div>
              </article>
            )
          })}
          {!!data.length && data.at(-1)!.version > 1 && (
            <p className="hint">
              Les révisions antérieures au premier état conservé ne sont pas disponibles.
            </p>
          )}
        </div>
      )}
    </Modal>
  )
}

export function LabShipment({ orders, onClose }: { orders: LabOrder[]; onClose: () => void }) {
  const { clinic, identity, patients } = useWorkspace()
  const people = new Map(patients.map((p) => [p.id, p]))
  const [pending] = useState(() =>
    orders.filter(
      (o) => o.status === 'planned' && people.has(o.patientId) && !people.get(o.patientId)!.archivedAt,
    ),
  )
  const vendors = [...new Set(pending.map((o) => o.supplier))]
  const [vendor, change] = useState(vendors[0])
  const [keys, choose] = useState<string[]>([])
  const [tracking, set] = useState('')
  const write = useWrite()
  const { run, error, busy } = useAction()
  const options = pending.filter((o) => o.supplier === vendor)
  const selected = options.filter((o) => keys.includes(o.id))
  const valid = selected.length > 0 && selected.length <= 100
  function pdf() {
    return run(() =>
      downloadReport(
        {
          title: 'Bordereau de laboratoire',
          subtitle: vendor,
          clinic,
          author: identity.user.name,
          blocks: [
            {
              text:
                selected.length +
                (selected.length > 1 ? ' commandes' : ' commande') +
                (tracking ? ' · Suivi colis ' + tracking : ''),
              highlight: true,
            },
            {
              columns: ['Dossier', 'Dispositif', 'Référence', 'Retour prévu'],
              widths: [1, 2.1, 1.3, 1.2],
              rows: selected.map((o) => [
                reference(people.get(o.patientId)!.number),
                o.product,
                o.reference || '—',
                formatDay(o.due),
              ]),
            },
            ...(clinic.settings.address
              ? [{ heading: 'Retour au cabinet', text: clinic.settings.address }]
              : []),
          ],
          notice: 'Bordereau fictif · Aucun envoi effectué',
        },
        'super-orto-envoi-laboratoire-' + today(),
      ),
    )
  }
  function save() {
    void run(async () => {
      await write('/lab/ship', 'POST', {
        tracking,
        orders: selected.map((o) => ({ id: o.id, version: o.version })),
      })
      toast.success(
        'Envoi renseigné · ' + selected.length + (selected.length > 1 ? ' commandes' : ' commande'),
      )
      onClose()
    })
  }
  return (
    <Modal
      title="Préparer un envoi"
      icon={Truck}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" type="button" disabled={!valid || busy} onClick={pdf}>
            <FileText size={16} />
            Bordereau PDF
          </button>
          <button className="btn" type="button" disabled={!valid || busy} onClick={save}>
            <Check size={16} />
            Marquer l’envoi
          </button>
        </>
      }
    >
      <div className="stack">
        <p className="hint">
          Un seul laboratoire par envoi. Le bordereau indique les numéros de dossier, sans inclure
          automatiquement les noms des patients. Vérifiez les références libres avant impression.
        </p>
        <div className="form-grid">
          <label className="field">
            Laboratoire destinataire
            <select
              value={vendor}
              onChange={(e) => {
                change(e.target.value)
                choose([])
                set('')
              }}
            >
              {vendors.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="field">
            N° de suivi du colis
            <input
              value={tracking}
              onChange={(e) => set(e.target.value)}
              maxLength={100}
              placeholder="Facultatif"
            />
          </label>
        </div>
        <div className="deposit-select">
          <button
            className="link"
            onClick={() => choose(keys.length === options.length ? [] : options.map((o) => o.id))}
          >
            {keys.length === options.length ? 'Tout désélectionner' : 'Tout sélectionner'} (
            {options.length})
          </button>
          {options.map((o) => (
            <label key={o.id}>
              <input
                type="checkbox"
                checked={keys.includes(o.id)}
                onChange={() =>
                  choose(keys.includes(o.id) ? keys.filter((id) => id !== o.id) : [...keys, o.id])
                }
              />
              <span>
                {o.product}
                <small>
                  {patientName(people.get(o.patientId)!)} ·{' '}
                  {o.reference || reference(people.get(o.patientId)!.number)}
                </small>
              </span>
              <b>{formatDay(o.due)}</b>
            </label>
          ))}
        </div>
        {keys.length > 100 && <p className="warning-line">Limitez le bordereau à 100 commandes.</p>}
        <p className="warning-line">
          « Marquer l’envoi » passe les commandes cochées en fabrication et enregistre le numéro de suivi
          saisi. Vous restez responsable de l’expédition.
        </p>
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}
export function LabSummary({
  orders,
  review,
  view,
}: {
  orders: LabOrder[]
  review: number
  view: (key: string) => void
}) {
  const { patients } = useWorkspace()
  const active = new Set(patients.filter((p) => !p.archivedAt).map((p) => p.id))
  const ready = orders.filter((o) => o.status === 'planned' && active.has(o.patientId))
  const [ship, show] = useState(false)
  const coming = orders.filter((o) => ['ordered', 'retry'].includes(o.status))
  const todayDue = coming.filter((o) => o.due === today())
  return (
    <div className="lab-studio">
      <div className="ops-snapshot">
        <div className="panel ops-feature">
          <i className="mini-room digital" aria-hidden="true" />
          <div>
            <small>Expéditions</small>
            <strong>{ready.length} à envoyer</strong>
            <div className="button-row">
              <button
                type="button"
                className="btn light sm"
                disabled={!ready.length}
                onClick={() => show(true)}
              >
                <PackageOpen size={16} />
                Préparer un envoi
              </button>
            </div>
          </div>
        </div>
        <div className="panel ops-stats">
          <button onClick={() => view('check')}>
            <span>À vérifier</span>
            <strong>{review}</strong>
            <small>Délais ou séance</small>
          </button>
          <button onClick={() => view('incoming')}>
            <span>En fabrication</span>
            <strong>{coming.length}</strong>
            <small>
              {todayDue.length} retour{todayDue.length > 1 ? 's' : ''} ce jour
            </small>
          </button>
          <button onClick={() => view('received')}>
            <span>Au cabinet</span>
            <strong>{orders.filter((o) => o.status === 'received').length}</strong>
            <small>En attente de remise</small>
          </button>
        </div>
      </div>
      {ship && <LabShipment orders={orders} onClose={() => show(false)} />}
    </div>
  )
}
