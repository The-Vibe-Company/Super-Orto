import { useState, type ReactNode } from 'react'
import {
  Download,
  FileSpreadsheet,
  Check,
  Upload,
  ChevronDown,
  TriangleAlert,
  ClipboardPaste,
  PenLine,
  FileCheck2,
} from 'lucide-react'
import { importMaximum } from '../../shared/transfer'
import { ErrorBox, Modal } from '../components/Controls'
import { download } from '../lib/download'
import { csv, type Grid } from '../lib/csv'
import { useAction } from './context'
import '../styles/transfer.css'

export const saveCsv = (contents: string, name: string) =>
  download(contents, 'text/csv;charset=utf-8', 'super-orto-' + name + '.csv')
export type PreviewRow = {
  line: number
  name: string
  error: string
  detail?: string
  signature?: string
}
type Fields<K extends string> = { sheet: Grid<K>; labels: Record<K, string> }

function RowEditor<K extends string>({
  sheet,
  labels,
  item,
  close,
  update,
}: Fields<K> & { item: PreviewRow; close: () => void; update: (row: string[]) => void }) {
  const row = sheet.rows[item.line - 2]
  const [values, set] = useState(sheet.header.map((_, i) => row[i] ?? ''))
  return (
    <Modal
      title={'Corriger la ligne ' + item.line}
      onClose={close}
      icon={PenLine}
      wide
      footer={
        <>
          <button className="btn light" onClick={close}>
            Annuler
          </button>
          <button className="btn" onClick={() => update(values)}>
            <Check size={16} />
            Appliquer à l’aperçu
          </button>
        </>
      }
    >
      <div className="stack">
        {item.error && <p className="warning-line">{item.error}</p>}
        <p className="hint">
          Les corrections s’appliquent à l’aperçu uniquement. Votre fichier d’origine reste intact.
        </p>
        {row.length > sheet.header.length && (
          <p className="warning-line">
            Les valeurs supplémentaires sans en-tête seront écartées. Vérifiez le décalage des cellules
            avant de continuer.
          </p>
        )}
        <div className="form-grid">
          {sheet.header.map((header, i) => {
            const key = sheet.mapping[i]
            if (!key) return null
            const large = values[i].length > 70 || values[i].includes('\n') || key === 'body'
            const attrs = {
              value: values[i],
              'aria-label': labels[key],
              onChange: (e: { target: { value: string } }) =>
                set(values.map((v, j) => (j === i ? e.target.value : v))),
            }
            return (
              <label className={'field' + (large ? ' full' : '')} key={i}>
                <span>
                  {labels[key]}
                  {header !== labels[key] && <small>{header}</small>}
                </span>
                {large ? <textarea rows={4} {...attrs} /> : <input {...attrs} />}
              </label>
            )
          })}
        </div>
      </div>
    </Modal>
  )
}

export function ImportWizard<K extends string, T extends PreviewRow>({
  title,
  entry,
  labels,
  parse,
  review,
  required,
  template,
  instructions,
  notice,
  onClose,
  commit,
  extra,
  scope,
}: {
  title: string
  entry: string
  labels: Record<K, string>
  parse: (raw: string) => Grid<K>
  review: (sheet: Grid<K>) => T[]
  required: (mapping: (K | '')[]) => string
  template: () => string
  instructions: ReactNode
  notice: ReactNode
  onClose: () => void
  commit: (valid: T[]) => Promise<void>
  extra?: ReactNode
  scope: string
}) {
  const { busy, run, error, setError } = useAction()
  const [accepted, approve] = useState('')
  const [skip, setSkip] = useState('')
  const [sheet, setSheet] = useState<Grid<K>>()
  const [fileName, source] = useState('')
  const [pasted, paste] = useState('')
  const [limit, more] = useState(12)
  const [editing, edit] = useState<number>()
  const [problemsOnly, filter] = useState(false)
  const rows = sheet ? review(sheet) : []
  const items = rows.filter((i) => !i.error)
  const problems = rows.filter((i) => !!i.error)
  const count = items.length,
    bad = problems.length
  const reason = sheet ? required(sheet.mapping) : ''
  const signature = JSON.stringify(rows.map((r) => [r.line, r.name, r.detail, r.error, r.signature]))
  const allowed = count > 0 && !reason && accepted === signature && (!bad || skip === signature) && !busy
  const current = editing ? rows[editing - 2] : undefined
  const keys = Object.keys(labels) as K[]
  function replace(next?: Grid<K>) {
    setSheet(next)
    setSkip('')
    approve('')
    setError('')
    more(12)
    edit(undefined)
    filter(false)
  }
  function load(raw: string, name: string) {
    if (new Blob([raw]).size > 1_500_000) throw new Error('Choisissez un CSV de moins de 1,5 Mo.')
    const next = parse(raw)
    source(name)
    paste('')
    replace(next)
  }
  function read(file?: File) {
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
      load(text, file.name)
    })
  }
  function change(index: number, value: K | '') {
    if (!sheet) return
    replace({
      ...sheet,
      mapping: sheet.mapping.map((k, i) => (i === index ? value : k === value ? '' : k)),
    })
  }
  function savePreview() {
    if (!sheet) return
    const columns = sheet.mapping.flatMap((k, i) => (k ? [{ label: labels[k], i }] : []))
    saveCsv(
      csv([
        columns.map((c) => c.label),
        ...sheet.rows.map((row) => columns.map(({ i }) => row[i] ?? '')),
      ]),
      scope + '-apercu',
    )
  }
  function save() {
    if (!allowed) return
    void run(async () => {
      await commit(items)
      onClose()
    })
  }
  const visible = problemsOnly ? problems : [...problems, ...items]
  const label = entry + (count === 1 || entry.endsWith('s') ? '' : 's')
  return (
    <Modal
      title={title}
      icon={FileSpreadsheet}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" disabled={busy} onClick={onClose}>
            Fermer
          </button>
          {sheet && (
            <button className="btn" disabled={!allowed} onClick={save}>
              <Check size={16} />
              Importer {count} {label}
            </button>
          )}
        </>
      }
    >
      <div className="stack csv-wizard">
        <div className="warning-line">
          <TriangleAlert size={18} />
          Essai réservé aux données fictives. N’importez aucun fichier de patients réels.
        </div>
        {!sheet ? (
          <>
            <label className="csv-drop">
              <Upload size={23} />
              <b>Choisir ou déposer un fichier CSV</b>
              <span>Jusqu’à {importMaximum} lignes et 1,5 Mo · CSV ou TSV</span>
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
            <details className="csv-paste">
              <summary>
                <ClipboardPaste size={16} />
                Coller depuis un tableur <ChevronDown size={16} />
              </summary>
              <label className="field">
                Lignes avec en-têtes
                <textarea
                  autoComplete="off"
                  spellCheck={false}
                  rows={5}
                  value={pasted}
                  onChange={(e) => paste(e.target.value)}
                  placeholder="Collez les lignes, y compris les titres des colonnes."
                />
              </label>
              <button
                className="btn sm light"
                disabled={!pasted.trim() || busy}
                onClick={() => run(async () => load(pasted, 'Tableau collé'))}
              >
                Vérifier le tableau
              </button>
            </details>
            <p className="hint">{instructions}</p>
            <div className="button-row">
              <button className="btn light" onClick={() => saveCsv(template(), 'modele-' + scope)}>
                <Download size={16} />
                Télécharger le modèle
              </button>
              <button
                className="btn light"
                onClick={() => run(async () => load(template(), 'Exemple de reprise'))}
              >
                <FileCheck2 size={16} />
                Essayer le modèle
              </button>
            </div>
            {extra}
          </>
        ) : (
          <>
            <div className="csv-summary">
              <b>{fileName}</b>
              <button className="link" disabled={busy} onClick={() => replace()}>
                Changer
              </button>
            </div>
            <details className="csv-map" open={!!reason || sheet.mapping.some((k) => !k)}>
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
                    disabled={busy}
                    value={sheet.mapping[i]}
                    onChange={(e) => change(i, e.target.value as K | '')}
                  >
                    <option value="">Ignorer</option>
                    {keys.map((k) => (
                      <option key={k} value={k}>
                        {labels[k]}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </details>
            {reason ? (
              <ErrorBox error={reason} />
            ) : (
              <>
                <div className="csv-summary">
                  <b>
                    {count} valide{count === 1 ? '' : 's'} · {bad} à vérifier
                  </b>
                  {!!bad && (
                    <button className="link" onClick={() => filter(!problemsOnly)}>
                      {problemsOnly ? 'Tout voir' : 'Voir les erreurs'}
                    </button>
                  )}
                </div>
                <div className="csv-preview">
                  {visible.slice(0, limit).map((item) => (
                    <div key={item.line}>
                      <span>{item.line}</span>
                      <b>
                        {item.name.trim() || 'Identité manquante'}
                        {item.detail && <small>{item.detail}</small>}
                      </b>
                      <span className={item.error ? 'late' : 'valid'}>{item.error || 'Prêt'}</span>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Corriger dans l’aperçu"
                        aria-label={'Corriger la ligne ' + item.line}
                        disabled={busy}
                        onClick={() => edit(item.line)}
                      >
                        <PenLine size={15} />
                      </button>
                    </div>
                  ))}
                  {limit < visible.length && (
                    <button className="link" onClick={() => more(limit + 25)}>
                      Voir plus
                    </button>
                  )}
                </div>
                <div className="csv-tools">
                  {!!bad && (
                    <button
                      className="link inline-icon"
                      onClick={() =>
                        saveCsv(
                          csv([['Ligne', 'Motif'], ...problems.map((p) => [p.line, p.error])]),
                          'controles',
                        )
                      }
                    >
                      <Download size={14} />
                      Rapport des erreurs
                    </button>
                  )}
                  <button
                    className="link inline-icon"
                    onClick={savePreview}
                    title="Toutes les lignes, colonnes associées uniquement"
                  >
                    <Download size={14} />
                    Sauvegarder l’aperçu
                  </button>
                </div>
                <p className="hint">{notice}</p>
                {!!bad && !!count && (
                  <label className="check-line">
                    <input
                      type="checkbox"
                      checked={skip === signature}
                      disabled={busy}
                      onChange={(e) => setSkip(e.target.checked ? signature : '')}
                    />
                    Ignorer les {bad} lignes signalées et conserver uniquement les lignes valides.
                  </label>
                )}
                {!!count && (
                  <label className="check-line">
                    <input
                      type="checkbox"
                      checked={accepted === signature}
                      disabled={busy}
                      onChange={(e) => approve(e.target.checked ? signature : '')}
                    />
                    Je confirme qu’il s’agit de données fictives et que les colonnes sont correctes.
                  </label>
                )}
              </>
            )}
          </>
        )}
        <ErrorBox error={error} />
      </div>
      {sheet && current && (
        <RowEditor
          sheet={sheet}
          labels={labels}
          item={current}
          close={() => edit(undefined)}
          update={(row) =>
            replace({ ...sheet, rows: sheet.rows.map((r, j) => (j === current.line - 2 ? row : r)) })
          }
        />
      )}
    </Modal>
  )
}
