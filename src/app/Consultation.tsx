import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Box,
  CalendarDays,
  Check,
  ChevronRight,
  CircleCheck,
  Download,
  Eye,
  EyeOff,
  Images,
  Info,
  Play,
  Presentation,
  Route,
  X,
} from 'lucide-react'
import { formatDay, today } from '../../shared/dates'
import { patientName, stages, type Patient } from '../../shared/models'
import type { FileInfo, FileLibrary } from '../../shared/media'
import type { PhotoHistory } from '../../shared/annotations'
import { ErrorBox, Modal, Working } from '../components/Controls'
import { api } from '../lib/api'
import {
  entryLabel,
  makeMeeting,
  meetingBlocks,
  progressCard,
  unitFor,
  upcomingAtOffice,
  type Meeting,
  type Snapshot,
} from '../lib/consultation'
import { openPicture, pictureData } from '../lib/drawing'
import { useAction, useResource, useWorkspace } from './context'
import { useVisits } from './usePlanning'
import { downloadReport } from './Reports'
import { PresentationDeck } from './PresentationDeck'
import '../styles/consultation.css'

type Selection = { file: FileInfo; label: string }
const chapters = [
  { id: 'progress', label: 'Parcours', icon: Route },
  { id: 'pictures', label: 'Images', icon: Images },
  { id: 'model', label: 'Modèle 3D', icon: Box },
  { id: 'next', label: 'La suite', icon: CalendarDays },
] as const
const eligiblePhotos = (f: FileInfo) =>
  f.mime.startsWith('image/') && ['Photo', 'Modèle', 'Radiographie'].includes(f.category)
const choosePicture = (file: FileInfo): Selection => ({ file, label: '' })
const fingerprint = (files: FileInfo[], annotated: boolean) =>
  files.map((f) => [f.id, f.version, annotated ? f.revision : 0].join(':')).join('|')

export default function Consultation({
  patient: p,
  onClose,
}: {
  patient: Patient
  onClose: () => void
}) {
  const { clinic, url } = useWorkspace()
  const path = '/patients/' + p.id + '/files'
  const library = useResource<FileLibrary>(path)
  const { visits } = useVisits()
  const upcoming = upcomingAtOffice(visits, p.id)
  const documents = library.data?.files ?? []
  const photos = documents.filter(eligiblePhotos)
  const models = documents.filter((f) => f.mime === 'model/stl')
  const [chapter, choose] = useState<(typeof chapters)[number]['id']>('progress')
  const [identity, name] = useState(false)
  const [progress, include] = useState(true)
  const [pictures, select] = useState<Selection[]>([])
  const [annotated, annotate] = useState(false)
  const [model, view] = useState<string | null>('')
  const [memo, edit] = useState('')
  const [dates, check] = useState<string[]>([])
  const [preview, present] = useState<{ meeting: Meeting; stamp: string } | null>(null)
  const { run, busy, error } = useAction()
  const [loading, prepare] = useState('')
  const selected = upcoming.filter((v) => dates.includes(v.id))
  const next = !!(memo.trim() || selected.length)
  const count = Number(progress) + Number(next) + Math.ceil(pictures.length / 2) + Number(model !== null)
  const amount = {
    progress: progress ? '1 vue' : 'Masqué',
    pictures: pictures.length ? pictures.length + ' sur 6' : 'Aucune',
    model: model === null ? 'Masqué' : model ? 'Dossier' : 'Exemple',
    next: next ? '1 vue' : 'Masquée',
  }
  const enabled = { progress, pictures: !!pictures.length, model: model !== null, next }
  const picked = pictures.map((i) => i.file)
  const displayFiles = photos
    .filter((f) => picked.some((i) => i.id === f.id))
    .sort((a, b) => picked.findIndex((i) => i.id === a.id) - picked.findIndex((i) => i.id === b.id))
  const changed =
    fingerprint(picked, annotated) !== fingerprint(displayFiles, annotated) ||
    (!!model && !models.some((f) => f.id === model)) ||
    dates.length !== selected.length
  const stamp = JSON.stringify([
    p.version,
    p.archivedAt,
    selected.map((v) => [v.id, v.version]),
    fingerprint(displayFiles, annotated),
    models.find((m) => m.id === model)?.version,
  ])
  const filePath = (id: string) => url + path + '/' + id
  const labelFor = (item: Selection, i: number) =>
    item.label.trim() || 'Image ' + (i + 1) + ' · ' + formatDay(item.file.date)
  async function prepareView(pdf = false) {
    if (!count || changed || p.archivedAt) return
    const frames: Snapshot[] = []
    for (const [i, item] of pictures.entries()) {
      prepare('Image ' + (i + 1) + ' sur ' + pictures.length + '…')
      const f = item.file
      const version = annotated ? f.revision : 0
      const overlay = version
        ? (await api<PhotoHistory>(filePath(f.id) + '/annotations?revision=' + version)).current
        : null
      if (version && overlay?.revision !== version)
        throw new Error('Dessin indisponible. Vérifiez la sélection.')
      const source = await openPicture('/api' + filePath(f.id) + '/display')
      const jpeg = await pictureData(source, overlay?.marks ?? [], pdf ? 1200 : 1800)
      frames.push({ jpeg, caption: labelFor(item, i) })
    }
    const meeting = makeMeeting({
      greeting: identity ? p.firstName : '',
      profile: progress ? progressCard(p) : null,
      photos: frames,
      model: model ? '/api' + filePath(model) + '/original' : model,
      visits: selected,
      memo,
    })
    if (!pdf) {
      present({ meeting, stamp })
      return
    }
    prepare('Préparation du PDF…')
    await downloadReport(
      {
        title: 'Votre consultation',
        subtitle: meeting.greeting || undefined,
        clinic,
        blocks: meetingBlocks(meeting),
        notice: 'Document de démonstration · Suivi fictif · Modèle 3D non inclus.',
      },
      'super-orto-consultation-' + today(),
    )
  }
  function move(i: number, by: number) {
    const order = [...pictures]
    order.splice(i + by, 0, ...order.splice(i, 1))
    select(order)
  }
  function toggle(f: FileInfo) {
    select(
      picked.some((p) => p.id === f.id)
        ? pictures.filter((i) => i.file.id !== f.id)
        : [...pictures, choosePicture(f)],
    )
  }
  if (preview)
    return (
      <PresentationDeck
        meeting={preview.meeting}
        outdated={changed || stamp !== preview.stamp}
        back={() => present(null)}
      />
    )
  const hasSummary = progress || pictures.length > 0 || next
  const blocked = busy || !count || changed || !!p.archivedAt
  return (
    <Modal
      title="Présenter le suivi"
      icon={Presentation}
      onClose={() => {
        if (!busy) onClose()
      }}
      wide="large"
      footer={
        <>
          <button
            className="btn light"
            type="button"
            disabled={blocked || !hasSummary}
            onClick={() => run(() => prepareView(true))}
          >
            <Download size={17} /> Résumé PDF
          </button>
          <button
            className="btn"
            type="button"
            disabled={blocked}
            onClick={() => run(() => prepareView())}
          >
            <Play size={16} fill="currentColor" />
            {busy ? loading || 'Préparation…' : 'Présenter maintenant'}
          </button>
        </>
      }
    >
      <div className="consult-setup">
        <aside>
          <div className="consult-cover">
            <span>En consultation</span>
            <strong>{patientName(p)}</strong>
            <small>
              {count} vue{count > 1 ? 's' : ''} sélectionnée{count > 1 ? 's' : ''}
            </small>
          </div>
          <div className="consult-sections" role="group" aria-label="Contenu de la présentation">
            {chapters.map(({ id, label, icon: Icon }) => (
              <button
                type="button"
                key={id}
                onClick={() => choose(id)}
                aria-pressed={id === chapter}
                disabled={busy}
              >
                <span>
                  <Icon size={19} />
                </span>
                <span>
                  {label}
                  <small>{amount[id]}</small>
                </span>
                {enabled[id] ? <CircleCheck size={17} /> : <ChevronRight size={17} />}
              </button>
            ))}
          </div>
        </aside>
        <fieldset className="consult-fields" disabled={busy}>
          <legend className="sr-only">Choisir les informations à présenter</legend>
          {chapter === 'progress' && (
            <>
              <h3>Le point sur le traitement</h3>
              <p className="hint">
                Les informations affichées viennent du dossier. Les notes de suivi, les coordonnées et
                les montants restent hors de la présentation.
              </p>
              <div className={'consult-overview ' + (p.appliance === 'Aligneurs' ? ' aligners' : '')}>
                <span>{stages[p.stage]}</span>
                <strong>{p.appliance === 'À définir' ? 'Votre suivi' : p.appliance}</strong>
                {p.total > 0 && (
                  <b>
                    {unitFor(p)} {p.step} sur {p.total}
                  </b>
                )}
                <small>
                  {[
                    p.startDate && 'Début le ' + formatDay(p.startDate),
                    p.endDate && 'Fin envisagée le ' + formatDay(p.endDate),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </div>
              <label className="consult-option">
                <input type="checkbox" checked={progress} onChange={(e) => include(e.target.checked)} />
                Afficher le parcours et ses dates
              </label>
              <label className="consult-option">
                <input type="checkbox" checked={identity} onChange={(e) => name(e.target.checked)} />
                Afficher le prénom à l’écran et sur le résumé
              </label>
            </>
          )}
          {chapter === 'pictures' && (
            <>
              <div className="consult-top">
                <h3>Choisissez vos images</h3>
                {photos.length > 1 && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => select(photos.slice(0, 2).reverse().map(choosePicture))}
                  >
                    Comparer les deux dernières
                  </button>
                )}
              </div>
              <p className="hint">
                Les images sont présentées par deux, dans l’ordre choisi. Les titres du dossier restent
                masqués. Vérifiez le contenu de chaque cliché.
              </p>
              {library.isPending ? (
                <Working />
              ) : library.error ? (
                <ErrorBox error={library.error} />
              ) : !photos.length ? (
                <p className="hint">
                  Ajoutez des photos, radiographies ou images de modèles depuis Documents.
                </p>
              ) : (
                <div className="consult-gallery">
                  {photos.map((f) => {
                    const i = picked.findIndex((item) => item.id === f.id)
                    return (
                      <button
                        type="button"
                        key={f.id}
                        title={f.title}
                        aria-pressed={i >= 0}
                        disabled={busy || (i < 0 && picked.length >= 6)}
                        onClick={() => toggle(f)}
                      >
                        <img
                          src={'/api' + filePath(f.id) + '/preview'}
                          alt={'Choisir ' + f.title}
                          loading="lazy"
                        />
                        <span>{formatDay(f.date)}</span>
                        {i >= 0 && <b>{i + 1}</b>}
                      </button>
                    )
                  })}
                </div>
              )}
              {pictures.map((entry, i) => (
                <div className="consult-order" key={entry.file.id}>
                  <b>{i + 1}</b>
                  <input
                    aria-label={'Légende de l’image ' + (i + 1)}
                    value={entry.label}
                    placeholder={labelFor(entry, i)}
                    maxLength={70}
                    onChange={(e) =>
                      select(
                        pictures.map((item, k) => (k === i ? { ...item, label: e.target.value } : item)),
                      )
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={i === 0}
                    aria-label={'Avancer l’image ' + (i + 1)}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={i === pictures.length - 1}
                    aria-label={'Reculer l’image ' + (i + 1)}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={'Retirer l’image ' + (i + 1)}
                    onClick={() => select(pictures.filter((_, k) => k !== i))}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
              {picked.some((f) => f.revision) && (
                <label className="consult-option">
                  <input
                    type="checkbox"
                    checked={annotated}
                    onChange={(e) => annotate(e.target.checked)}
                  />
                  Inclure les derniers tracés et mesures sur les images, sans les commentaires des
                  repères
                </label>
              )}
            </>
          )}
          {chapter === 'model' && (
            <>
              <h3>Exploration en trois dimensions</h3>
              <p className="hint">
                Le modèle reste interactif pendant la présentation. Le résumé PDF ne l’inclut pas.
              </p>
              <label className="consult-option">
                <input type="radio" name="model" checked={model === null} onChange={() => view(null)} />
                Ne pas présenter de modèle
              </label>
              <label className="consult-option">
                <input type="radio" name="model" checked={model === ''} onChange={() => view('')} />
                <span>
                  Arcade de démonstration<small>Exemple générique clairement indiqué à l’écran.</small>
                </span>
              </label>
              {models.map((f) => (
                <label className="consult-option" key={f.id}>
                  <input
                    type="radio"
                    name="model"
                    checked={model === f.id}
                    onChange={() => view(f.id)}
                  />
                  <span>
                    {f.title}
                    <small>Modèle STL du dossier · {formatDay(f.date)}</small>
                  </span>
                </label>
              ))}
              <ErrorBox error={library.error} />
              {!models.length && !library.isPending && (
                <p className="hint">
                  Importez un fichier STL dans Documents pour présenter un modèle du dossier.
                </p>
              )}
            </>
          )}
          {chapter === 'next' && (
            <>
              <h3>À la fin de la consultation</h3>
              <p className="hint">
                Choisissez jusqu’à trois rendez-vous. Seules leurs dates et heures seront visibles.
              </p>
              <div className="consult-visits">
                {upcoming.map((v) => (
                  <label key={v.id} className="consult-option">
                    <input
                      type="checkbox"
                      checked={dates.includes(v.id)}
                      disabled={!dates.includes(v.id) && dates.length >= 3}
                      onChange={(e) =>
                        check(e.target.checked ? [...dates, v.id] : dates.filter((id) => id !== v.id))
                      }
                    />
                    {entryLabel(v)}
                  </label>
                ))}
                {!upcoming.length && <p className="hint">Aucun rendez-vous à venir.</p>}
              </div>
              <label className="field">
                Message à retenir
                <textarea
                  rows={3}
                  value={memo}
                  maxLength={420}
                  placeholder="Par exemple, apporter le carnet au prochain rendez-vous."
                  onChange={(e) => edit(e.target.value)}
                />
                <small>
                  Ce message figure dans la présentation et le PDF. Il est effacé à la fermeture de cette
                  fenêtre.
                </small>
              </label>
            </>
          )}
        </fieldset>
        <div className="consult-note">
          {identity ? <Eye size={16} /> : <EyeOff size={16} />}
          <span>
            {identity ? 'Prénom visible' : 'Identité masquée'} · Gardez la main sur l’écran. Échap masque
            la présentation.
          </span>
          {count > 0 && (
            <span>
              <Check size={15} />
              Aucun envoi
            </span>
          )}
        </div>
        {changed && (
          <div className="consult-change">
            <Info size={17} />
            La sélection a changé.
            <button
              type="button"
              className="link"
              onClick={() => {
                check([])
                select([])
                view(null)
              }}
            >
              Réinitialiser les choix
            </button>
          </div>
        )}
        <ErrorBox error={p.archivedAt ? 'Le dossier a été archivé.' : error} />
      </div>
    </Modal>
  )
}
