import { useEffect, useState } from 'react'
import { Box, Check, FileText, Image, PenLine, ShieldCheck } from 'lucide-react'
import { formatDay } from '../../shared/dates'
import { categories, fileMetaSchema, sizeLabel } from '../../shared/media'
import { patientName, reference } from '../../shared/models'
import { useWorkspace } from '../app/context'
import { PatientPicker } from '../app/PatientPicker'
import { Modal } from '../components/Controls'
import { ModelView } from '../components/ModelView'
import type { OriginalCandidate } from './catalogue'
import { asKey, type OriginalReview } from './review'

function LocalImage({ file }: { file: File }) {
  const [url, set] = useState('')
  const [failed, fail] = useState(false)
  useEffect(() => {
    const address = URL.createObjectURL(file)
    set(address)
    return () => URL.revokeObjectURL(address)
  }, [file])
  if (failed) return <span className="oi-unavailable">Aperçu indisponible</span>
  return url ? <img loading="lazy" decoding="async" src={url} alt="" onError={() => fail(true)} /> : null
}
export function FileGlyph({ input, small = false }: { input: OriginalCandidate; small?: boolean }) {
  if (input.file && input.mime?.startsWith('image/')) return <LocalImage file={input.file} />
  const model = input.mime === 'model/stl',
    photo = input.mime?.startsWith('image/')
  const Icon = model ? Box : photo ? Image : FileText
  return (
    <span className={'oi-symbol ' + (model ? 'model' : photo ? 'image' : 'pdf')}>
      <Icon size={small ? 22 : 47} strokeWidth={1.6} />
      {!small && <span>{model ? 'STL' : photo ? 'Photo' : 'PDF'}</span>}
    </span>
  )
}
export function Inspect({
  item,
  close,
  save,
}: {
  item: OriginalReview
  close: () => void
  save: (replacement: OriginalCandidate) => void
}) {
  const { input, patient, state } = item
  const { patients } = useWorkspace()
  const [target, pick] = useState(patient?.id ?? null)
  const [title, name] = useState(input.meta.title)
  const [date, stamp] = useState(input.meta.date)
  const model = input.mime === 'model/stl'
  const [category, choose] = useState(model ? 'Modèle' : input.meta.category)
  const [agreement, check] = useState('')
  const current = patients.find((p) => p.id === target && !p.archivedAt)
  const signature = current ? current.id + '/' + current.version : ''
  const agree = !!signature && agreement === signature
  const reassigned =
    !!current && (!patient || patient.id !== current.id || patient.version !== current.version)
  const before = !!current?.birthDate && !!date && current.birthDate > date
  const issue = fileMetaSchema.safeParse({ title, date, category })
  const lock = state === 'imported' || state === 'missing'
  function edit() {
    if (!current || before || !issue.success || lock || (reassigned && !agree)) return
    save({ ...input, meta: issue.data, key: asKey(current) })
  }
  return (
    <Modal
      title={'Document · ligne ' + input.line}
      icon={PenLine}
      onClose={close}
      wide="large"
      footer={
        <>
          <button className="btn light" type="button" onClick={close}>
            {lock ? 'Retour' : 'Annuler'}
          </button>
          {!lock && (
            <button
              className="btn"
              type="button"
              disabled={!current || !issue.success || before || (reassigned && !agree)}
              onClick={edit}
            >
              <Check size={16} />
              Appliquer à cette ligne
            </button>
          )}
        </>
      }
    >
      <div className="oi-inspect">
        <div className="oi-original">
          <div className="oi-preview">
            {model && input.file ? <ModelView embedded url={input.file} /> : <FileGlyph input={input} />}
            {input.mime === 'application/pdf' && (
              <small>Original PDF · aperçu du contenu indisponible</small>
            )}
          </div>
          <p>{input.source || 'Chemin non renseigné'}</p>
          {input.file && (
            <small>
              {sizeLabel(input.file.size)} · Empreinte SHA-256 · {input.sha256.slice(0, 12)}…
            </small>
          )}
          <p className="oi-notice">
            <ShieldCheck size={16} />
            Vérification locale du fichier. Aucune modification de l’original.
          </p>
        </div>
        <section>
          <div className="oi-key">
            <span>Identification dans la source</span>
            <strong>{input.label || 'Aucune référence indiquée'}</strong>
          </div>
          {item.problem && <p className="hint">{item.problem}</p>}
          {lock ? (
            <p className="hint">
              {patient
                ? patientName(patient) + ' · ' + reference(patient.number)
                : 'À corriger dans la sélection de départ.'}
            </p>
          ) : (
            <>
              <PatientPicker
                value={target}
                choose={(id) => {
                  pick(id)
                  check('')
                }}
              />
              {reassigned && (
                <label className="check-line oi-confirm">
                  <input
                    type="checkbox"
                    checked={agree}
                    onChange={(e) => check(e.target.checked ? signature : '')}
                  />
                  J’ai vérifié le rattachement au dossier {reference(current.number)} de{' '}
                  {patientName(current)}.
                </label>
              )}
              <label className="field">
                Titre du document
                <input value={title} required maxLength={130} onChange={(e) => name(e.target.value)} />
              </label>
              <div className="oi-meta">
                <label className="field">
                  Date du document
                  <input
                    type="date"
                    min={current?.birthDate || '1900-01-01'}
                    max="2100-12-31"
                    required
                    value={date}
                    onChange={(e) => stamp(e.target.value)}
                  />
                </label>
                <label className="field">
                  Catégorie
                  <select value={category} disabled={model} onChange={(e) => choose(e.target.value)}>
                    {!categories.some((c) => c === category) && (
                      <option value={category}>Choisir…</option>
                    )}
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>
              {before && current && (
                <p role="alert" className="warning-line">
                  La date indiquée est antérieure au {formatDay(current.birthDate)}.
                </p>
              )}
              <p className="hint">
                {category === 'Administratif'
                  ? 'Les assistants du cabinet peuvent consulter les documents administratifs.'
                  : 'Seuls les praticiens et le responsable pourront consulter ce document.'}
              </p>
            </>
          )}
        </section>
      </div>
    </Modal>
  )
}
