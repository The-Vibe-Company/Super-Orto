import { useEffect, useRef, useState } from 'react'
import {
  Archive,
  Box,
  Download,
  FileText,
  FolderOpen,
  Image,
  Layers3,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import type { ImportRun } from '../../shared/transfer'
import type { OriginalIndex } from '../../shared/documentImport'
import { useAction, useResource, useWorkspace } from '../app/context'
import { ErrorBox, Modal, Working } from '../components/Controls'
import { download } from '../lib/download'
import type { FileSource, ReadResult, Reading, SourceRequest } from './catalogue'
import { sampleIndex } from './examples'
import { Verify } from './Verify'
import './files.css'

type Props = { close: () => void; openReport: (run: ImportRun) => void; sample?: boolean }
function Folder() {
  return (
    <div className="oi-folder" aria-hidden="true">
      <i />
      <div>
        <FileText />
        <span>PDF</span>
      </div>
      <div>
        <Image />
        <span>JPG</span>
      </div>
      <div>
        <Box />
        <span>STL</span>
      </div>
      <b>
        <Layers3 size={38} strokeWidth={1.6} />
      </b>
    </div>
  )
}
function SelectDocuments({
  ready,
  close,
  sample,
}: {
  ready: (source: FileSource) => void
  close: () => void
  sample: boolean
}) {
  const { patients, clinic } = useWorkspace()
  const [progress, track] = useState<Reading>()
  const [drag, over] = useState(false)
  const { error, busy, run, setError } = useAction()
  const work = useRef<Worker | null>(null)
  const generation = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  const directory = useRef<HTMLInputElement>(null)
  const [folder] = useState(() => 'webkitdirectory' in document.createElement('input'))
  function cancel() {
    generation.current++
    work.current?.terminate()
    work.current = null
  }
  useEffect(() => {
    // A guide link may open the fictional lot for review. Defer until after
    // mount so that a cancelled or replayed effect does not build it twice.
    const current = generation.current
    if (sample)
      queueMicrotask(() => {
        if (current === generation.current) example(false)
      })
    return cancel
  }, [])
  async function start(files: File[]) {
    if (!files.length || work.current) return
    cancel()
    const current = generation.current
    const entries = files.map((file) => ({ path: file.webkitRelativePath || file.name, file }))
    const job: SourceRequest = { entries, clinicId: clinic.id }
    track({ done: 0, total: 0 })
    setError('')
    const finish = (message: ReadResult) => {
      if (generation.current !== current) return
      if ('progress' in message) {
        track(message.progress)
        return
      }
      cancel()
      track(undefined)
      if ('failure' in message) setError(message.failure)
      else ready(message.data)
    }
    async function local() {
      try {
        const { readFiles } = await import('./readFiles')
        if (generation.current !== current) return
        finish({ data: await readFiles(job, (progress) => finish({ progress })) })
      } catch (e) {
        finish({ failure: e instanceof Error ? e.message : 'Sélection illisible.' })
      }
    }
    try {
      const worker = new Worker(new URL('./read.worker.ts', import.meta.url), { type: 'module' })
      work.current = worker
      worker.onmessage = (event: MessageEvent<ReadResult>) => finish(event.data)
      worker.onerror = (e) => {
        e.preventDefault()
        worker.terminate()
        if (generation.current === current) void local()
      }
      worker.onmessageerror = () =>
        finish({ failure: 'Lecture interrompue. Réduisez le lot puis réessayez.' })
      worker.postMessage(job)
    } catch {
      work.current?.terminate()
      work.current = null
      await local()
    }
  }
  function example(save: boolean) {
    const current = generation.current
    void run(async () => {
      const sample = await (await import('./sampleZip')).sampleZip(sampleIndex(patients))
      if (current !== generation.current) return
      if (save) download(sample, sample.type, sample.name)
      else await start([sample])
    })
  }
  return (
    <Modal
      title="Importer les documents"
      icon={FolderOpen}
      onClose={close}
      wide
      footer={
        <>
          <button className="btn light" type="button" onClick={close}>
            Annuler
          </button>
          {!progress && (
            <button className="btn" type="button" disabled={busy} onClick={() => example(false)}>
              {busy ? <LoaderCircle className="spin" size={16} /> : <Sparkles size={16} />}Essayer avec 3
              documents
            </button>
          )}
        </>
      }
    >
      <div className="oi-entry">
        <section className="oi-sky">
          <Folder />
          <div>
            <span>REPRISE · PIÈCES JOINTES</span>
            <h3>
              Vos documents,
              <br />
              <em>bien classés.</em>
            </h3>
            <p>Vérifiez chaque dossier et prévisualisez les photos et modèles 3D avant l’envoi.</p>
          </div>
        </section>
        {progress ? (
          <div className="oi-reading">
            <Working
              label={progress.total ? 'Vérification des fichiers…' : 'Lecture locale de la sélection…'}
            />
            {progress.total > 0 && (
              <>
                <progress aria-label="Fichiers vérifiés" value={progress.done} max={progress.total} />
                <p>
                  {progress.done} sur {progress.total}
                </p>
              </>
            )}
            <button
              className="btn plain sm"
              onClick={() => {
                cancel()
                track(undefined)
              }}
            >
              Interrompre la lecture
            </button>
          </div>
        ) : (
          <>
            <div
              className={'oi-drop' + (drag ? ' over' : '')}
              onDragOver={(e) => {
                e.preventDefault()
                over(true)
              }}
              onDragLeave={(e) => {
                if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
                  over(false)
              }}
              onDrop={(e) => {
                e.preventDefault()
                over(false)
                if (!busy) void start(Array.from(e.dataTransfer.files))
              }}
            >
              <Upload size={23} />
              <b>Déposez un ZIP ou plusieurs fichiers</b>
              <p>Photos JPEG, PNG ou WebP, PDF et STL · 8 Mo maximum par pièce</p>
              <div className="button-row">
                <input
                  type="file"
                  aria-label="Choisir les documents"
                  ref={input}
                  hidden
                  multiple
                  accept=".csv,.tsv,.zip,.pdf,.stl,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => {
                    void start(Array.from(e.currentTarget.files ?? []))
                    e.currentTarget.value = ''
                  }}
                />
                <button
                  className="btn light sm"
                  type="button"
                  disabled={busy}
                  onClick={() => input.current?.click()}
                >
                  <Archive size={16} />
                  Fichiers ou ZIP
                </button>
                {folder && (
                  <>
                    <input
                      type="file"
                      hidden
                      multiple
                      aria-label="Choisir le dossier source"
                      ref={(node) => {
                        directory.current = node
                        node?.setAttribute('webkitdirectory', '')
                      }}
                      onChange={(e) => {
                        void start(Array.from(e.currentTarget.files ?? []))
                        e.currentTarget.value = ''
                      }}
                    />
                    <button
                      className="btn light sm"
                      type="button"
                      disabled={busy}
                      onClick={() => directory.current?.click()}
                    >
                      <FolderOpen size={16} />
                      Choisir un dossier
                    </button>
                  </>
                )}
              </div>
            </div>
            <ErrorBox error={error} />
            {!patients.some((p) => !p.archivedAt) && (
              <p className="warning-line">
                Il n’y a pas encore de dossier actif. Importez d’abord les dossiers d’essai ou créez une
                fiche fictive depuis une ligne à vérifier.
              </p>
            )}
            <div className="oi-example">
              <div>
                <b>Kit de démonstration</b>
                <p>Index CSV, modèle STL, photo et PDF fictifs.</p>
              </div>
              <button
                className="btn light sm"
                disabled={busy}
                type="button"
                onClick={() => example(true)}
              >
                <Download size={15} />
                Exemple ZIP
              </button>
            </div>
            <details className="oi-details">
              <summary>Comment préparer mes fichiers ?</summary>
              <p>
                Créez ou importez les dossiers fictifs avant leurs documents. Préparez une sélection de
                500 pièces ou 128 Mo maximum. Vous pourrez ensuite les envoyer par lots de 30 pièces ou
                16 Mo.
              </p>
              <p>
                <b>Avec un tableau.</b> Sélectionnez les fichiers et le CSV ensemble. La colonne «
                Fichier » contient le chemin depuis le tableau. Utilisez la référence d’origine, le
                numéro du cabinet actuel ou le nom, le prénom et la date de naissance.
              </p>
              <p>
                <b>Avec des dossiers.</b> Utilisez un sous-dossier par référence, par exemple{' '}
                <code>AZ-120/2026-03-04 - Arcade.stl</code>. La date et le titre sont proposés à partir
                du nom. Complétez les informations manquantes avant validation.
              </p>
              <p>
                <b>Avec une copie Super Orto.</b> Sélectionnez le ZIP qui contient les originaux. Seuls
                les documents des patients sont repris. Les annotations, données comptables et autres
                tables restent dans la copie.
              </p>
            </details>
          </>
        )}
        <p className="oi-notice">
          <ShieldCheck size={17} />
          Données fictives uniquement. La préparation se fait sur cet appareil. Seuls les documents
          confirmés seront transmis au cabinet.
        </p>
      </div>
    </Modal>
  )
}

export default function DocumentImport({ close, openReport, sample = false }: Props) {
  const [source, show] = useState<FileSource>()
  const [initial, setInitial] = useState(sample)
  const library = useResource<OriginalIndex>('/transfer/files', !!source)
  if (!source) return <SelectDocuments ready={show} close={close} sample={initial} />
  if (library.isPending || !library.data || library.error)
    return (
      <Modal title="Vérification des dossiers" onClose={close}>
        {library.isPending ? (
          <Working />
        ) : (
          <div className="stack">
            <ErrorBox error={library.error} />
            <button className="btn light" onClick={() => void library.refetch()}>
              Réessayer
            </button>
          </div>
        )}
      </Modal>
    )
  return (
    <Verify
      source={source}
      index={library.data}
      close={close}
      restart={() => {
        setInitial(false)
        show(undefined)
      }}
      openReport={openReport}
    />
  )
}
