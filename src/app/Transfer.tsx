import { useMemo, useState } from 'react'
import { Download, FileSpreadsheet, Check, Upload, ChevronDown, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { today } from '../../shared/dates'
import { importMaximum } from '../../shared/transfer'
import { Confirm, ErrorBox, Modal } from '../components/Controls'
import {
  columns,
  keys,
  parseSheet,
  reviewSheet,
  sampleCsv,
  exportProfiles,
  csv,
  type Parsed,
  type Mapping,
  type ExportProfile,
} from '../lib/csv'
import { download } from '../lib/download'
import { useWorkspace, useAction, useWrite } from './context'
import '../styles/transfer.css'

const save = (contents: string, name: string) =>
  download(contents, 'text/csv;charset=utf-8', 'super-orto-' + name + '.csv')
export function PatientImport({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const { patients } = useWorkspace()
  const write = useWrite()
  const [accepted, setAccepted] = useState(false)
  const [skip, setSkip] = useState(false)
  const [sheet, setSheet] = useState<Parsed>()
  const [fileName, setFileName] = useState('')
  const [limit, setLimit] = useState(12)
  const { busy, run, error, setError } = useAction()
  const control = useMemo(() => sheet && reviewSheet(sheet, patients), [sheet, patients])
  const ready = !!sheet && sheet.mapping.includes('firstName') && sheet.mapping.includes('lastName')
  const count = control?.profiles.length ?? 0
  const refused = control?.problems.length ?? 0
  const allowed = count > 0 && accepted && (!refused || skip) && ready && !busy
  const read = (file?: File) => {
    if (!file) return
    void run(async () => {
      if (file.size > 1_500_000) throw new Error('Choisissez un CSV de moins de 1,5 Mo.')
      const buffer = await file.arrayBuffer()
      let text: string
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
      } catch {
        text = new TextDecoder('windows-1252').decode(buffer)
      }
      const candidate = parseSheet(text)
      setSheet(candidate)
      setFileName(file.name)
      setSkip(false)
      setAccepted(false)
      setLimit(12)
    })
  }
  function mapColumn(index: number, value: Mapping[number]) {
    if (!sheet) return
    const mapping = sheet.mapping.map((k, i) => (index === i ? value : k === value ? '' : k))
    setSheet({ ...sheet, mapping })
    setSkip(false)
    setAccepted(false)
    setError('')
    setLimit(12)
  }
  function confirm() {
    if (!allowed || !control) return
    void run(async () => {
      const result = await write<{ count: number }>('/transfer/import', 'POST', {
        demoOnly: true,
        profiles: control.profiles,
      })
      toast.success(result.count === 1 ? 'Un dossier importé' : result.count + ' dossiers importés')
      onSuccess()
      onClose()
    })
  }
  return (
    <Modal
      title="Importer une patientèle"
      icon={FileSpreadsheet}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={onClose}>
            Fermer
          </button>
          {!!sheet && (
            <button className="btn" onClick={confirm} disabled={!allowed}>
              <Check size={16} />
              Importer {count} dossier{count === 1 ? '' : 's'}
            </button>
          )}
        </>
      }
    >
      <div className="stack">
        <div className="warning-line">
          <TriangleAlert size={18} />
          Essai réservé aux données fictives. N’importez aucun fichier de patients réels.
        </div>
        {!sheet ? (
          <>
            <label className="csv-drop">
              <Upload size={23} />
              <b>Choisir un fichier CSV</b>
              <span>Jusqu’à {importMaximum} dossiers et 1,5 Mo par fichier</span>
              <input
                aria-label="Fichier CSV"
                type="file"
                accept=".csv,.tsv,text/csv,text/tab-separated-values"
                disabled={busy}
                onChange={(e) => {
                  read(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </label>
            <p className="hint">
              La première ligne doit contenir les titres de colonnes. Seuls le nom et le prénom sont
              indispensables. Les dates peuvent s’écrire 15/06/2012 ou 2012-06-15. Les contrôles sont
              effectués sur cet appareil.
            </p>
            <div>
              <button className="btn light" onClick={() => save(sampleCsv(), 'modele')}>
                <Download size={16} />
                Télécharger le modèle
              </button>
            </div>
          </>
        ) : (
          control && (
            <>
              <div className="csv-summary">
                <b>{fileName}</b>
                <button
                  className="link"
                  onClick={() => {
                    setSheet(undefined)
                    setError('')
                  }}
                >
                  Changer
                </button>
              </div>
              <details className="csv-map" open={!ready || sheet.mapping.some((k) => !k)}>
                <summary>
                  <ChevronDown size={16} />
                  Correspondance des colonnes · {sheet.mapping.filter(Boolean).length}/
                  {sheet.header.length}
                </summary>
                {sheet.header.map((h, i) => (
                  <label key={i}>
                    <span>
                      {h || 'Colonne ' + (i + 1)}
                      <small>{sheet.rows[0][i]}</small>
                    </span>
                    <select
                      aria-label={'Associer ' + (h || 'colonne ' + (i + 1))}
                      value={sheet.mapping[i]}
                      onChange={(e) => mapColumn(i, e.target.value as Mapping[number])}
                    >
                      <option value="">Ignorer</option>
                      {keys.map((k) => (
                        <option key={k} value={k}>
                          {columns[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </details>
              {!ready ? (
                <ErrorBox error="Associez au moins les colonnes Nom et Prénom pour continuer." />
              ) : (
                <>
                  <div className="csv-summary">
                    <b>
                      {count} valide{count === 1 ? '' : 's'} · {refused} à vérifier
                    </b>
                    {!!refused && (
                      <button
                        className="link"
                        onClick={() =>
                          save(
                            csv([['Ligne', 'Motif'], ...control.problems.map((p) => [p.line, p.error])]),
                            'controles',
                          )
                        }
                      >
                        Rapport des erreurs
                      </button>
                    )}
                  </div>
                  <div className="csv-preview">
                    {[...control.items]
                      .sort((a, b) => Number(!!b.error) - Number(!!a.error))
                      .slice(0, limit)
                      .map((item) => (
                        <div key={item.line}>
                          <span>{item.line}</span>
                          <b>{item.name.trim() || 'Identité manquante'}</b>
                          <span className={item.error ? 'late' : 'valid'}>{item.error || 'Prêt'}</span>
                        </div>
                      ))}
                    {limit < sheet.rows.length && (
                      <button className="link" onClick={() => setLimit((n) => n + 25)}>
                        Voir plus
                      </button>
                    )}
                  </div>
                  {!!refused && !!count && (
                    <label className="check-line">
                      <input
                        type="checkbox"
                        checked={skip}
                        onChange={(e) => setSkip(e.target.checked)}
                      />
                      Ignorer les {refused} lignes signalées et conserver uniquement les dossiers
                      valides.
                    </label>
                  )}
                  {!!count && (
                    <label className="check-line">
                      <input
                        type="checkbox"
                        checked={accepted}
                        onChange={(e) => setAccepted(e.target.checked)}
                      />
                      Je confirme qu’il s’agit de données fictives et que les colonnes sont correctes.
                    </label>
                  )}
                  <p className="hint">
                    Les dossiers sont ajoutés en suivi avec de nouveaux numéros. Les dossiers existants,
                    y compris les archives, ne sont jamais remplacés.
                  </p>
                </>
              )}
            </>
          )
        )}
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}
export function Transfer({ ids, onSuccess }: { ids: string[]; onSuccess: () => void }) {
  const [dialog, setDialog] = useState('')
  const { clinic } = useWorkspace()
  const write = useWrite()
  if (clinic.role !== 'owner') return null
  return (
    <>
      <button className="btn light" onClick={() => setDialog('import')}>
        <Upload size={16} />
        Importer
      </button>
      {ids.length > 0 && (
        <button className="btn light" onClick={() => setDialog('export')}>
          <Download size={16} />
          Exporter
        </button>
      )}
      {dialog === 'import' && <PatientImport onClose={() => setDialog('')} onSuccess={onSuccess} />}
      {dialog === 'export' && (
        <Confirm
          title="Exporter la sélection ?"
          label="Télécharger le CSV"
          onClose={() => setDialog('')}
          onConfirm={async () => {
            const rows = await write<ExportProfile[]>('/transfer/export', 'POST', { ids })
            save(exportProfiles(rows), 'patients-' + today())
            toast.success('Export prêt')
          }}
        >
          Le fichier contiendra les coordonnées et le suivi de {ids.length} dossier
          {ids.length === 1 ? '' : 's'} selon vos filtres, toutes pages confondues. Les notes de séance
          et les pièces jointes sont exclues.
        </Confirm>
      )}
    </>
  )
}
