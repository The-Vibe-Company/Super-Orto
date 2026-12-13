import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Ban,
  Check,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  FilePenLine,
  LockKeyhole,
  Plus,
  QrCode,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatDay, today } from '../../shared/dates'
import { matchesPatient, patientName, plain, type PatientSummary } from '../../shared/models'
import { formStates, type FormRecord, type Question } from '../../shared/forms'
import type { FamilyLink } from '../../shared/family'
import { Avatar, Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { PatientPicker } from './PatientPicker'
import { downloadReport } from './Reports'
import { QuestionModels, useFormTemplates } from './QuestionModels'
import '../styles/form-desk.css'

type NewLink = { id: string; key: string | null; expiresAt: string }
function PrivateLink({ value, onClose }: { value: NewLink; onClose: () => void }) {
  const url = location.origin + '/questionnaire#' + value.key
  const [qr, show] = useState('')
  const { run, error } = useAction()
  useEffect(() => {
    let active = true
    void import('qrcode')
      .then((q) =>
        q.toDataURL(url, { width: 440, margin: 3, color: { dark: '#081e43', light: '#ffffff' } }),
      )
      .then((src) => {
        if (active) show(src)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [url])
  return (
    <Modal title="Questionnaire prêt" onClose={onClose} icon={QrCode}>
      <div className="stack ready-link">
        <p className="hint">
          Ce lien ouvre uniquement ce formulaire vierge. Il accepte une réponse, au plus tard le{' '}
          {formatDay(value.expiresAt, "d LLLL yyyy 'à' HH:mm")}.
        </p>
        {qr && (
          <a href={qr} download="questionnaire-super-orto.png" aria-label="Télécharger le QR code">
            <img className="share-qr" width="188" height="188" src={qr} alt="QR code du questionnaire" />
          </a>
        )}
        <label className="field">
          Lien du questionnaire
          <input
            aria-label="Lien du questionnaire"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
        </label>
        <p className="warning-line">
          Toute personne qui a ce lien peut répondre. Copiez le lien ou téléchargez le QR code avant de
          fermer cette fenêtre.
        </p>
        <div className="button-row">
          <button
            className="btn"
            onClick={() =>
              run(async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  toast.success('Lien copié')
                } catch {
                  throw new Error('Sélectionnez le lien pour le copier manuellement.')
                }
              })
            }
          >
            <Copy size={16} />
            Copier le lien
          </button>
          <a className="btn light" href={url} target="_blank" rel="noopener noreferrer">
            Ouvrir
            <ExternalLink size={16} />
          </a>
        </div>
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}
function ShareForm({
  patient,
  links,
  onClose,
}: {
  patient?: PatientSummary
  links: FamilyLink[]
  onClose: () => void
}) {
  const { data, error: err } = useFormTemplates()
  const [patientId, select] = useState<string | null>(patient?.id ?? null)
  const [templateId, choose] = useState('')
  const [linkId, share] = useState('')
  const [ready, set] = useState<NewLink>()
  const templates = data ? [...data.custom, ...data.standard] : []
  const template = templates.find((t) => t.id === templateId) ?? templates[0]
  const options = links.filter((l) => l.patients.some((p) => p.id === patientId))
  const { error, busy, run } = useAction()
  const write = useWrite()
  if (ready) return <PrivateLink value={ready} onClose={onClose} />
  function issue(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const days = Number(new FormData(e.currentTarget).get('days'))
    void run(async () => {
      const result = await write<NewLink>('/forms', 'POST', {
        patientId,
        templateId: template.id,
        templateVersion: template.version,
        days,
        linkId: linkId || null,
      })
      if (result.key) set(result)
      else {
        toast.success('Questionnaire ajouté à l’espace famille')
        onClose()
      }
    })
  }
  return (
    <Modal
      title="Nouveau questionnaire"
      icon={ClipboardList}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Fermer
          </button>
          <button
            className="btn"
            form="issue-questions"
            disabled={!template || !patientId || busy || !!err}
          >
            {linkId ? (
              <>
                <Plus size={16} />
                Ajouter à l’espace famille
              </>
            ) : (
              <>
                <QrCode size={16} />
                Créer le QR code
              </>
            )}
          </button>
        </>
      }
    >
      <form className="form-grid" id="issue-questions" onSubmit={issue}>
        <PatientPicker
          value={patientId}
          disabled={!!patient}
          choose={(id) => {
            select(id)
            share('')
          }}
        />
        <label className="field full">
          Modèle de questionnaire
          <select value={template?.id ?? ''} onChange={(e) => choose(e.target.value)}>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.spec.title}
              </option>
            ))}
          </select>
        </label>
        {template && (
          <div className="question-outline full">
            <b>
              {template.spec.clinical
                ? 'Réponses réservées aux praticiens'
                : 'Réponses visibles par toute l’équipe'}
            </b>
            <ol>
              {template.spec.fields.map((q, i) => (
                <li key={i}>{q.label}</li>
              ))}
            </ol>
          </div>
        )}
        <label className="field">
          Mode de partage
          <select value={linkId} onChange={(e) => share(e.target.value)}>
            <option value="">Lien et QR code individuels</option>
            {options.map((l) => (
              <option key={l.id} value={l.id}>
                Famille · {l.patients.map((p) => p.alias).join(', ')} · {formatDay(l.expiresAt)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Durée maximale
          <select name="days" defaultValue="7">
            <option value="1">24 heures</option>
            <option value="7">7 jours</option>
            <option value="30">30 jours</option>
          </select>
        </label>
        <p className="hint full">
          {linkId
            ? 'Toutes les personnes qui utilisent cet accès famille pourront remplir le questionnaire. Il expirera au plus tard avec le lien famille.'
            : 'Le lien individuel ne donne pas accès à l’agenda ni au dossier.'}{' '}
          Seules des réponses fictives sont autorisées. Aucun message externe ne sera envoyé.
        </p>
        <div className="full">
          <ErrorBox error={error || err} />
        </div>
      </form>
    </Modal>
  )
}
function FormState({ q }: { q: FormRecord }) {
  const colors = {
    submitted: 'apricot',
    pending: 'blue',
    reviewed: 'mint',
    expired: 'gray',
    cancelled: 'gray',
  }
  return <span className={'badge ' + colors[q.status]}>{formStates[q.status]}</span>
}
const display = (q: Question, answers?: string[]) =>
  answers?.length ? (q.kind === 'date' ? formatDay(answers[0]) : answers.join(' · ')) : 'Sans réponse'
function Results({
  record: q,
  person: p,
  onClose,
}: {
  record: FormRecord
  person: PatientSummary
  onClose: () => void
}) {
  const { clinic, identity } = useWorkspace()
  const { run, error, busy } = useAction()
  const [cancel, ask] = useState(false)
  const write = useWrite()
  const output = () =>
    run(async () => {
      await downloadReport(
        {
          title: q.spec.title,
          subtitle: patientName(p),
          date: q.submittedAt ? formatDay(q.submittedAt, 'yyyy-LL-dd') : today(),
          clinic,
          author: identity.user.name,
          blocks: [
            ...q.spec.fields.map((field, i) => ({
              heading: field.label,
              text: display(field, q.answers?.[i]),
            })),
            {
              text: q.reviewedAt
                ? 'Relu le ' + formatDay(q.reviewedAt) + ' par ' + q.reviewer
                : 'Réponses déclaratives à relire au cabinet.',
            },
          ],
          notice: 'Réponses fictives · Document réservé au cabinet.',
        },
        'questionnaire-' + p.number + '-' + q.id.slice(0, 8),
      )
    })
  return (
    <Modal
      title={q.spec.title}
      icon={ClipboardCheck}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn light" onClick={onClose}>
            Fermer
          </button>
          {q.status === 'pending' && (
            <button className="btn light" onClick={() => ask(true)}>
              <Ban size={16} />
              Retirer le questionnaire
            </button>
          )}
          {q.answers && (
            <button className="btn light" disabled={busy} onClick={output}>
              <Download size={16} />
              PDF
            </button>
          )}
          {q.status === 'submitted' && !p.archivedAt && (
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await write('/forms/' + q.id, 'PATCH', { version: q.version, action: 'review' })
                  toast.success('Relecture enregistrée')
                })
              }
            >
              <Check size={16} />
              Marquer comme relu
            </button>
          )}
        </>
      }
    >
      <div className="stack">
        <div className="button-row">
          <FormState q={q} />
          <Link className="link inline-icon" to={'/app/patients/' + q.patientId} onClick={onClose}>
            {patientName(p)} <ChevronRight size={14} />
          </Link>
        </div>
        <p className="hint">
          {q.linkId ? 'Espace famille' : 'Lien individuel'} ·{' '}
          {q.spec.clinical ? 'Praticiens uniquement' : 'Toute l’équipe'}
          <br />
          {q.submittedAt
            ? 'Rempli le ' + formatDay(q.submittedAt, "d LLL yyyy 'à' HH:mm")
            : 'Lien valable jusqu’au ' + formatDay(q.expiresAt, "d LLL yyyy 'à' HH:mm")}
          {q.reviewedAt && (
            <>
              {' '}
              · Relu par {q.reviewer} le {formatDay(q.reviewedAt)}
            </>
          )}
        </p>
        {q.answers && (
          <p className="hint">
            Ces réponses ont été saisies par le détenteur du lien. Vérifiez-les avec la famille. Elles ne
            modifient pas les informations du dossier.
          </p>
        )}
        <ol className="response-list">
          {q.spec.fields.map((f, i) => (
            <li key={i}>
              <b>{f.label}</b>
              {q.answers && <p>{display(f, q.answers[i])}</p>}
            </li>
          ))}
        </ol>
        <ErrorBox error={error} />
      </div>
      {cancel && (
        <Confirm
          title="Retirer ce questionnaire ?"
          danger
          label="Retirer"
          onClose={() => ask(false)}
          onConfirm={async () => {
            await write('/forms/' + q.id, 'PATCH', { version: q.version, action: 'cancel' })
            onClose()
            toast.success('Questionnaire retiré')
          }}
        >
          La famille ne pourra plus transmettre de réponse pour ce questionnaire.
        </Confirm>
      )}
    </Modal>
  )
}
type Props = { patient?: PatientSummary; links: FamilyLink[]; term: string }
export function Questionnaires({ patient, links, term }: Props) {
  const { clinic, patients } = useWorkspace()
  const [add, show] = useState(false)
  const [models, edit] = useState(false)
  const [selected, open] = useState<string>()
  const [filter, choose] = useState('')
  const {
    data: records = [],
    isPending,
    error,
  } = useLiveResource<FormRecord[]>('/forms' + (patient ? '?patientId=' + patient.id : ''))
  const byId = new Map(patients.map((p) => [p.id, p]))
  const current = records.find((q) => q.id === selected)
  const person = current && byId.get(current.patientId)
  const view = records
    .filter((q) => {
      const p = byId.get(q.patientId)
      return (
        p &&
        (!filter || q.status === filter) &&
        (matchesPatient(p, term) || plain(q.spec.title).includes(plain(term)))
      )
    })
    .sort((a, b) => Number(b.status === 'submitted') - Number(a.status === 'submitted'))
  return (
    <div className="question-desk">
      <header>
        <select
          aria-label="Filtrer les questionnaires"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Tous les états</option>
          {Object.entries(formStates).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
        <div className="button-row">
          {clinic.role !== 'assistant' && (
            <button className="btn light sm" onClick={() => edit(true)}>
              <FilePenLine size={15} />
              Mes modèles
            </button>
          )}
          {!patient?.archivedAt && (
            <button className="btn sm" onClick={() => show(true)}>
              <Plus size={15} />
              Nouveau questionnaire
            </button>
          )}
        </div>
      </header>
      <ErrorBox error={error} />
      {isPending ? (
        <Working />
      ) : !view.length ? (
        <Empty icon={ClipboardList} title={records.length ? 'Aucun résultat' : 'Préparer la visite'}>
          {records.length
            ? 'Modifiez votre recherche pour retrouver un questionnaire.'
            : 'Créez un QR code pour la salle d’attente ou déposez un questionnaire dans un espace famille.'}
        </Empty>
      ) : (
        view.map((q) => {
          const p = byId.get(q.patientId)!
          return (
            <button key={q.id} className="form-row" onClick={() => open(q.id)}>
              <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={38} />
              <span>
                <b>{q.spec.title}</b>
                <small>
                  {patientName(p)} · {formatDay(q.submittedAt || q.createdAt)}
                </small>
                <small>
                  {q.spec.clinical && <LockKeyhole size={12} />}{' '}
                  {q.spec.clinical ? 'Praticiens' : 'Toute l’équipe'} ·{' '}
                  {q.linkId ? 'Espace famille' : 'Lien individuel'}
                </small>
              </span>
              <FormState q={q} />
              <ChevronRight size={16} />
            </button>
          )
        })
      )}
      {models && <QuestionModels onClose={() => edit(false)} />}
      {add && <ShareForm patient={patient} links={links} onClose={() => show(false)} />}
      {current && person && <Results record={current} person={person} onClose={() => open(undefined)} />}
    </div>
  )
}
