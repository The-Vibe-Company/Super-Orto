import { useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Check,
  ClipboardList,
  Download,
  FileText,
  PackageCheck,
  QrCode,
  Search,
} from 'lucide-react'
import { toast } from 'sonner'
import { countNumber, lotCode, type InventoryCount, type Supply } from '../../shared/operations'
import { plain } from '../../shared/models'
import { formatDay, today } from '../../shared/dates'
import { csv } from '../../shared/tabular'
import { download } from '../lib/download'
import { stockTarget } from '../lib/stockRoute'
import { Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { downloadReport } from './Reports'
import '../styles/stock-counts.css'

export function matchesSupply(s: Supply, input: string) {
  if (!input.trim()) return true
  if (input.startsWith(location.origin + '/app/stock?')) {
    const target = stockTarget(new URL(input).searchParams)
    if (target) return target.id === s.id
  }
  return plain([s.label, s.supplier, s.code, s.lot, s.location, lotCode(s)].join(' ')).includes(
    plain(input),
  )
}
export function SupplyLabels({ items, onClose }: { items: Supply[]; onClose: () => void }) {
  const { clinic } = useWorkspace()
  const [choices] = useState(items)
  const [term, search] = useState('')
  const [pick, setPick] = useState<string[]>(() =>
    choices.length <= 120 ? choices.map((s) => s.id) : [],
  )
  const selected = choices.filter((s) => pick.includes(s.id))
  const options = choices.filter((s) => matchesSupply(s, term))
  const all = options.length > 0 && options.every((s) => pick.includes(s.id))
  const { error, busy, run } = useAction()
  function print() {
    void run(async () => {
      const { makeLabels } = await import('../lib/report')
      const file = await makeLabels(clinic, selected)
      download(file, file.type, 'super-orto-etiquettes-' + today() + '.pdf')
      toast.success('Étiquettes téléchargées')
      onClose()
    })
  }
  return (
    <Modal
      title="Étiquettes de stock"
      icon={QrCode}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <span className="label-count">
            {pick.length} lot{pick.length > 1 ? 's' : ''} · {Math.ceil(pick.length / 24)} page
            {pick.length > 24 ? 's' : ''}
          </span>
          <button
            className="btn"
            disabled={busy || !selected.length || selected.length > 120}
            onClick={print}
          >
            <Download size={15} />
            Étiquettes PDF
          </button>
        </>
      }
    >
      <div className="stack">
        <p className="hint">
          Scannez une étiquette avec l’appareil photo du téléphone pour ouvrir le lot après connexion.
          Impression A4 à 100 %, 24 étiquettes par page.
        </p>
        <label className="search-field">
          <Search size={16} />
          <input
            aria-label="Filtrer les étiquettes"
            value={term}
            type="search"
            onChange={(e) => search(e.target.value)}
            placeholder="Nom, lot, emplacement…"
          />
        </label>
        <div className="deposit-select">
          <button
            className="link"
            disabled={!options.length}
            onClick={() =>
              setPick(
                all
                  ? pick.filter((id) => !options.some((s) => s.id === id))
                  : [...new Set([...pick, ...options.map((s) => s.id)])],
              )
            }
          >
            {all ? 'Désélectionner' : 'Sélectionner'} la liste ({options.length})
          </button>
          {options.map((s) => (
            <label key={s.id}>
              <input
                type="checkbox"
                checked={pick.includes(s.id)}
                onChange={() =>
                  setPick(pick.includes(s.id) ? pick.filter((id) => id !== s.id) : [...pick, s.id])
                }
              />
              <span>
                {s.label}
                <small>{[s.lot, s.location, lotCode(s)].filter(Boolean).join(' · ')}</small>
              </span>
            </label>
          ))}
        </div>
        {pick.length > 120 && <p className="warning-line">Limitez la planche à 120 étiquettes.</p>}
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}

export function CountEditor({
  items,
  onClose,
  onSaved,
}: {
  items: Supply[]
  onClose: () => void
  onSaved: () => void
}) {
  const [rows] = useState(items)
  const { error, run, busy } = useAction()
  const write = useWrite()
  const [review, check] = useState(false)
  const [quantities, set] = useState<Record<string, string>>({})
  const [term, search] = useState('')
  const [memo, note] = useState('')
  const entries = rows
    .filter((s) => quantities[s.id]?.length)
    .map((s) => ({ id: s.id, version: s.version, actual: Number(quantities[s.id]) }))
  const changed = entries.filter((e) => e.actual !== rows.find((s) => s.id === e.id)!.quantity)
  const options = rows.filter((s) => (review ? quantities[s.id]?.length : matchesSupply(s, term)))
  const invalid = entries.some((e) => !Number.isInteger(e.actual) || e.actual < 0 || e.actual > 1000000)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!entries.length || entries.length > 500 || invalid) return
    if (!review) {
      check(true)
      return
    }
    void run(async () => {
      const result = await write<{ number: number; changed: number }>('/inventory/counts', 'POST', {
        memo,
        entries,
      })
      toast.success(
        'Comptage ' + countNumber(result.number) + ' · ' + result.changed + ' écart(s) enregistré(s)',
      )
      onSaved()
    })
  }
  return (
    <Modal
      title={review ? 'Vérifier le comptage' : 'Nouveau comptage'}
      wide
      icon={ClipboardList}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button
            className="btn light"
            type="button"
            disabled={busy}
            onClick={() => (review ? check(false) : onClose())}
          >
            {review ? 'Corriger' : 'Fermer'}
          </button>
          <button
            className="btn"
            type="submit"
            form="count-book"
            disabled={busy || !entries.length || entries.length > 500 || invalid}
          >
            {review ? <Check size={16} /> : <ArrowRight size={16} />}
            {review ? 'Valider le comptage' : 'Vérifier les quantités'}
          </button>
        </>
      }
    >
      <form className="stack" id="count-book" onSubmit={submit}>
        <div className="count-status">
          <span>
            <b>
              {entries.length} / {rows.length}
            </b>{' '}
            lots comptés
          </span>
          <span>
            <b>{changed.length}</b> écart{changed.length > 1 ? 's' : ''}
          </span>
          <progress max={rows.length} value={entries.length} aria-label="Progression du comptage" />
        </div>
        {review ? (
          <p className="warning-line">
            Seuls les lots renseignés sont concernés. Les écarts seront inscrits dans les mouvements,
            avec la quantité constatée comme nouveau solde.
          </p>
        ) : (
          <>
            <p className="hint">
              Laissez un champ vide pour ignorer ce lot. Saisissez zéro si le stock est épuisé. Les
              quantités restent en mémoire quand vous filtrez la liste.
            </p>
            <label className="search-field">
              <Search size={16} />
              <input
                type="search"
                aria-label="Filtrer le comptage"
                value={term}
                onChange={(e) => search(e.target.value)}
                placeholder="Produit, référence, emplacement ou QR…"
              />
            </label>
          </>
        )}
        <section>
          {options.map((s) => {
            const diff = quantities[s.id]?.length ? Number(quantities[s.id]) - s.quantity : 0
            return (
              <div key={s.id} className="count-line">
                <span>
                  {s.label}
                  <small>{[s.lot, s.location].filter(Boolean).join(' · ') || lotCode(s)}</small>
                </span>
                <span>
                  {s.quantity} {s.unit}
                  <small>Stock attendu</small>
                </span>
                {review ? (
                  <span>
                    {quantities[s.id]} {s.unit}
                    <small>Compté</small>
                  </span>
                ) : (
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={1000000}
                    aria-label={'Quantité comptée · ' + s.label + ' ' + s.lot}
                    value={quantities[s.id] ?? ''}
                    onChange={(e) => set({ ...quantities, [s.id]: e.target.value })}
                    placeholder="—"
                  />
                )}
                <b className={diff === 0 ? '' : diff > 0 ? 'plus' : 'less'}>
                  {diff > 0 ? '+' : ''}
                  {quantities[s.id]?.length ? diff : '—'}
                </b>
              </div>
            )
          })}
          {!options.length && <p className="hint">Aucun lot ne correspond à ce filtre.</p>}
        </section>
        <label className="field">
          Note du comptage
          <input
            name="memo"
            readOnly={review}
            value={memo}
            onChange={(e) => note(e.target.value)}
            maxLength={300}
            placeholder="Facultatif"
          />
        </label>
        {entries.length > 500 && <p className="warning-line">Limitez le comptage à 500 lots.</p>}
        {invalid && (
          <p className="warning-line">Indiquez des quantités entières entre 0 et 1 000 000.</p>
        )}
        <ErrorBox error={error} />
      </form>
    </Modal>
  )
}

export function Counts() {
  const { clinic, identity } = useWorkspace()
  const { data = [], error, isPending } = useLiveResource<InventoryCount[]>('/inventory/counts')
  const { run, error: notice, busy } = useAction()
  function exportCount(c: InventoryCount, pdf: boolean) {
    const filename = 'super-orto-' + countNumber(c.number)
    const columns = ['Produit', 'Lot', 'Unité', 'Attendu', 'Compté', 'Écart']
    const rows = c.entries.map((s) => [
      s.label,
      s.lot,
      s.unit,
      String(s.expected),
      String(s.actual),
      String(s.actual - s.expected),
    ])
    if (!pdf) {
      download(csv([columns, ...rows]), 'text/csv;charset=utf-8', filename + '.csv')
      return
    }
    void run(() =>
      downloadReport(
        {
          title: 'Comptage ' + countNumber(c.number),
          subtitle:
            formatDay(c.createdAt, 'dd/LL/yyyy à HH:mm') + ' · ' + (c.author || 'Compte supprimé'),
          clinic,
          author: identity.user.name,
          blocks: [
            { columns, rows, widths: [1.9, 1.3, 1, 1, 1, 0.85] },
            ...(c.memo ? [{ heading: 'Note', text: c.memo }] : []),
          ],
        },
        filename,
      ),
    )
  }
  if (isPending) return <Working />
  if (error) return <ErrorBox error={error} />
  if (!data.length)
    return (
      <Empty icon={PackageCheck} title="Aucun comptage">
        Relevez vos quantités physiques, vérifiez les écarts et retrouvez chaque inventaire ici.
      </Empty>
    )
  return (
    <div className="count-log">
      <ErrorBox error={notice} />
      {data.map((c) => {
        const n = c.entries.filter((s) => s.actual !== s.expected).length
        return (
          <article key={c.id}>
            <div className="section-title">
              <div>
                <h3>
                  {countNumber(c.number)} · {formatDay(c.createdAt, 'd LLL yyyy à HH:mm')}
                </h3>
                <p className="hint">
                  {c.author || 'Compte supprimé'} · {c.entries.length} lot(s) · {n} écart(s)
                </p>
              </div>
              <div className="button-row">
                <button type="button" className="btn light sm" onClick={() => exportCount(c, false)}>
                  <Download size={15} />
                  CSV
                </button>
                <button
                  type="button"
                  className="btn light sm"
                  disabled={busy}
                  onClick={() => exportCount(c, true)}
                >
                  <FileText size={15} />
                  Comptage PDF
                </button>
              </div>
            </div>
            {c.memo && <p className="hint">{c.memo}</p>}
            <details>
              <summary>Voir les quantités</summary>
              {c.entries.map((s) => (
                <div key={s.id} className="count-line">
                  <span>
                    {s.label}
                    <small>{[s.lot, s.location].filter(Boolean).join(' · ')}</small>
                  </span>
                  <span>
                    {s.expected} {s.unit}
                    <small>Attendu</small>
                  </span>
                  <span>
                    {s.actual} {s.unit}
                    <small>Compté</small>
                  </span>
                  <b className={s.actual === s.expected ? '' : s.actual > s.expected ? 'plus' : 'less'}>
                    {s.actual > s.expected ? '+' : ''}
                    {s.actual - s.expected}
                  </b>
                </div>
              ))}
            </details>
          </article>
        )
      })}
    </div>
  )
}
