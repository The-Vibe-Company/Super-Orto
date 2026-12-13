import { useState } from 'react'
import { Check, Download, FileText, MailCheck, Printer, Tags } from 'lucide-react'
import { toast } from 'sonner'
import { formatDay, today } from '../../shared/dates'
import {
  letterBatchMax,
  letterChannels,
  type Letter,
  type LetterOverview,
  type LetterBatchAction,
} from '../../shared/letters'
import { ErrorBox, Modal } from '../components/Controls'
import { download } from '../lib/download'
import { api } from '../lib/api'
import { useAction, useWorkspace, useWrite } from './context'

const actions = [
  { id: 'print', title: 'Courriers PDF', Icon: FileText },
  { id: 'labels', title: 'Étiquettes', Icon: Tags },
  { id: 'deliver', title: 'Remise', Icon: MailCheck },
] as const
export function LetterBatch({ items, close }: { items: LetterOverview[]; close: () => void }) {
  const { url, clinic } = useWorkspace()
  const [snapshot] = useState(items)
  const [chosen, pick] = useState<string[]>([])
  const [action, choose] = useState<LetterBatchAction>('print')
  const [duplex, flip] = useState(true)
  const [offset, setOffset] = useState(0)
  const [channel, setChannel] = useState('Non précisé')
  const [day, date] = useState(today)
  const [confirm, approve] = useState(false)
  const [progress, mark] = useState(0)
  const { run, error, busy, setError } = useAction()
  const write = useWrite()
  const live = new Map(items.map((item) => [item.id, item.version]))
  const rows = snapshot.filter((l) => chosen.includes(l.id))
  const stale = rows.some((l) => live.get(l.id) !== l.version)
  const latest = rows.reduce((day, l) => (day < l.info.date ? l.info.date : day), '')
  const valid =
    !!chosen.length && !stale && (action !== 'deliver' || (confirm && day >= latest && day <= today()))
  const change = (ids: string[]) => {
    pick(ids)
    approve(false)
    setError('')
  }
  const stop = () => {
    if (!busy) close()
  }
  const selected =
    action === 'print'
      ? 'Télécharger les courriers'
      : action === 'labels'
        ? 'Télécharger les étiquettes'
        : 'Confirmer la remise'
  async function submit() {
    if (!valid) return
    const payload = { items: rows.map(({ id, version }) => ({ id, version })), action }
    if (action === 'deliver') {
      const res = await write<{ count: number }>('/letters/batch', 'POST', {
        ...payload,
        channel,
        day,
        confirmed: confirm,
      })
      toast.success(res.count === 1 ? 'Remise enregistrée' : res.count + ' remises enregistrées')
      close()
      return
    }
    mark(0)
    const { makeAddressLabels, makeLetterBatch } = await import('../lib/report')
    const file =
      action === 'print'
        ? await makeLetterBatch(
            clinic,
            (await api<{ letters: Letter[] }>(url + '/letters/batch', 'POST', payload)).letters,
            duplex,
            mark,
          )
        : await makeAddressLabels(
            (await api<{ labels: string[] }>(url + '/letters/batch', 'POST', payload)).labels,
            offset,
          )
    download(
      file,
      file.type,
      (action === 'print' ? 'courriers-' : 'etiquettes-correspondants-') + today() + '.pdf',
    )
    toast.success('PDF préparé. Aucune remise enregistrée.')
  }
  return (
    <Modal
      title="Impression groupée"
      icon={Printer}
      wide
      onClose={stop}
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={stop}>
            Fermer
          </button>
          <button className="btn" type="button" disabled={busy || !valid} onClick={() => run(submit)}>
            {action === 'deliver' ? <Check size={16} /> : <Download size={16} />}
            {busy && action === 'print' ? 'Préparation · ' + progress + ' / ' + rows.length : selected}
          </button>
        </>
      }
    >
      <div className="stack batch-desk">
        <p className="hint">
          Sélectionnez jusqu’à {letterBatchMax} courriers validés dans les résultats affichés. L’ordre
          reste le même pour les courriers et leurs étiquettes.
        </p>
        <div className="batch-count">
          <strong>
            {chosen.length} sur {snapshot.length} à remettre
          </strong>
          <button
            className="link"
            disabled={busy}
            onClick={() =>
              change(chosen.length ? [] : snapshot.slice(0, letterBatchMax).map((l) => l.id))
            }
          >
            {chosen.length
              ? 'Tout désélectionner'
              : snapshot.length > letterBatchMax
                ? 'Sélectionner les ' + letterBatchMax + ' premiers'
                : 'Tout sélectionner'}
          </button>
        </div>
        <div className="batch-letters">
          {snapshot.map((l) => {
            const checked = chosen.includes(l.id)
            return (
              <label key={l.id}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={
                    busy ||
                    (!checked && (chosen.length >= letterBatchMax || live.get(l.id) !== l.version))
                  }
                  onChange={(e) =>
                    change(e.target.checked ? [...chosen, l.id] : chosen.filter((id) => id !== l.id))
                  }
                />
                <span>
                  <b>{l.info.subject}</b>
                  <small>
                    {l.info.identity.split(' · ')[0]} · {formatDay(l.info.date)}
                  </small>
                </span>
                <span>{l.info.recipient}</span>
              </label>
            )
          })}
        </div>
        <div className="batch-options" role="group" aria-label="Opération groupée">
          {actions.map(({ id, title, Icon }) => (
            <button
              key={id}
              disabled={busy}
              aria-pressed={id === action}
              onClick={() => {
                choose(id)
                approve(false)
                setError('')
              }}
            >
              <Icon size={17} />
              {title}
            </button>
          ))}
        </div>
        {action === 'print' ? (
          <>
            <label className="batch-check">
              <input
                type="checkbox"
                disabled={busy}
                checked={duplex}
                onChange={(e) => flip(e.target.checked)}
              />
              Impression recto verso · commencer chaque courrier sur une feuille distincte
            </label>
            <p className="hint">
              Un PDF unique regroupe les destinataires choisis. Les pages blanches éventuelles séparent
              les courriers. Réservez ce document à l’impression interne et vérifiez les pages avant
              distribution.
            </p>
          </>
        ) : action === 'labels' ? (
          <>
            <div className="label-plan">
              <div>
                <label className="field">
                  Première étiquette disponible
                  <select
                    value={offset}
                    disabled={busy}
                    onChange={(e) => setOffset(Number(e.target.value))}
                  >
                    {Array.from({ length: 14 }, (_, index) => (
                      <option key={index} value={index}>
                        {index + 1} · Ligne {1 + Math.floor(index / 2)},{' '}
                        {index % 2 ? 'à droite' : 'à gauche'}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="hint">
                  A4 · 2 colonnes de 7 étiquettes de 99,1 × 38,1 mm. Imprimez à 100 %. Vérifiez les
                  adresses figées à la validation. Le nom des patients et le texte du courrier sont
                  exclus.
                </p>
              </div>
              <div aria-label="Position sur la première feuille">
                {Array.from({ length: 14 }, (_, index) => (
                  <button
                    key={index}
                    type="button"
                    aria-label={'Commencer à l’étiquette ' + (index + 1)}
                    aria-pressed={index === offset}
                    disabled={busy}
                    className={index >= offset && index < offset + rows.length ? 'used' : ''}
                    onClick={() => setOffset(index)}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="form-grid">
              <label className="field">
                Date de remise
                <input
                  disabled={busy}
                  type="date"
                  min={latest}
                  max={today()}
                  value={day}
                  onChange={(e) => {
                    date(e.target.value)
                    approve(false)
                  }}
                />
              </label>
              <label className="field">
                Canal
                <select
                  value={channel}
                  disabled={busy}
                  onChange={(e) => {
                    setChannel(e.target.value)
                    approve(false)
                  }}
                >
                  {letterChannels
                    .filter((c) => c !== 'Téléphone')
                    .map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                </select>
              </label>
            </div>
            <label className="batch-check">
              <input
                type="checkbox"
                disabled={busy || !rows.length}
                checked={confirm}
                onChange={(e) => approve(e.target.checked)}
              />
              Je confirme que les courriers cochés ont été remis par mes soins. Cette action met à jour
              leur suivi et ne les envoie pas.
            </label>
            {day && day < latest && (
              <ErrorBox error="La date de remise doit suivre ou correspondre à la date des courriers sélectionnés." />
            )}
          </>
        )}
        <ErrorBox
          error={
            stale
              ? 'La sélection a changé. Fermez la fenêtre puis vérifiez les courriers à remettre.'
              : error
          }
        />
      </div>
    </Modal>
  )
}
