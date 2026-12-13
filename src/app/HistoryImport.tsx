import { reasonNames } from '../../shared/reasons'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowUpRight, CalendarRange, NotebookPen, Search, Files } from 'lucide-react'
import { formatDay } from '../../shared/dates'
import { matchesPatient, patientName, reference } from '../../shared/models'
import { states, timeText } from '../../shared/planning'
import { noteIdentity, type HistoryRow, type ImportDetail } from '../../shared/historyImport'
import { type ImportRun } from '../../shared/transfer'
import {
  historyTemplate,
  missingFields,
  noteLabels,
  parseNotes,
  parseVisits,
  reviewNotes,
  reviewVisits,
  visitLabels,
} from '../lib/historyCsv'
import { ApiError } from '../lib/api'
import { Avatar, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useResource, useWorkspace, useWrite } from './context'
import { useVisits } from './usePlanning'
import { ImportWizard } from './ImportWizard'

export function HistoryImport({ kind, close }: { kind: 'notes' | 'visits'; close: () => void }) {
  const { patients, clinic } = useWorkspace()
  const { visits, isPending, error } = useVisits()
  const [existing, flag] = useState(new Set<string>())
  const write = useWrite()
  const people = patients.some((p) => !p.archivedAt)
  async function save(rows: HistoryRow[]) {
    const body = { demoOnly: true, rows }
    if (new Blob([JSON.stringify(body)]).size > 2 * 1024 * 1024)
      throw new Error('Ce lot est trop volumineux. Répartissez les lignes sur deux fichiers.')
    try {
      const result = await write<{ count: number }>('/transfer/import/' + kind, 'POST', body)
      toast.success(
        result.count +
          (kind === 'notes' ? ' note' : ' rendez-vous') +
          (result.count > 1 && kind === 'notes' ? 's' : '') +
          ' importé' +
          (kind === 'notes' ? 'e' : '') +
          (result.count > 1 ? 's' : ''),
      )
    } catch (error) {
      if (error instanceof ApiError && error.duplicateLines) {
        const duplicates = new Set(error.duplicateLines)
        flag(
          new Set([
            ...existing,
            ...rows.flatMap((r) => ('note' in r && duplicates.has(r.line) ? [noteIdentity(r)] : [])),
          ]),
        )
      }
      throw error
    }
  }
  const common = {
    onClose: close,
    scope: kind,
    template: () => historyTemplate(kind, patients, clinic, visits),
    required: (mapping: string[]) => missingFields(mapping, kind),
    instructions: (
      <>
        Reliez chaque ligne par sa référence d’origine, son numéro Super Orto ou ses nom, prénom et date
        de naissance. Si plusieurs informations sont fournies, elles doivent toutes concorder.
        {kind === 'visits'
          ? ' Utilisez les dates au format 15/06/2026 et les heures au format 09:30. Pour les rendez-vous passés, renseignez Terminé, Absent ou Annulé. Indiquez le praticien par son nom ou son e-mail. La colonne facultative « Passages praticien » accepte des plages de cinq minutes, par exemple 09:00-09:10 / 09:20-09:30. Laissez-la vide pour réserver le praticien sur toute la séance.'
          : ' La catégorie par défaut est « Séance ». L’auteur d’origine sera signalé comme provenant de l’import.'}
        {!people && (
          <strong className="migration-tip">
            Ajoutez d’abord les dossiers. Les exemples utilisent la référence AZ-120 du modèle de
            patientèle.
          </strong>
        )}
      </>
    ),
  }
  if (kind === 'notes')
    return (
      <ImportWizard
        {...common}
        title="Importer les notes"
        entry="note"
        labels={noteLabels}
        parse={parseNotes}
        review={(s) => reviewNotes(s, patients, existing)}
        commit={(rows) => save(rows.map((r) => r.record!))}
        notice="Le texte des notes est vérifié à la validation. En cas de doublon avec une note du cabinet, l’import s’arrête pour vous permettre d’écarter les lignes concernées. Les catégories Appel et Administratif sont également accessibles aux assistants."
      />
    )
  if (isPending || error)
    return (
      <Modal title="Importer les rendez-vous" icon={CalendarRange} onClose={close}>
        {isPending ? <Working /> : <ErrorBox error={error} />}
      </Modal>
    )
  return (
    <ImportWizard
      {...common}
      title="Importer les rendez-vous"
      entry="rendez-vous"
      labels={visitLabels}
      parse={parseVisits}
      review={(s) => reviewVisits(s, patients, clinic, visits)}
      commit={(rows) => save(rows.map((r) => r.record!))}
      notice="Les rendez-vous à venir sont planifiés par défaut. Les conflits de patient, de praticien et de fauteuil sont vérifiés avec tout l’agenda. Aucun message n’est envoyé."
      extra={<p className="hint">Motifs acceptés · {reasonNames(clinic.settings).join(', ')}</p>}
    />
  )
}
export function HistoryDetails({ run, close }: { run: ImportRun; close: () => void }) {
  const { patients } = useWorkspace()
  const byPatient = new Map(patients.map((p) => [p.id, p]))
  const { data, error, isPending } = useResource<ImportDetail[]>('/transfer/runs/' + run.id)
  const [filter, search] = useState('')
  const notes = run.kind === 'notes'
  const documents = run.kind === 'files'
  const rows =
    data?.flatMap((r) => {
      const p = byPatient.get(r.patientId)
      return p && matchesPatient(p, filter) ? [{ p, r }] : []
    }) ?? []
  return (
    <Modal
      title={documents ? 'Documents importés' : notes ? 'Notes importées' : 'Rendez-vous importés'}
      icon={documents ? Files : notes ? NotebookPen : CalendarRange}
      onClose={close}
      wide
      footer={
        <button className="btn light" onClick={close}>
          Fermer
        </button>
      }
    >
      <div className="stack">
        <p className="hint">
          Import du {formatDay(run.createdAt, 'dd/LL/yyyy à HH:mm')} · {run.author || 'Ancien membre'} ·{' '}
          {run.total} ligne{run.total > 1 ? 's' : ''} à l’origine. Les informations affichées reflètent
          les dossiers actuels.
        </p>
        <label className="search-field">
          <Search size={16} />
          <input
            aria-label="Rechercher dans cet import"
            type="search"
            placeholder="Nom ou référence du patient…"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {isPending ? (
          <Working />
        ) : error ? (
          <ErrorBox error={error} />
        ) : !rows.length ? (
          <Empty icon={Search} title="Aucune ligne trouvée">
            {filter ? 'Modifiez la recherche.' : 'Les éléments de cet import ont été retirés.'}
          </Empty>
        ) : (
          <div className="migration-detail">
            {rows.map(({ p, r }) => (
              <Link
                key={r.id}
                to={
                  '/app/patients/' +
                  p.id +
                  '?onglet=' +
                  (documents ? 'documents&piece=' + r.id : notes ? 'notes' : 'rdv')
                }
              >
                <div className="person">
                  <Avatar name={patientName(p)} color={p.number} portrait={p.portrait} size={34} />
                  <div>
                    <b>{patientName(p)}</b>
                    <small>
                      {reference(p.number)}
                      {p.sourceRef && ' · ' + p.sourceRef}
                      {p.archivedAt && ' · Archivé'}
                    </small>
                  </div>
                </div>
                <span>
                  <b>
                    {formatDay(r.day)}
                    {r.minute !== null ? ' à ' + timeText(r.minute) : ''}
                  </b>
                  <small>
                    {r.kind}
                    {r.status ? ' · ' + states[r.status] : r.sourceAuthor ? ' · ' + r.sourceAuthor : ''}
                  </small>
                </span>
                <ArrowUpRight size={15} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
