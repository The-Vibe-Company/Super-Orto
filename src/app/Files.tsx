import { useSearchParams } from 'react-router-dom'
import { Box, PencilLine, GalleryThumbnails, Search, LayoutGrid, List } from 'lucide-react'
import { plain } from '../../shared/models'
import { lazy, Suspense, useEffect } from 'react'
import { ColourButton } from '../components/ColourButton'
import { ModelView } from '../components/ModelView'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  FolderOpen,
  Images,
  Pencil,
  Plus,
  SplitSquareHorizontal,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatDay, today } from '../../shared/dates'
import {
  categories,
  sizeLabel,
  cabinetLimit,
  uploadSize,
  type FileInfo,
  type FileLibrary,
  type FileMeta,
} from '../../shared/media'
import { ComparePhotos } from '../components/ComparePhotos'
import { Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { api } from '../lib/api'
import { useAction, useResource, useWorkspace, useWrite } from './context'
import '../styles/files.css'

const PhotoDesk = lazy(() => import('./PhotoDesk'))
const PhotoSheet = lazy(() => import('./PhotoSheet'))
const ModelPair = lazy(() => import('../components/ModelPair'))

function fileUrl(base: string, f: FileInfo, view: 'display' | 'preview' | 'original' = 'display') {
  return '/api' + base + '/' + f.id + '/' + view
}
const isPicture = (f: FileInfo) => f.mime.startsWith('image/')
const titleFor = (f: File) =>
  f.name
    .replace(/\.[^.]+$/, '')
    .trim()
    .slice(0, 130) || 'Document'
function EditFile({
  item,
  path,
  onClose,
  used,
}: {
  item?: FileInfo
  path: string
  onClose: () => void
  used: number
}) {
  const { url, clinic, refresh, identity } = useWorkspace()
  const storageLimit = cabinetLimit(identity.user.demoUntil)
  const write = useWrite()
  const adminOnly = clinic.role === 'assistant'
  const { busy, run, error, setError } = useAction()
  const [files, setFiles] = useState<File[]>([])
  const [name, setName] = useState(item?.title || '')
  const model =
    item?.mime === 'model/stl' || (files.length > 0 && files.every((f) => /\.stl$/i.test(f.name)))
  const [category, setCategory] = useState<FileMeta['category']>(
    item?.category ?? (adminOnly ? 'Administratif' : 'Photo'),
  )
  const [progress, setProgress] = useState('')
  const [drag, setDrag] = useState(false)
  const select = (list: FileList | null) => {
    if (!list || !list.length || busy) return
    const arr = Array.from(list)
    setFiles([])
    setError('')
    setName('')
    if (arr.length > 15) {
      setError('Sélectionnez 15 fichiers maximum par envoi.')
      return
    }
    if (arr.some((f) => !f.size || f.size > uploadSize)) {
      setError('Chaque fichier doit peser entre 1 octet et 8 Mo.')
      return
    }
    if (arr.some((f) => !/\.(png|jpe?g|webp|pdf|stl)$/i.test(f.name))) {
      setError('Choisissez un fichier PDF, JPEG, PNG, WebP ou STL.')
      return
    }
    if (adminOnly && arr.some((f) => /\.stl$/i.test(f.name))) {
      setError('Les modèles 3D sont réservés aux praticiens.')
      return
    }
    if (arr.reduce((n, f) => n + f.size, used) > storageLimit) {
      setError('Cet envoi dépasserait la limite de ' + sizeLabel(storageLimit) + ' du cabinet.')
      return
    }
    setFiles(arr)
    setName(titleFor(arr[0]))
    if (!adminOnly)
      setCategory(
        arr.some((f) => /\.stl$/i.test(f.name))
          ? 'Modèle'
          : arr.every((f) => /\.pdf$/i.test(f.name))
            ? 'Administratif'
            : 'Photo',
      )
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const date = String(new FormData(e.currentTarget).get('date'))
    void run(async () => {
      if (item)
        await write(path + '/' + item.id, 'PATCH', {
          version: item.version,
          meta: { title: name, date, category },
        })
      else {
        let sent = 0
        try {
          for (const f of files) {
            setProgress('Envoi ' + (sent + 1) + ' sur ' + files.length + '…')
            const title = files.length === 1 ? name : titleFor(f)
            await api(url + path, 'POST', undefined, { file: f, meta: { title, date, category } })
            sent++
          }
        } catch (e) {
          setFiles(files.slice(sent))
          if (files[sent]) setName(titleFor(files[sent]))
          throw new Error(
            (sent ? sent + ' fichier(s) enregistré(s). ' : '') +
              (files[sent]?.name ?? '') +
              ' · ' +
              (e as Error).message,
          )
        } finally {
          setProgress('')
          if (sent) await refresh()
        }
      }
      toast.success(
        item
          ? 'Classement mis à jour'
          : files.length > 1
            ? files.length + ' documents ajoutés'
            : 'Document ajouté',
      )
      onClose()
    })
  }
  return (
    <Modal
      title={item ? 'Modifier le classement' : 'Ajouter des documents'}
      icon={FolderOpen}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={onClose}>
            Fermer
          </button>
          <button
            className="btn"
            type="submit"
            form="upload-file"
            disabled={busy || (!item && !files.length)}
          >
            {progress ||
              (item
                ? 'Enregistrer'
                : files.length > 1
                  ? 'Ajouter les ' + files.length + ' fichiers'
                  : 'Ajouter au dossier')}
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit} id="upload-file">
        {!item && (
          <>
            <p className="warning-line full">
              Documents fictifs uniquement. N’utilisez aucune information ou photo de patient réel.
            </p>
            <label
              className={'csv-drop full' + (drag ? ' over' : '')}
              onDragOver={(e) => {
                e.preventDefault()
                setDrag(true)
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDrag(false)
                select(e.dataTransfer.files)
              }}
            >
              <Upload size={23} />
              <b>{files.length ? 'Changer la sélection' : 'Choisir ou déposer des documents'}</b>
              <span>PDF, JPEG, PNG, WebP{!adminOnly && ' et STL'} · 8 Mo par fichier</span>
              <input
                type="file"
                aria-label="Fichiers à ajouter"
                accept={'.jpg,.jpeg,.png,.webp,.pdf' + (adminOnly ? '' : ',.stl')}
                multiple
                disabled={busy}
                onChange={(e) => {
                  select(e.target.files)
                  e.target.value = ''
                }}
              />
            </label>
            {!!files.length && (
              <div className="file-selection full">
                {files.map((f, i) => (
                  <div key={i}>
                    <span>{f.name}</span>
                    <small>{sizeLabel(f.size)}</small>
                    <button
                      aria-label={'Retirer ' + f.name}
                      type="button"
                      className="icon-btn"
                      disabled={busy}
                      onClick={() => {
                        const next = files.filter((_, index) => index !== i)
                        setFiles(next)
                        if (next.length === 1) setName(titleFor(next[0]))
                      }}
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {(item || files.length === 1) && (
          <label className="field full">
            Titre du document
            <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={130} />
          </label>
        )}
        <label className="field">
          Catégorie
          <select
            disabled={model}
            value={model ? 'Modèle' : category}
            onChange={(e) => setCategory(e.target.value as FileMeta['category'])}
          >
            {categories
              .filter((c) => !adminOnly || c === 'Administratif')
              .map((c) => (
                <option key={c}>{c}</option>
              ))}
          </select>
        </label>
        <label className="field">
          Date du document
          <input
            name="date"
            type="date"
            min="1900-01-01"
            max="2100-12-31"
            required
            defaultValue={item?.date || today()}
          />
        </label>
        <p className="hint full">
          Les documents administratifs sont accessibles à toute l’équipe. Les autres catégories sont
          réservées aux praticiens.
        </p>
        <div className="full">
          <ErrorBox error={error} />
        </div>
      </form>
    </Modal>
  )
}
function Viewer({
  initial,
  photos,
  base,
  annotate,
  onClose,
}: {
  initial: FileInfo
  photos: FileInfo[]
  base: string
  annotate?: (item: FileInfo) => void
  onClose: () => void
}) {
  const [selected, select] = useState(initial)
  const [zoom, setZoom] = useState(false)
  const index = photos.findIndex((f) => f.id === selected.id)
  function change(n: number) {
    setZoom(false)
    select(photos[(index + n + photos.length) % photos.length])
  }
  return (
    <Modal
      title="Visionneuse"
      wide="large"
      icon={Images}
      onClose={onClose}
      footer={
        <>
          {annotate && (
            <button className="btn light" onClick={() => annotate(selected)}>
              <PencilLine size={16} />
              Annotations
            </button>
          )}
          <button className="btn light" onClick={() => setZoom(!zoom)}>
            {zoom ? <ZoomOut size={17} /> : <ZoomIn size={17} />}
            {zoom ? 'Ajuster' : 'Agrandir'}
          </button>
          <a className="btn" href={fileUrl(base, selected, 'original')} download>
            <Download size={16} />
            Original
          </a>
        </>
      }
    >
      <div className="viewer-heading">
        <div>
          <b>{selected.title}</b>
          <p>
            {selected.category} · {formatDay(selected.date)} · {sizeLabel(selected.size)}
          </p>
        </div>
        {photos.length > 1 && (
          <div className="button-row">
            <button aria-label="Image précédente" className="icon-btn" onClick={() => change(-1)}>
              <ChevronLeft size={18} />
            </button>
            {index + 1} / {photos.length}
            <button aria-label="Image suivante" className="icon-btn" onClick={() => change(1)}>
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
      <div className={'media-viewer' + (zoom ? ' zoom' : '')}>
        <img src={fileUrl(base, selected)} alt={selected.title} />
      </div>
      <p className="hint">Aperçu compressé. L’original peut être téléchargé séparément.</p>
    </Modal>
  )
}

export function Files({
  patientId,
  archived,
  actions,
}: {
  patientId: string
  archived: boolean
  actions?: ReactNode
}) {
  const path = '/patients/' + patientId + '/files'
  const { url, clinic, identity } = useWorkspace()
  const storageLimit = cabinetLimit(identity.user.demoUntil)
  const base = url + path
  const { data, error, isPending, isFetching } = useResource<FileLibrary>(path)
  const write = useWrite()
  const [dialog, setDialog] = useState<'new' | 'compare' | 'sheet' | 'pair' | ''>('')
  const [examplePair, showExamplePair] = useState(false)
  const [compact, rows] = useState(false)
  const [search, find] = useState('')
  const [params, setParams] = useSearchParams()
  const [chosenModel, showModel] = useState<FileInfo | true>()
  const model =
    chosenModel ?? (params.get('vue') === '3d' && clinic.role !== 'assistant' ? true : undefined)
  const [edit, setEdit] = useState<FileInfo>(),
    [annotate, setAnnotate] = useState<FileInfo>(),
    [remove, setRemove] = useState<FileInfo>(),
    [view, setView] = useState<FileInfo>()
  const [filter, setFilter] = useState(''),
    [selection, setSelection] = useState<string[]>([])
  const visible = useMemo(
    () =>
      data?.files.filter(
        (f) =>
          (!filter || f.category === filter) &&
          (!search ||
            plain([f.title, f.date, formatDay(f.date), f.author, f.category].join(' ')).includes(
              plain(search),
            )),
      ) ?? [],
    [data, filter, search],
  )
  const [pdfId, showPdf] = useState<string>()
  const pdf = data?.files.find((f) => f.id === pdfId)
  const [rev, startAt] = useState<number>()
  useEffect(() => {
    const id = params.get('piece')
    if (!id || !data || error || isFetching) return
    const file = data.files.find((f) => f.id === id)
    const revision = Number(params.get('annotation'))
    const next = new URLSearchParams(params)
    next.delete('piece')
    next.delete('annotation')
    setParams(next, { replace: true })
    if (!file) {
      toast.error('Ce document est indisponible.')
      return
    }
    if (
      params.has('annotation') &&
      (!isPicture(file) ||
        !Number.isInteger(revision) ||
        revision < 1 ||
        revision > (file.revision ?? 0) ||
        clinic.role === 'assistant')
    ) {
      toast.error('Cette annotation est indisponible.')
      return
    }
    if (isPicture(file)) {
      if (revision) {
        startAt(revision)
        setAnnotate(file)
      } else setView(file)
    } else if (file.mime === 'model/stl' && clinic.role !== 'assistant') showModel(file)
    else if (file.mime === 'application/pdf') showPdf(file.id)
  }, [params, setParams, data, error, isFetching, clinic.role])
  const photos = visible.filter(isPicture)
  const models = visible.filter((f) => f.mime === 'model/stl')
  const chosen = photos.filter((f) => selection.includes(f.id)).reverse()
  if (isPending) return <Working />
  if (error) return <ErrorBox error={error} />
  const select = (f: FileInfo) =>
    setSelection(
      selection.includes(f.id) ? selection.filter((id) => id !== f.id) : [...selection.slice(-1), f.id],
    )
  const picture = (f: FileInfo) => ({
    src: fileUrl(base, f),
    caption: formatDay(f.date) + ' · ' + f.title,
  })
  const compare = chosen.length === 2 ? chosen : photos.slice(0, 2).reverse()
  return (
    <section className="panel pad case-gallery">
      <div className="section-title">
        <h2>
          <FolderOpen size={19} />
          Documents et photos
        </h2>
        <div className="button-row">
          {actions}
          {clinic.role !== 'assistant' && photos.length > 0 && (
            <button type="button" className="btn light sm" onClick={() => setDialog('sheet')}>
              <GalleryThumbnails size={16} />
              Planche photo
            </button>
          )}
          {clinic.role !== 'assistant' && (
            <button className="btn light sm" onClick={() => showModel(true)}>
              <Box size={16} />
              Démo 3D
            </button>
          )}
          {clinic.role !== 'assistant' && models.length >= 2 && (
            <button type="button" className="btn light sm" onClick={() => setDialog('pair')}>
              <SplitSquareHorizontal size={16} /> Comparer en 3D
            </button>
          )}
          {photos.length >= 2 && (
            <button
              className="btn light sm"
              data-exercise="compare"
              disabled={chosen.length === 1}
              onClick={() => setDialog('compare')}
            >
              <SplitSquareHorizontal size={16} />
              Comparer{chosen.length ? ' (' + chosen.length + '/2)' : ''}
            </button>
          )}
          {!archived && (
            <button className="btn sm" onClick={() => setDialog('new')}>
              <Plus size={16} />
              Ajouter
            </button>
          )}
        </div>
      </div>
      <div className="files-filter">
        <label className="file-search">
          <Search size={16} />
          <input
            aria-label="Rechercher un document"
            type="search"
            value={search}
            onChange={(e) => {
              find(e.target.value)
              setSelection([])
            }}
            placeholder="Titre, date, auteur…"
          />
        </label>
        <select
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value)
            setSelection([])
          }}
          aria-label="Filtrer les documents"
        >
          <option value="">Tous les documents ({data.files.length})</option>
          {categories.map((c) => {
            const n = data.files.filter((f) => f.category === c).length
            return n ? (
              <option key={c} value={c}>
                {c} ({n})
              </option>
            ) : null
          })}
        </select>
        <div className="storage-meter">
          <small>
            Espace du cabinet · {sizeLabel(data.usage)} sur {sizeLabel(storageLimit)}
          </small>
          <progress aria-label="Espace utilisé" value={data.usage} max={storageLimit} />
        </div>
        <div className="gallery-style">
          <button type="button" aria-pressed={!compact} aria-label="Galerie" onClick={() => rows(false)}>
            <LayoutGrid size={17} />
          </button>
          <button
            type="button"
            aria-pressed={compact}
            aria-label="Liste des fichiers"
            onClick={() => rows(true)}
          >
            <List size={18} />
          </button>
        </div>
      </div>
      {photos.length >= 2 && (
        <p className="hint file-guide">
          Cochez deux images ou comparez directement les deux plus récentes. Les aperçus sont compressés.
        </p>
      )}
      {clinic.role === 'assistant' && (
        <p className="hint">Seuls les documents administratifs sont visibles avec votre rôle.</p>
      )}
      {visible.length ? (
        <div
          className={
            'files-grid' +
            (compact ? ' compact-files' : '') +
            (visible.length === 2 && !compact ? ' file-pair' : '')
          }
        >
          {visible.map((f) => (
            <article key={f.id}>
              {isPicture(f) ? (
                <div className="doc-photo">
                  <button onClick={() => setView(f)}>
                    <img loading="lazy" src={fileUrl(base, f, 'preview')} alt={f.title} />
                  </button>
                  {clinic.role !== 'assistant' && (!archived || !!f.revision) && (
                    <button
                      type="button"
                      className="annotate-photo"
                      onClick={() => setAnnotate(f)}
                      aria-label={
                        (f.revision ? 'Annotations · V' + f.revision : 'Annoter') + ' · ' + f.title
                      }
                    >
                      <PencilLine size={14} />
                      {f.revision ? 'Annotations · V' + f.revision : 'Annoter'}
                    </button>
                  )}
                  {photos.length > 1 && (
                    <label>
                      <input
                        type="checkbox"
                        checked={selection.includes(f.id)}
                        onChange={() => select(f)}
                        aria-label={'Comparer ' + f.title}
                      />
                    </label>
                  )}
                </div>
              ) : f.mime === 'model/stl' ? (
                <button
                  className="doc-pdf doc-stl"
                  aria-label={'Ouvrir en 3D · ' + f.title}
                  onClick={() => showModel(f)}
                >
                  <Box size={44} />
                  Voir en 3D · STL
                </button>
              ) : (
                <a
                  className="doc-pdf"
                  href={fileUrl(base, f, 'original')}
                  download
                  aria-label={'Télécharger ' + f.title}
                >
                  <FileText size={42} />
                  PDF
                </a>
              )}
              <div className="doc-info">
                <b>{f.title}</b>
                <small>
                  {f.category} · {formatDay(f.date)} · {sizeLabel(f.size)}
                </small>
                {compact &&
                  isPicture(f) &&
                  clinic.role !== 'assistant' &&
                  (!archived || !!f.revision) && (
                    <button className="inline-icon link file-list-note" onClick={() => setAnnotate(f)}>
                      <PencilLine size={14} />
                      {f.revision ? 'Annotations · V' + f.revision : 'Annoter'}
                    </button>
                  )}
                <div className="button-row">
                  <a className="btn light sm" href={fileUrl(base, f, 'original')} download>
                    <Download size={15} />
                    Original
                  </a>
                  {!archived && (
                    <>
                      <button
                        className="icon-btn"
                        aria-label={'Reclasser ' + f.title}
                        onClick={() => setEdit(f)}
                      >
                        <Pencil size={15} />
                      </button>
                      {clinic.role !== 'assistant' && (
                        <button
                          className="icon-btn danger-link"
                          aria-label={'Supprimer ' + f.title}
                          onClick={() => setRemove(f)}
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty icon={Images} title={data.files.length ? 'Aucun résultat' : 'Aucun document'}>
          {data.files.length ? (
            <button
              type="button"
              className="link"
              onClick={() => {
                setFilter('')
                find('')
              }}
            >
              Réinitialiser la recherche
            </button>
          ) : (
            'Ajoutez des fichiers fictifs pour les classer et comparer les images.'
          )}
        </Empty>
      )}
      {dialog === 'sheet' && (
        <Suspense fallback={<Working />}>
          <PhotoSheet
            photos={photos}
            chosen={chosen}
            path={path}
            patientId={patientId}
            archived={archived}
            onClose={() => setDialog('')}
          />
        </Suspense>
      )}
      {model && (
        <Modal
          title={
            model === true ? (examplePair ? 'Comparaison 3D · Démo' : 'Exploration 3D') : model.title
          }
          icon={Box}
          onClose={() => {
            showModel(undefined)
            showExamplePair(false)
            if (params.get('vue') === '3d') {
              const next = new URLSearchParams(params)
              next.delete('vue')
              setParams(next, { replace: true })
            }
          }}
          wide="large"
        >
          {model === true &&
            (examplePair ? (
              <button className="pair-switch" type="button" onClick={() => showExamplePair(false)}>
                <Box size={16} />
                Revenir à l’arcade
              </button>
            ) : (
              <div className="file-model-tools">
                <button className="pair-switch" type="button" onClick={() => showExamplePair(true)}>
                  <SplitSquareHorizontal size={16} />
                  Comparer deux vues d’exemple
                </button>
                <ColourButton />
              </div>
            ))}
          {model === true && examplePair ? (
            <Suspense fallback={<Working />}>
              <ModelPair />
            </Suspense>
          ) : (
            <ModelView url={model === true ? undefined : fileUrl(base, model, 'original')} />
          )}
        </Modal>
      )}
      {dialog === 'pair' && clinic.role !== 'assistant' && (
        <Modal
          title="Comparaison 3D"
          icon={SplitSquareHorizontal}
          wide="large"
          onClose={() => setDialog('')}
        >
          <Suspense fallback={<Working />}>
            <ModelPair
              models={models.map((f) => ({
                id: f.id,
                title: f.title,
                date: formatDay(f.date),
                url: fileUrl(base, f, 'original'),
              }))}
            />
          </Suspense>
        </Modal>
      )}
      {pdfId && (
        <Modal
          title="Document PDF"
          icon={FileText}
          onClose={() => showPdf(undefined)}
          footer={
            <>
              <button className="btn light" type="button" onClick={() => showPdf(undefined)}>
                Fermer
              </button>
              {pdf && (
                <a className="btn" href={fileUrl(base, pdf, 'original')} download>
                  <Download size={15} />
                  Télécharger l’original
                </a>
              )}
            </>
          }
        >
          {pdf ? (
            <div className="stack">
              <h3 style={{ overflowWrap: 'anywhere' }}>{pdf.title}</h3>
              <p className="hint">
                {pdf.category} · {formatDay(pdf.date)} · {sizeLabel(pdf.size)}
              </p>
              {pdf.author && (
                <p className="hint">
                  Ajouté par {pdf.author} le {formatDay(pdf.createdAt)}.
                </p>
              )}
            </div>
          ) : (
            <ErrorBox error="Ce document est indisponible." />
          )}
        </Modal>
      )}
      {view && (
        <Viewer
          initial={view}
          photos={photos}
          base={base}
          annotate={
            clinic.role === 'assistant'
              ? undefined
              : (item) => {
                  setView(undefined)
                  setAnnotate(item)
                }
          }
          onClose={() => setView(undefined)}
        />
      )}
      {annotate && (
        <Suspense fallback={<Working />}>
          <PhotoDesk
            file={annotate}
            startVersion={rev}
            path={path}
            patientId={patientId}
            archived={archived}
            onClose={() => {
              setAnnotate(undefined)
              startAt(undefined)
            }}
          />
        </Suspense>
      )}
      {(dialog === 'new' || edit) && (
        <EditFile
          path={path}
          used={data.usage}
          item={edit}
          onClose={() => {
            setDialog('')
            setEdit(undefined)
            setSelection([])
            setFilter('')
          }}
        />
      )}
      {dialog === 'compare' && compare.length === 2 && (
        <Modal
          title="Comparer deux images"
          wide="large"
          icon={SplitSquareHorizontal}
          onClose={() => setDialog('')}
        >
          <ComparePhotos a={picture(compare[0])} b={picture(compare[1])} />
        </Modal>
      )}
      {remove && (
        <Confirm
          title="Supprimer le document ?"
          danger
          label="Supprimer"
          onClose={() => setRemove(undefined)}
          onConfirm={async () => {
            await write(path + '/' + remove.id, 'DELETE', { version: remove.version })
            setSelection([])
            setFilter('')
            toast.success('Document supprimé')
          }}
        >
          Le fichier « {remove.title} », ses aperçus et les éventuelles versions annotées seront
          supprimés définitivement.
        </Confirm>
      )}
    </section>
  )
}
