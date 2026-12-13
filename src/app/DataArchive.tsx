import { useEffect, useRef, useState } from 'react'
import {
  Archive,
  ArrowRight,
  Check,
  ChevronRight,
  Download,
  FileArchive,
  FileSpreadsheet,
  Files,
  FolderOpen,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { matchesPatient, patientName, reference, type PatientSummary } from '../../shared/models'
import { type ExportSummary } from '../../shared/transfer'
import { today } from '../../shared/dates'
import { sizeLabel } from '../../shared/media'
import { Avatar, ErrorBox, Modal, Working } from '../components/Controls'
import { download } from '../lib/download'
import { queries } from '../lib/api'
import { useWorkspace, useAction, useResource } from './context'
import { PatientImport } from './Transfer'
import '../styles/data-archive.css'

export function PatientArchive({ patient }: { patient: PatientSummary }) {
  const [dialog, open] = useState(false)
  return (
    <>
      <button className="btn light sm" type="button" onClick={() => open(true)}>
        <FileArchive size={16} />
        Exporter ce dossier
      </button>
      {dialog && (
        <Modal title="Exporter ce dossier" icon={FileArchive} onClose={() => open(false)}>
          <ArchiveForm person={patient} close={() => open(false)} />
        </Modal>
      )}
    </>
  )
}
function ArchiveForm({ person, close }: { person?: PatientSummary; close?: () => void }) {
  const { url, clinic } = useWorkspace()
  const { busy, run, error } = useAction()
  const [withFiles, include] = useState(true)
  const [confirmed, check] = useState(false)
  const [bytes, count] = useState(0)
  const controller = useRef<AbortController | null>(null)
  const { data, error: load } = useResource<ExportSummary>(
    '/transfer/summary' + (person ? '?patientId=' + person.id : ''),
  )
  useEffect(() => () => controller.current?.abort(), [])
  const label = person ? patientName(person) : clinic.name
  async function save() {
    const job = new AbortController()
    controller.current = job
    count(0)
    try {
      const answer = await fetch('/api' + url + '/transfer/archive', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: job.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patientId: person?.id ?? null, includeFiles: withFiles, confirmed }),
      })
      if (answer.status === 401) {
        window.dispatchEvent(new Event('session-ended'))
        return
      }
      if (
        !answer.ok ||
        !answer.body ||
        !answer.headers.get('content-type')?.includes('application/zip')
      ) {
        const problem = await answer.json().catch(() => null)
        throw new Error(
          problem?.error || 'Impossible de préparer cette copie. Actualisez le dossier puis réessayez.',
        )
      }
      const reader = answer.body.getReader()
      const chunks: BlobPart[] = []
      let size = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        size += value.byteLength
        count(size)
      }
      job.signal.throwIfAborted()
      if (!size) throw new Error('L’archive est vide. Veuillez réessayer.')
      const name =
        'super-orto-' + (person ? reference(person.number) : 'cabinet') + '-' + today() + '.zip'
      download(new Blob(chunks, { type: 'application/zip' }), 'application/zip', name)
      toast.success('Archive prête · ' + sizeLabel(size))
      check(false)
      void queries.invalidateQueries({ queryKey: [url, '/activity'] })
      close?.()
    } catch (e) {
      if (job.signal.aborted) return
      if (e instanceof TypeError)
        throw new Error('Le téléchargement a été interrompu. Relancez l’export.')
      throw e
    } finally {
      controller.current = null
    }
  }
  return (
    <div className="archive-form">
      <div className="archive-who">
        {person ? (
          <Avatar name={label} portrait={person.portrait} size={44} color={person.number} />
        ) : (
          <span className="archive-icon">
            <FolderOpen size={22} />
          </span>
        )}
        <div>
          <b>{label}</b>
          <small>
            {person
              ? reference(person.number) + (person.archivedAt ? ' · Archivé' : '')
              : 'Tout le cabinet · Dossiers archivés inclus'}
          </small>
        </div>
      </div>
      {load ? (
        <ErrorBox error={load} />
      ) : !data ? (
        <Working />
      ) : (
        <>
          <div className="archive-numbers">
            <span>
              <b>{data.patients}</b>Dossier{data.patients > 1 ? 's' : ''}
            </span>
            <span>
              <b>{data.appointments}</b>Rendez-vous
            </span>
            <span>
              <b>{data.documents + data.expenses}</b>Fichier
              {data.documents + data.expenses > 1 ? 's' : ''}
            </span>
          </div>
          <div className="archive-content">
            <div>
              <FileSpreadsheet size={17} />
              <div>
                <b>Tableurs CSV et données JSON</b>
                <p>
                  Profils, séances, notes, schémas, questionnaires, devis, règlements et historique.
                  {person ? '' : ' Inclut la gestion du cabinet et le journal.'}
                </p>
              </div>
            </div>
            <div>
              <Files size={17} />
              <div>
                <label>
                  <input
                    type="checkbox"
                    checked={withFiles}
                    disabled={busy}
                    onChange={(e) => {
                      include(e.target.checked)
                      check(false)
                    }}
                  />
                  Inclure les originaux · {sizeLabel(data.bytes)}
                </label>
                <p>
                  Photos, modèles 3D et documents
                  {!person ? ' ainsi que les justificatifs de dépenses' : ''}.
                </p>
              </div>
            </div>
          </div>
          <div className="archive-caution">
            <ShieldCheck size={18} />
            <p>
              Le ZIP est une copie lisible et non chiffrée. Les accès et les liens privés sont exclus.
              Cette action apparaît dans le journal du cabinet.
            </p>
          </div>
          <label className="check-line">
            <input
              type="checkbox"
              disabled={busy}
              checked={confirmed}
              onChange={(e) => check(e.target.checked)}
            />
            Je conserverai cette archive dans un espace protégé.
          </label>
          <ErrorBox error={error} />
          <div className="button-row">
            <button
              type="button"
              disabled={busy || !confirmed}
              className="btn"
              onClick={() => run(save)}
            >
              <Download size={17} />
              {busy
                ? bytes
                  ? 'Réception · ' + sizeLabel(bytes)
                  : 'Préparation…'
                : 'Télécharger le ZIP'}
            </button>
            {busy && (
              <button type="button" className="btn light" onClick={() => controller.current?.abort()}>
                Interrompre
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
export function DataArchive() {
  const { patients } = useWorkspace()
  const navigate = useNavigate()
  const [mode, choose] = useState<'all' | 'patient'>('all')
  const [person, pick] = useState<PatientSummary>()
  const [query, filter] = useState('')
  const [importing, open] = useState(false)
  const matches = patients.filter((p) => matchesPatient(p, query)).slice(0, 8)
  const scope = mode === 'patient' ? person : undefined
  return (
    <div className="data-archive">
      <section className="panel pad">
        <h2>
          <FileArchive size={19} />
          Récupérer mes données
        </h2>
        <div className="archive-range">
          <button type="button" aria-pressed={mode === 'all'} onClick={() => choose('all')}>
            Tout le cabinet
          </button>
          <button type="button" aria-pressed={mode === 'patient'} onClick={() => choose('patient')}>
            Un seul dossier
          </button>
        </div>
        {mode === 'patient' && !person ? (
          <div className="archive-search">
            <div>
              <Search size={16} />
              <input
                autoFocus
                aria-label="Rechercher un dossier à exporter"
                value={query}
                onChange={(e) => filter(e.target.value)}
                placeholder="Nom, numéro, téléphone…"
              />
            </div>
            {matches.map((p) => (
              <button type="button" key={p.id} onClick={() => pick(p)}>
                <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={34} />
                <span>
                  {patientName(p)}
                  <small>
                    {reference(p.number)}
                    {p.archivedAt ? ' · Archivé' : ''}
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
            {!matches.length && <p className="hint">Aucun dossier trouvé.</p>}
          </div>
        ) : (
          <>
            {mode === 'patient' && (
              <button
                type="button"
                className="link inline-icon archive-switch"
                onClick={() => pick(undefined)}
              >
                <X size={14} />
                Changer de patient
              </button>
            )}
            <ArchiveForm key={scope?.id ?? 'all'} person={scope} />
          </>
        )}
      </section>
      <aside className="stack">
        <section className="panel pad data-import">
          <span className="stat-symbol mint">
            <FileSpreadsheet size={22} />
          </span>
          <h2>Importer des profils fictifs</h2>
          <p>
            Vérifiez les colonnes et les doublons avant d’ajouter jusqu’à 500 dossiers par fichier CSV.
          </p>
          <div className="button-row">
            <Link className="btn sm" to="/app/reprise">
              Assistant de reprise
            </Link>
            <button type="button" className="btn light sm" onClick={() => open(true)}>
              Préparer un import
              <ArrowRight size={16} />
            </button>
          </div>
        </section>
        <section className="panel pad data-explain">
          <h2>
            <Archive size={18} />
            Dans l’archive
          </h2>
          <ul>
            {[
              'Un guide de lecture en français',
              'Un inventaire des fichiers et leurs empreintes SHA-256',
              'Des tableurs et des données structurées par rubrique',
            ].map((s) => (
              <li key={s}>
                <Check size={15} />
                {s}
              </li>
            ))}
          </ul>
          <p>
            Le tableur des patients peut servir de base à un nouvel import. La restauration automatique
            du cabinet complet depuis un ZIP n’est pas disponible.
          </p>
          <Link className="link inline-icon" to="/app/parametres?onglet=journal">
            Consulter le journal
            <ArrowRight size={15} />
          </Link>
        </section>
      </aside>
      {importing && (
        <PatientImport onClose={() => open(false)} onSuccess={() => navigate('/app/patients')} />
      )}
    </div>
  )
}
