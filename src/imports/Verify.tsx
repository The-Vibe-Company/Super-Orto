import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  CheckCheck,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileSearch,
  Files,
  Folders,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { formatDay } from '../../shared/dates'
import { patientName, plain, reference } from '../../shared/models'
import { sizeLabel } from '../../shared/media'
import type { ImportRun } from '../../shared/transfer'
import type { OriginalIndex } from '../../shared/documentImport'
import { csv } from '../../shared/tabular'
import { useAction, useLiveResource, useWorkspace } from '../app/context'
import { saveCsv } from '../app/ImportWizard'
import { ErrorBox, Empty, Modal } from '../components/Controls'
import { api } from '../lib/api'
import {
  batchReview,
  bundle,
  firstBatch,
  reviewOriginals,
  sameBatch,
  type Selection,
  type OriginalReview,
} from './review'
import type { FileSource, OriginalCandidate } from './catalogue'
import { FileGlyph, Inspect } from './Inspect'

type Props = {
  source: FileSource
  index: OriginalIndex
  close: () => void
  restart: () => void
  openReport: (r: ImportRun) => void
}
const labels = {
  all: 'Tous',
  ready: 'Prêts',
  problem: 'À vérifier',
  duplicate: 'Doublons',
  imported: 'Classés',
}
type Filter = keyof typeof labels
const sourceLabels = { csv: 'Index CSV', folder: 'Fichiers locaux', archive: 'Copie Super Orto' }
const needsWork = (item: OriginalReview) => item.state === 'review' || item.state === 'missing'
const count = (n: number, s: string) => n + ' ' + s + (n > 1 ? 's' : '')
function Commit({
  frozen,
  valid,
  total,
  saving,
  error,
  close,
  submit,
}: {
  frozen: Selection
  valid: boolean
  total: number
  saving: boolean
  error: string
  close: () => void
  submit: () => void
}) {
  const { patients } = useWorkspace()
  const [consent, agree] = useState(false)
  const groups = new Map<string, Selection['files']>()
  for (const item of frozen.files) {
    const patient = item.row.patientId
    if (!groups.has(patient)) groups.set(patient, [])
    groups.get(patient)!.push(item)
  }
  const hidden = total - frozen.files.length
  const admin = frozen.files.filter((f) => f.row.meta.category === 'Administratif').length
  return (
    <Modal
      title="Confirmer les documents"
      icon={ClipboardCheck}
      onClose={close}
      wide
      footer={
        <>
          <button className="btn light" type="button" disabled={saving} onClick={close}>
            Relire le lot
          </button>
          <button
            className="btn"
            type="button"
            disabled={!consent || !valid || saving || !!error}
            onClick={submit}
          >
            {saving ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}Classer{' '}
            {count(frozen.files.length, 'document')}
          </button>
        </>
      }
    >
      <div className="oi-commit">
        <div className="oi-summary">
          <Folders size={22} />
          <strong>
            {count(frozen.files.length, 'document')} · {sizeLabel(frozen.bytes)}
          </strong>
          <span>{count(groups.size, 'dossier')}</span>
        </div>
        {valid ? (
          <div className="oi-groups">
            {[...groups].map(([key, files]) => {
              const p = patients.find((p) => p.id === key)!
              return (
                <section key={key}>
                  <h3>
                    {patientName(p)}{' '}
                    <span>
                      {reference(p.number)}
                      {p.birthDate ? ' · ' + formatDay(p.birthDate) : ''}
                    </span>
                  </h3>
                  {files.map(({ row }) => (
                    <p key={row.line}>
                      <b>{row.meta.title}</b>
                      <span>
                        {formatDay(row.meta.date)} · {row.meta.category}
                      </span>
                    </p>
                  ))}
                </section>
              )
            })}
          </div>
        ) : (
          <p className="warning-line" role="alert">
            La sélection ou les dossiers ont changé. Relisez le lot avant de continuer.
          </p>
        )}
        {hidden > 0 && (
          <p className="hint">
            {count(hidden, 'ligne')} hors sélection. Seuls les documents listés ici seront classés.
          </p>
        )}
        {admin > 0 && (
          <p className="oi-notice">
            <ShieldCheck size={17} />
            {admin === 1
              ? 'Un document administratif sera visible'
              : 'Les ' + admin + ' documents administratifs seront visibles'}{' '}
            par les assistants du cabinet.
          </p>
        )}
        <label className="check-line">
          <input
            type="checkbox"
            checked={consent}
            disabled={!valid || saving}
            onChange={(e) => agree(e.target.checked)}
          />
          Ces documents sont fictifs et j’ai vérifié chaque dossier de destination.
        </label>
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}

export function Verify({ source, index, close, restart, openReport }: Props) {
  const { patients, url, refresh } = useWorkspace()
  const runs = useLiveResource<ImportRun[]>('/transfer/runs')
  const [people, capture] = useState(patients)
  const [inputs, update] = useState(source.rows)
  const [imported, record] = useState(() => new Set<number>())
  const [last, remember] = useState('')
  const [limit, more] = useState(24)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, search] = useState('')
  const [inspecting, inspect] = useState<OriginalReview>()
  const [frozen, freeze] = useState<Selection>()
  const { busy, run, error, setError } = useAction()
  const rows = useMemo(
    () => reviewOriginals(inputs, people, index, imported),
    [inputs, people, index, imported],
  )
  const current = useMemo(
    () => (patients === people ? rows : reviewOriginals(inputs, patients, index, imported)),
    [people, patients, rows, inputs, index, imported],
  )
  const remaining = Math.max(0, index.maximum - index.usage)
  const [chosen, select] = useState(() => firstBatch(rows, remaining))
  const selection = batchReview(rows, chosen, remaining)
  const valid = sameBatch(selection, batchReview(current, chosen, remaining))
  const counts = {
    all: rows.length,
    ready: rows.filter((r) => r.state === 'ready').length,
    problem: rows.filter(needsWork).length,
    duplicate: rows.filter((r) => r.state === 'duplicate').length,
    imported: imported.size,
  }
  const result = runs.data?.find((r) => r.id === last)
  const term = plain(query)
  const list = rows.filter(
    (r) =>
      (filter === 'all' || (filter === 'problem' ? needsWork(r) : filter === r.state)) &&
      (!term ||
        plain(
          [
            r.input.label,
            r.input.meta.title,
            r.input.source,
            r.input.line,
            r.problem,
            r.patient ? patientName(r.patient) + ' ' + reference(r.patient.number) : '',
          ].join(' '),
        ).includes(term)),
  )
  function toggle(line: number) {
    const next = new Set(chosen)
    if (next.has(line)) next.delete(line)
    else next.add(line)
    select(next)
  }
  function revise(replacement: OriginalCandidate) {
    const next = inputs.map((entry) => (entry.line === replacement.line ? replacement : entry))
    const revised = reviewOriginals(next, patients, index, imported)
    const changed = revised.find((r) => r.input.line === replacement.line)!
    // Include a patient created in the picker. Keep existing checks only if
    // the same version of the same patient was selected before the edit.
    const keep = new Set<number>()
    revised.forEach(({ row }, i) => {
      const previous = rows[i].row
      if (
        row &&
        chosen.has(row.line) &&
        previous?.patientId === row.patientId &&
        previous.version === row.version
      )
        keep.add(row.line)
    })
    capture(patients)
    update(next)
    select(keep)
    inspect(undefined)
    search('')
    if (filter !== 'all' && filter !== changed.state) setFilter('all')
  }
  function reset() {
    capture(patients)
    select(new Set())
    search('')
    setFilter('all')
    more(24)
  }
  function save() {
    if (!frozen || busy || !valid || !sameBatch(frozen, selection)) return
    void run(async () => {
      try {
        const result = await api<{ importId: string; count: number }>(
          url + '/transfer/import/files',
          'POST',
          undefined,
          { file: bundle(frozen), meta: {} },
        )
        record(new Set([...imported, ...frozen.files.map((f) => f.row.line)]))
        remember(result.importId)
        freeze(undefined)
        reset()
      } finally {
        await refresh()
      }
    })
  }
  function report() {
    saveCsv(
      csv([
        ['Ligne', 'Motif'],
        ...rows
          .filter((r) => needsWork(r) || r.state === 'duplicate')
          .map((r) => [r.input.line, r.problem]),
      ]),
      'documents-a-verifier',
    )
  }
  const without = !selection.files.length
  return (
    <Modal
      title="Vérifier les documents"
      icon={Files}
      onClose={() => {
        if (!busy) close()
      }}
      wide="large"
      footer={
        <div className="oi-submit">
          <div>
            <b>
              {count(selection.files.length, 'document')} · {sizeLabel(selection.bytes)}
            </b>
            <small>
              {selection.issue ||
                (!valid
                  ? 'Relisez les dossiers modifiés.'
                  : count(selection.patients, 'dossier') +
                    ' · ' +
                    sizeLabel(remaining) +
                    ' disponibles')}
            </small>
          </div>
          <div className="button-row">
            <button className="btn light" type="button" disabled={busy} onClick={last ? close : restart}>
              {last ? 'Terminer' : 'Changer les fichiers'}
            </button>
            {last && without && result ? (
              <button className="btn" type="button" onClick={() => openReport(result)}>
                Voir le lot <ArrowRight size={16} />
              </button>
            ) : (
              <button
                className="btn"
                type="button"
                disabled={busy || !valid || !!selection.issue}
                onClick={() => {
                  setError('')
                  freeze(selection)
                }}
              >
                Vérifier le lot
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="oi-check">
        {last && (
          <div className="oi-summary good" role="status">
            <CheckCheck size={20} />
            <b>
              {count(imported.size, 'document')} {imported.size > 1 ? 'classés' : 'classé'}
            </b>
            {counts.ready > 0 && <span>{count(counts.ready, 'autre document')} à examiner</span>}
            {result && (
              <button type="button" className="btn light sm" onClick={() => openReport(result)}>
                Historique du lot
              </button>
            )}
          </div>
        )}
        <div className="oi-source">
          <div>
            <h3>
              {sourceLabels[source.kind]} <span>· {count(rows.length, 'ligne')}</span>
            </h3>
            <p>
              30 documents ou 16 Mo par lot · Les originaux déjà présents dans le dossier sont exclus.
            </p>
            {source.unlisted > 0 && <p>{count(source.unlisted, 'fichier')} hors index non inclus.</p>}
          </div>
          <div className="button-row">
            {(counts.problem > 0 || counts.duplicate > 0) && (
              <button className="btn light sm" type="button" onClick={report}>
                <Download size={15} />
                Rapport CSV
              </button>
            )}
            <button
              className="btn light sm"
              type="button"
              onClick={() => {
                reset()
                void refresh()
              }}
            >
              <RefreshCw size={15} />
              Relire les dossiers
            </button>
          </div>
        </div>
        {chosen.size > 0 && !valid && !selection.issue && (
          <p className="warning-line" role="alert">
            Une fiche a changé. Relisez les dossiers avant de vérifier ce lot.
          </p>
        )}
        <div className="oi-filters">
          <div role="group" aria-label="État des documents">
            {(Object.keys(counts) as Filter[])
              .filter((key) => key !== 'imported' || counts.imported > 0)
              .map((k) => (
                <button
                  type="button"
                  key={k}
                  aria-pressed={filter === k}
                  onClick={() => {
                    setFilter(k)
                    more(24)
                  }}
                >
                  {labels[k]} <b>{counts[k]}</b>
                </button>
              ))}
          </div>
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label="Rechercher dans les documents"
              value={query}
              type="search"
              placeholder="Nom, dossier, titre…"
              onChange={(e) => {
                search(e.target.value)
                more(24)
              }}
            />
          </label>
        </div>
        <div className="oi-tools">
          <button
            className="link"
            type="button"
            disabled={!list.some((r) => r.row)}
            onClick={() => select(firstBatch(list, remaining))}
          >
            Sélectionner un lot
          </button>
          <button
            className="link"
            type="button"
            disabled={!chosen.size}
            onClick={() => select(new Set())}
          >
            Tout décocher
          </button>
          <span>
            {count(list.length, 'ligne')} · {chosen.size} cochée{chosen.size > 1 ? 's' : ''} au total
          </span>
        </div>
        {list.length ? (
          <div className="oi-list">
            {list.slice(0, limit).map((r) => {
              const { input, patient, problem } = r
              const { line, meta } = input
              const checked = !!r.row && chosen.has(line)
              return (
                <div key={line} className={'oi-line ' + r.state + (checked ? ' selected' : '')}>
                  <input
                    type="checkbox"
                    aria-label={'Inclure la ligne ' + line}
                    checked={checked}
                    disabled={!r.row}
                    onChange={() => toggle(line)}
                  />
                  <button className="oi-line-button" type="button" onClick={() => inspect(r)}>
                    <div className="oi-glyph">
                      <FileGlyph input={input} small />
                    </div>
                    <div className="oi-name">
                      <b>{meta.title || input.source || 'Sans titre'}</b>
                      <small>
                        Ligne {line} ·{' '}
                        {meta.date && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(meta.date)
                          ? formatDay(meta.date)
                          : 'Date à vérifier'}
                        {input.file ? ' · ' + sizeLabel(input.file.size) : ''}
                      </small>
                    </div>
                    <div className="oi-target">
                      <b>{patient ? patientName(patient) : 'Dossier à vérifier'}</b>
                      <small>
                        {patient
                          ? [reference(patient.number), patient.sourceRef].filter(Boolean).join(' · ')
                          : input.label || 'Sans référence'}
                      </small>
                    </div>
                    <div className="oi-state">
                      {!problem ? (
                        <>
                          <Check size={14} />
                          {meta.category}
                        </>
                      ) : (
                        problem
                      )}
                    </div>
                    <ChevronRight className="oi-arrow" size={17} />
                  </button>
                </div>
              )
            })}
            {list.length > limit && (
              <button className="btn plain sm" type="button" onClick={() => more(limit + 40)}>
                Afficher la suite
              </button>
            )}
          </div>
        ) : (
          <Empty
            icon={FileSearch}
            title="Aucun document dans cette sélection"
            action={
              <button
                className="btn light"
                type="button"
                onClick={() => {
                  setFilter('all')
                  search('')
                }}
              >
                Tous les documents
              </button>
            }
          />
        )}
        <p className="oi-notice">
          <ShieldCheck size={16} />
          Le rapport ne contient que les numéros de ligne et les motifs. Les fichiers décochés restent
          sur cet appareil.
        </p>
        {inspecting && <Inspect item={inspecting} close={() => inspect(undefined)} save={revise} />}
        {frozen && (
          <Commit
            frozen={frozen}
            total={rows.length}
            valid={valid && sameBatch(frozen, selection)}
            saving={busy}
            error={error}
            close={() => {
              if (!busy) freeze(undefined)
            }}
            submit={save}
          />
        )}
      </div>
    </Modal>
  )
}
