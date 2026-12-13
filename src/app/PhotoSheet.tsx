import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, Download, FilePlus2, GalleryThumbnails, X } from 'lucide-react'
import { toast } from 'sonner'
import { formatDay, today } from '../../shared/dates'
import { patientName, reference } from '../../shared/models'
import type { FileInfo } from '../../shared/media'
import type { PhotoHistory } from '../../shared/annotations'
import { openPicture, pictureData } from '../lib/drawing'
import { api } from '../lib/api'
import { download } from '../lib/download'
import type { ReportBlock } from '../lib/report'
import { ErrorBox, Modal } from '../components/Controls'
import { useAction, useWorkspace } from './context'
import '../styles/photo-sheet.css'
const limit = 12
type PageImage = { id: string; label: string; file: FileInfo }
const prepare = (f: FileInfo): PageImage => ({ id: f.id, label: f.title, file: f })

export default function PhotoSheet({
  photos,
  chosen,
  path,
  patientId,
  onClose,
  archived,
}: {
  photos: FileInfo[]
  chosen: FileInfo[]
  path: string
  patientId: string
  onClose: () => void
  archived: boolean
}) {
  const { identity, clinic, url, patients, refresh } = useWorkspace()
  const patient = patients.find((p) => p.id === patientId)
  const { busy, run, error } = useAction()
  const [images, set] = useState(() =>
    (chosen.length ? chosen : photos.slice(0, 6).reverse()).map(prepare),
  )
  const [title, name] = useState('Planche photographique')
  const [annotated, apply] = useState(false)
  const [save, keep] = useState(false)
  const [columns, choose] = useState(2)
  const [notes, edit] = useState('')
  const [progress, tick] = useState(0)
  const hasNotes = images.some((i) => i.file.revision)
  function remove(id: string) {
    set(images.filter((m) => m.id !== id))
  }
  function move(i: number, by: number) {
    const next = [...images]
    next.splice(i + by, 0, ...next.splice(i, 1))
    set(next)
  }
  const route = (id: string) => url + path + '/' + id
  async function create() {
    if (!patient || !images.length || !title.trim()) return
    const blocks: ReportBlock[] = []
    const legends: string[] = []
    type Picture = { jpeg: Uint8Array; caption: string }
    let row: Picture[] = []
    tick(0)
    // Decode one frame at a time to keep the canvas memory bounded on phones.
    for (const [index, m] of images.entries()) {
      const version = annotated && m.file.revision ? m.file.revision : 0
      const info = version
        ? (await api<PhotoHistory>(route(m.id) + '/annotations?revision=' + version)).current
        : null
      const image = await openPicture('/api' + route(m.id) + '/display')
      const jpeg = await pictureData(image, info?.marks ?? [], columns === 1 ? 1500 : 1000)
      const pins = info?.marks.filter((v) => v.kind === 'pin') || []
      if (pins.length)
        legends.push(
          'Photo ' +
            (index + 1) +
            ' · ' +
            pins.map((v, i) => i + 1 + '. ' + (v.caption || 'Sans légende')).join(' / '),
        )
      row.push({
        jpeg,
        caption:
          index +
          1 +
          '. ' +
          formatDay(m.file.date) +
          ' · ' +
          (m.label.trim() || m.file.title) +
          (version ? ' · V' + version : ''),
      })
      if (row.length === columns || index === images.length - 1) {
        blocks.push({ pictures: row, columnsPerRow: columns })
        row = []
      }
      tick(index + 1)
    }
    if (legends.length) blocks.push({ heading: 'Légendes', text: legends.join('\n') })
    if (notes.trim()) blocks.push({ heading: 'Observations', text: notes.trim() })
    const { makeReport } = await import('../lib/report')
    const pdf = await makeReport({
      clinic,
      title: title.trim(),
      subtitle: patientName(patient) + ' · ' + reference(patient.number),
      author: 'Document préparé par ' + identity.user.name,
      blocks,
      notice:
        'Clichés fictifs · Aperçus compressés' + (annotated && hasNotes ? ' · Avec annotations' : ''),
    })
    const filename = 'planche-' + reference(patient.number) + '-' + today() + '.pdf'
    if (save && !archived) {
      const file = new File([pdf], filename, { type: 'application/pdf' })
      await api(url + path, 'POST', undefined, {
        file,
        meta: { title: title.trim(), date: today(), category: 'Compte rendu' },
      })
      await refresh()
    }
    download(pdf, pdf.type, filename)
    toast.success(save ? 'Planche classée et téléchargée' : 'Planche téléchargée')
    onClose()
  }
  return (
    <Modal
      title="Planche photo"
      wide="large"
      icon={GalleryThumbnails}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={onClose}>
            Annuler
          </button>
          <button
            className="btn"
            type="button"
            disabled={!title.trim() || busy || !patient || !images.length}
            onClick={() => run(create)}
          >
            {save ? <FilePlus2 size={16} /> : <Download size={16} />}
            {busy
              ? 'Préparation · ' + progress + '/' + images.length
              : save
                ? 'Classer et télécharger'
                : 'Télécharger le PDF'}
          </button>
        </>
      }
    >
      <div className="sheet-layout">
        <section>
          <div className="sheet-top">
            <h3>Clichés du dossier</h3>
            <span>
              {images.length} / {limit}
            </span>
          </div>
          <p className="hint">
            Sélectionnez jusqu’à douze photos. Adaptez ensuite l’ordre et les légendes sur la planche.
          </p>
          <div className="sheet-source">
            {photos.map((f) => {
              const i = images.findIndex((m) => m.id === f.id)
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-label={'Inclure ' + f.title}
                  aria-pressed={i >= 0}
                  disabled={busy || (i < 0 && images.length >= limit)}
                  onClick={() => (i >= 0 ? remove(f.id) : set([...images, prepare(f)]))}
                >
                  <img src={'/api' + route(f.id) + '/preview'} alt="" loading="lazy" />
                  <span>{formatDay(f.date)}</span>
                  {i >= 0 && (
                    <b>
                      <Check size={12} />
                      {i + 1}
                    </b>
                  )}
                </button>
              )
            })}
          </div>
          <div className="sheet-top">
            <h3>Mise en page</h3>
            <div>
              {[1, 2, 3].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-label={n + ' photo' + (n > 1 ? 's' : '') + ' par ligne'}
                  aria-pressed={columns === n}
                  onClick={() => choose(n)}
                  disabled={busy}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <p className="hint">Nombre de photos par ligne</p>
          {hasNotes && (
            <label className="check-line">
              <input
                type="checkbox"
                checked={annotated}
                onChange={(e) => apply(e.target.checked)}
                disabled={busy}
              />
              Inclure les derniers tracés et leurs légendes dans le PDF
            </label>
          )}
          {!archived && (
            <label className="check-line">
              <input
                type="checkbox"
                checked={save}
                onChange={(e) => keep(e.target.checked)}
                disabled={busy}
              />
              Conserver une copie dans le dossier
            </label>
          )}
        </section>
        <section className="sheet-page">
          <label className="field">
            Titre de la planche
            <input
              required
              maxLength={90}
              disabled={busy}
              value={title}
              onChange={(e) => name(e.target.value)}
            />
          </label>
          <div className={'sheet-blocks columns-' + columns}>
            {images.map((m, i) => (
              <div key={m.id}>
                <div className="sheet-tile">
                  <img src={'/api' + route(m.id) + '/preview'} alt={m.file.title} />
                  <b>{i + 1}</b>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={'Retirer la photo ' + (i + 1)}
                    onClick={() => remove(m.id)}
                  >
                    <X size={15} />
                  </button>
                </div>
                <div className="sheet-controls">
                  <small>
                    {formatDay(m.file.date)}
                    {annotated && m.file.revision ? ' · V' + m.file.revision : ''}
                  </small>
                  <button
                    disabled={busy || i === 0}
                    type="button"
                    aria-label={'Avancer la photo ' + (i + 1)}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    disabled={busy || i === images.length - 1}
                    type="button"
                    aria-label={'Reculer la photo ' + (i + 1)}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown size={14} />
                  </button>
                </div>
                <input
                  maxLength={130}
                  aria-label={'Légende photo ' + (i + 1)}
                  value={m.label}
                  disabled={busy}
                  onChange={(e) =>
                    set(images.map((v, j) => (j === i ? { ...v, label: e.target.value } : v)))
                  }
                />
              </div>
            ))}
          </div>
          {!images.length && (
            <p className="hint">Sélectionnez une première photo dans les clichés du dossier.</p>
          )}
          <label className="field">
            Observations
            <textarea
              rows={2}
              maxLength={1800}
              placeholder="Ajouter un commentaire sous les photos…"
              disabled={busy}
              value={notes}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <ErrorBox error={error} />
        </section>
      </div>
    </Modal>
  )
}
