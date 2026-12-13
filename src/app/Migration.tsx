import { lazy, Suspense, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Database,
  Download,
  FileSpreadsheet,
  FolderSync,
  History,
  Link2,
  PenLine,
  Search,
  ShieldCheck,
  Upload,
  UsersRound,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import type { UnlinkedReferrer } from '../../shared/directory'
import { formatDay, today } from '../../shared/dates'
import { matchesPatient, patientName, reference, type PatientSummary } from '../../shared/models'
import { importKinds, sourceRefSchema, type ImportRun, type ImportKind } from '../../shared/transfer'
import { csv, sampleCsv } from '../lib/csv'
import { Avatar, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useSectionView, useWorkspace, useWrite } from './context'
import { sampleIndex } from '../imports/examples'
import { HistoryImport, HistoryDetails } from './HistoryImport'
import { historyTemplate } from '../lib/historyCsv'
import { useVisits } from './usePlanning'
import { PatientImport } from './Transfer'
import { saveCsv } from './ImportWizard'
import '../styles/migration.css'
const DocumentImport = lazy(() => import('../imports/DocumentImport'))

type IndexRow = Pick<PatientSummary, 'sourceRef' | 'number' | 'firstName' | 'lastName' | 'birthDate'> & {
  archived: boolean
}
function EditReference({ p, close }: { p: PatientSummary; close: () => void }) {
  const [value, set] = useState(p.sourceRef ?? '')
  const write = useWrite()
  const { run, busy, error } = useAction()
  const valid = sourceRefSchema.safeParse(value)
  async function save() {
    await write('/transfer/reference/' + p.id, 'PATCH', { version: p.version, sourceRef: value })
    toast.success('Référence mise à jour')
    close()
  }
  return (
    <Modal
      title="Référence d’origine"
      icon={Link2}
      onClose={close}
      footer={
        <>
          <button className="btn light" onClick={close}>
            Annuler
          </button>
          <button
            className="btn"
            disabled={busy || !valid.success || valid.data === (p.sourceRef ?? '')}
            onClick={() => run(save)}
          >
            <Check size={16} />
            {valid.data ? 'Enregistrer' : 'Retirer la référence'}
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="person">
          <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} />
          <div>
            <b>{patientName(p)}</b>
            <small>
              {reference(p.number)} · {formatDay(p.birthDate)}
            </small>
          </div>
        </div>
        <label className="field">
          Numéro dans l’ancien logiciel
          <input
            data-focus
            value={value}
            maxLength={64}
            placeholder="Ex. AZ-120"
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <p className="hint">
          Cette référence doit être unique dans le cabinet. Les lettres sont mises en majuscules et les
          zéros en début de numéro sont conservés. Une correction ne déplace aucune donnée déjà importée.
        </p>
        {!valid.success && (
          <ErrorBox error="Utilisez des lettres sans accent, des chiffres, des espaces ou les caractères . - _ /, en commençant par une lettre ou un chiffre." />
        )}
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}

function Correspondence({ run, all }: { run?: ImportRun; all: () => void }) {
  const { patients } = useWorkspace()
  const [term, search] = useState('')
  const [filter, show] = useState('all')
  const [current, edit] = useState<PatientSummary>()
  const [limit, more] = useState(15)
  const write = useWrite()
  const action = useAction()
  const visible = patients
    .filter(
      (p) =>
        (!run || p.importId === run.id) &&
        matchesPatient(p, term) &&
        (filter === 'all' || (filter === 'missing' ? !p.sourceRef : !!p.sourceRef)),
    )
    .sort((a, b) => a.number - b.number)
  function exportRows() {
    void action.run(async () => {
      const rows = await write<IndexRow[]>('/transfer/index', 'POST', { ids: visible.map((p) => p.id) })
      saveCsv(
        csv([
          ['Référence d’origine', 'N° Super Orto', 'Nom', 'Prénom', 'Date de naissance', 'Archivé'],
          ...rows.map((p) => [
            p.sourceRef ?? '',
            reference(p.number),
            p.lastName,
            p.firstName,
            p.birthDate,
            p.archived ? 'Oui' : 'Non',
          ]),
        ]),
        'correspondances-' + today(),
      )
    })
  }
  return (
    <section className="panel migration-index">
      <div className="migration-title">
        <h2>
          <Link2 size={18} />
          Correspondances <span>{visible.length}</span>
        </h2>
        <button className="btn sm light" disabled={!visible.length || action.busy} onClick={exportRows}>
          <Download size={15} />
          Tableau CSV
        </button>
      </div>
      {run && (
        <button className="link inline-icon migration-run-filter" onClick={all}>
          Import du {formatDay(run.createdAt, 'dd/LL/yyyy à HH:mm')} · {run.total} dossier
          {run.total > 1 ? 's' : ''} <X size={14} />
        </button>
      )}
      {patients.length > 0 ? (
        <>
          <div className="list-filters">
            <label className="search-field">
              <Search size={16} />
              <input
                aria-label="Rechercher une correspondance"
                type="search"
                value={term}
                onChange={(e) => search(e.target.value)}
                placeholder="Nom, ancienne référence…"
              />
            </label>
            <select
              aria-label="Filtrer les références"
              value={filter}
              onChange={(e) => show(e.target.value)}
            >
              <option value="all">Tous les dossiers</option>
              <option value="known">Avec référence</option>
              <option value="missing">À compléter</option>
            </select>
          </div>
          <ErrorBox error={action.error} />
          {visible.length ? (
            <div className="migration-rows">
              <div className="migration-legend">
                <span>Patient</span>
                <span>Réf. d’origine</span>
                <span>Super Orto</span>
                <span />
              </div>
              {visible.slice(0, limit).map((p) => (
                <div key={p.id} className="migration-person">
                  <Link className="person" to={'/app/patients/' + p.id}>
                    <Avatar name={patientName(p)} color={p.number} portrait={p.portrait} size={36} />
                    <div>
                      <b>
                        {patientName(p)} <ArrowUpRight size={13} />
                      </b>
                      <small>
                        {p.archivedAt
                          ? 'Archivé'
                          : p.birthDate
                            ? formatDay(p.birthDate)
                            : 'Naissance non précisée'}
                      </small>
                    </div>
                  </Link>
                  <span className="migration-ref">{p.sourceRef || '—'}</span>
                  <span>{reference(p.number)}</span>
                  {!p.archivedAt && (
                    <button
                      className="icon-btn"
                      title="Modifier la référence"
                      aria-label={'Référence de ' + patientName(p)}
                      onClick={() => edit(p)}
                    >
                      <PenLine size={16} />
                    </button>
                  )}
                </div>
              ))}
              {visible.length > limit && (
                <button className="link" onClick={() => more(limit + 45)}>
                  Afficher plus de dossiers
                </button>
              )}
            </div>
          ) : (
            <Empty icon={Search} title="Aucun résultat">
              Modifiez la recherche ou le filtre de référence.
            </Empty>
          )}
        </>
      ) : (
        <Empty icon={FolderSync} title="Préparez vos premiers dossiers">
          Chaque patient importé aura un numéro Super Orto. Son ancienne référence apparaîtra à côté pour
          faciliter la transition.
        </Empty>
      )}
      {current && <EditReference p={current} close={() => edit(undefined)} />}
    </section>
  )
}

export default function Migration() {
  const { patients, clinic, identity } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const { visits } = useVisits()
  const { data: loose = [] } = useLiveResource<UnlinkedReferrer[]>('/directory/unlinked')
  const [mode, choose] = useSectionView(Object.keys(importKinds))
  const sample = mode === 'files' && !!identity.user.demoUntil && params.get('exemple') === '1'
  const selectedKind = mode as ImportKind
  const [report, showReport] = useState<ImportRun>()
  const [importing, open] = useState(false)
  function closeDocuments() {
    open(false)
    if (sample) {
      const next = new URLSearchParams(params)
      next.delete('exemple')
      setParams(next, { replace: true })
    }
  }
  const [selected, select] = useState<ImportRun>()
  const { data: runs, isPending, error } = useLiveResource<ImportRun[]>('/transfer/runs')
  const [limit, more] = useState(7)
  const imported = patients.filter((p) => p.importId).length
  return (
    <>
      <div className="page-title">
        <div>
          <h1>Assistant de reprise</h1>
          <p>Préparez votre passage à Super Orto avec des fichiers fictifs.</p>
        </div>
        <Link to="/app/parametres?onglet=donnees" className="btn light">
          <Database size={16} />
          Sauvegarde du cabinet
        </Link>
      </div>
      <section className="migration-hero">
        <div>
          <span>
            <ShieldCheck size={15} />
            Essai · données fictives uniquement
          </span>
          <h2>
            De votre ancien logiciel
            <br />
            <em>à Super Orto.</em>
          </h2>
          <p>
            {mode === 'profiles'
              ? 'Associez les colonnes, corrigez les lignes et vérifiez les doublons avant de valider.'
              : mode === 'notes'
                ? 'Rattachez les notes à chaque dossier en conservant les dates et les auteurs d’origine.'
                : mode === 'files'
                  ? 'Retrouvez vos photos, PDF et modèles 3D dans les bons dossiers. Vérifiez le contenu avant de l’envoyer.'
                  : 'Retrouvez les séances passées et les prochains rendez-vous dans votre agenda.'}
          </p>
          <div className="migration-modes" role="group" aria-label="Contenu à importer">
            {(Object.keys(importKinds) as ImportKind[]).map((k) => (
              <button key={k} aria-pressed={mode === k} onClick={() => choose(k)}>
                {importKinds[k]}
              </button>
            ))}
          </div>
          <div className="button-row">
            <button className="btn" onClick={() => open(true)}>
              <Upload size={16} />
              Importer les {importKinds[selectedKind].toLowerCase()}
            </button>
            <button
              className="btn light"
              onClick={() =>
                saveCsv(
                  selectedKind === 'profiles'
                    ? sampleCsv()
                    : selectedKind === 'files'
                      ? sampleIndex(patients)
                      : historyTemplate(selectedKind, patients, clinic, visits),
                  'modele-' + (mode === 'profiles' ? 'patients' : mode),
                )
              }
            >
              <FileSpreadsheet size={16} />
              Modèle CSV
            </button>
          </div>
        </div>
      </section>
      <div className="migration-grid">
        <Correspondence key={selected?.id || 'all'} run={selected} all={() => select(undefined)} />
        <aside className="stack">
          <section className="panel migration-history">
            <div className="migration-title">
              <h2>
                <History size={19} />
                Historique des imports
              </h2>
            </div>
            {isPending ? (
              <Working />
            ) : error ? (
              <ErrorBox error={error} />
            ) : runs?.length ? (
              <div>
                {runs.slice(0, limit).map((r) => (
                  <button
                    key={r.id}
                    aria-pressed={selected?.id === r.id}
                    onClick={() =>
                      r.kind === 'profiles'
                        ? select(selected?.id === r.id ? undefined : r)
                        : showReport(r)
                    }
                  >
                    <span>
                      <b>
                        {importKinds[r.kind]} · {r.total}
                      </b>
                      <small>
                        {formatDay(r.createdAt, 'dd/LL/yyyy · HH:mm')} · {r.author || 'Ancien membre'}
                      </small>
                      {r.total !== r.remaining && <small>{r.remaining} encore dans le cabinet</small>}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                ))}
                {limit < runs.length && (
                  <button className="link" onClick={() => more(limit + 15)}>
                    Afficher plus
                  </button>
                )}
              </div>
            ) : (
              <div className="migration-welcome">
                <p>Aucun fichier importé pour le moment.</p>
                <p>
                  {mode === 'files'
                    ? 'Ouvrez l’import puis « Essayer avec 3 documents » pour examiner une photo, une arcade 3D et un PDF sans les enregistrer.'
                    : 'Pour essayer, ouvrez l’import et choisissez « Essayer le modèle ». Vous pourrez le vérifier sans enregistrer.'}
                </p>
              </div>
            )}
          </section>
          {!!loose.length && (
            <section className="panel migration-guide">
              <h2>
                <Link2 size={18} />
                Adresseurs à relier
              </h2>
              <p>
                {loose.length} dossier{loose.length > 1 ? 's ont' : ' a'} un correspondant saisi en texte
                libre. Vérifiez les noms avant de les associer à l’annuaire.
              </p>
              <Link className="link inline-icon" to="/app/correspondants">
                Ouvrir l’annuaire <ArrowRight size={15} />
              </Link>
            </section>
          )}
          <section className="panel migration-guide">
            <h2>
              <UsersRound size={18} />
              {imported} dossier{imported === 1 ? '' : 's'} importé{imported === 1 ? '' : 's'}
            </h2>
            <p>
              Un identifiant de l’ancien logiciel correspond à un seul dossier du cabinet, y compris dans
              les archives.
            </p>
            <Link className="link inline-icon" to="/app/patients">
              Ouvrir la patientèle <ArrowRight size={15} />
            </Link>
          </section>
        </aside>
      </div>
      {report && <HistoryDetails run={report} close={() => showReport(undefined)} />}
      {importing && (mode === 'notes' || mode === 'visits') && (
        <HistoryImport kind={mode} close={() => open(false)} />
      )}
      {(importing || sample) && mode === 'files' && (
        <Suspense fallback={<Working />}>
          <DocumentImport
            sample={sample}
            close={closeDocuments}
            openReport={(r) => {
              closeDocuments()
              showReport(r)
            }}
          />
        </Suspense>
      )}
      {importing && mode === 'profiles' && (
        <PatientImport fromHub onClose={() => open(false)} onSuccess={() => select(undefined)} />
      )}
    </>
  )
}
