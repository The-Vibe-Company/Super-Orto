import { useSectionView } from './context'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  FileCheck2,
  Info,
  ListPlus,
  Pencil,
  Plus,
  Search,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  ameliGuide,
  coverageKeys,
  coverageSchema,
  coverageStates,
  coverageTypes,
  forms,
  reminder,
  type Coverage,
  type CoverageState,
} from '../../shared/coverage'
import { matchesPatient, patientName, type PatientSummary } from '../../shared/models'
import { formatDay, today } from '../../shared/dates'
import { Avatar, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { PatientPicker } from './PatientPicker'
import { TaskForm } from './Tasks'
import '../styles/coverage.css'

function CoverageForm({
  item,
  patient,
  onClose,
}: {
  item?: Coverage
  patient?: PatientSummary
  onClose: () => void
}) {
  const [patientId, choose] = useState(patient?.id || item?.patientId || null)
  const [state, setState] = useState<CoverageState>(item?.state || 'prepare')
  const [form, setForm] = useState<Coverage['form']>(item?.form || 'S3150')
  const { run, error, setError, busy } = useAction()
  const write = useWrite()
  const required = (key: string) =>
    key === 'handed'
      ? state === 'handed'
      : key === 'sent'
        ? ['sent', 'approved', 'declined', 'started'].includes(state)
        : key === 'decision'
          ? ['approved', 'declined', 'started'].includes(state)
          : state === 'started'
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!patientId) {
      setError('Sélectionnez un patient.')
      return
    }
    const raw = Object.fromEntries(new FormData(e.currentTarget))
    const result = coverageSchema.safeParse({ ...raw, form, state, patientId })
    if (!result.success) {
      const issue = result.error.issues[0]
      setError(
        issue.code === 'custom' ? issue.message : 'Vérifiez les dates et le libellé de la période.',
      )
      return
    }
    void run(async () => {
      if (item)
        await write('/coverage/' + item.id, 'PUT', { version: item.version, request: result.data })
      else await write('/coverage', 'POST', result.data)
      toast.success('Suivi administratif enregistré')
      onClose()
    })
  }
  return (
    <Modal
      title={item ? 'Mettre à jour la demande' : 'Suivre une demande'}
      icon={FileCheck2}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Fermer
          </button>
          <button className="btn" type="submit" form="coverage-form" disabled={busy}>
            Enregistrer le suivi
          </button>
        </>
      }
    >
      <form className="form-grid" id="coverage-form" onSubmit={submit}>
        <p className="warning-line full">
          <Info size={16} />
          Suivi interne uniquement. Aucun envoi à la caisse. Ne saisissez aucun numéro de sécurité
          sociale.
        </p>
        <PatientPicker value={patientId} choose={choose} disabled={!!item || !!patient} />
        <label className="field">
          Type de demande
          <select name="kind" defaultValue={item?.kind}>
            {coverageTypes.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Période ou libellé
          <input
            name="period"
            required
            maxLength={85}
            placeholder="Ex. Semestre 1"
            defaultValue={item?.period}
          />
        </label>
        <label className="field">
          Formulaire
          <select value={form} onChange={(e) => setForm(e.target.value as Coverage['form'])}>
            {Object.entries(forms).map(([k, f]) => (
              <option key={k} value={k}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          État du suivi
          <select value={state} onChange={(e) => setState(e.target.value as CoverageState)}>
            {coverageKeys.map((k) => (
              <option value={k} key={k}>
                {coverageStates[k]}
              </option>
            ))}
          </select>
        </label>
        <div className="full">
          <a className="link inline-icon" href={forms[form].url} target="_blank" rel="noreferrer">
            Ouvrir le formulaire vierge {form} sur ameli.fr <ExternalLink size={14} />
          </a>
        </div>
        {(
          [
            ['handed', 'Remise à la famille'],
            ['sent', 'Envoi signalé'],
            ['decision', 'Accord ou refus'],
            ['started', 'Début des soins'],
          ] as const
        ).map(([key, title]) => (
          <label className="field" key={key}>
            {title}
            {required(key) ? ' *' : ''}
            <input
              name={key}
              type="date"
              min="1900-01-01"
              max={today()}
              defaultValue={item?.[key]}
              required={required(key)}
            />
          </label>
        ))}
        <label className="field full">
          Prochaine vérification personnalisée
          <input
            type="date"
            name="review"
            min="1900-01-01"
            max="2100-12-31"
            defaultValue={item?.review}
          />
        </label>
        <label className="field full">
          Note administrative
          <textarea
            name="note"
            maxLength={800}
            defaultValue={item?.note}
            placeholder="Pièces à compléter, rappel à la famille…"
          />
        </label>
        <div className="full">
          <ErrorBox error={error} />
        </div>
      </form>
    </Modal>
  )
}
function Resources() {
  return (
    <section className="panel pad coverage-help">
      <h2>
        <ClipboardCheck size={18} />
        Ressources Ameli
      </h2>
      <p>
        Pour les demandes d’accord préalable en orthodontie. Ouvrir un formulaire ne transmet aucune
        donnée du patient.
      </p>
      {Object.values(forms).map((f) => (
        <a target="_blank" key={f.url} rel="noreferrer" href={f.url}>
          <span>
            {f.label}
            <small>Formulaire PDF vierge</small>
          </span>
          <ExternalLink size={16} />
        </a>
      ))}
      <a target="_blank" rel="noreferrer" href={ameliGuide}>
        <span>
          Démarches et facturation<small>Guide de l’Assurance Maladie</small>
        </span>
        <ExternalLink size={16} />
      </a>
      <p>
        À défaut de date personnalisée, un rappel indique le point à 15 jours de l’envoi ou à 6 mois de
        l’accord saisi. Vérifiez le dossier et les conditions applicables sur{' '}
        <a target="_blank" rel="noreferrer" className="link" href={ameliGuide}>
          ameli.fr
        </a>
        . Aucune décision n’est déduite automatiquement.
      </p>
    </section>
  )
}
export function CoveragePanel({ patient }: { patient?: PatientSummary }) {
  const { patients } = useWorkspace()
  const people = new Map(patients.map((p) => [p.id, p]))
  const query = useLiveResource<Coverage[]>('/coverage')
  const [filter, setFilter] = useSectionView(['open', 'due', 'all']),
    [term, setTerm] = useState('')
  const [edit, setEdit] = useState<Coverage>(),
    [add, setAdd] = useState(false),
    [task, setTask] = useState<Coverage>()
  const day = today()
  const all = (query.data || []).filter((c) => !patient || c.patientId === patient.id)
  const active = all.filter((c) => !['closed', 'started'].includes(c.state))
  const due = active.filter((c) => reminder(c) && reminder(c) <= day)
  const list = (filter === 'all' ? all : filter === 'due' ? due : active)
    .filter((c) => {
      const p = people.get(c.patientId)
      return p && matchesPatient(p, term)
    })
    .sort((a, b) => (reminder(a) || '9999').localeCompare(reminder(b) || '9999'))
  if (query.isPending) return <Working />
  if (query.error) return <ErrorBox error={query.error} />
  return (
    <>
      <div className={patient ? 'section-title' : 'page-title'}>
        <div>
          {patient ? <h2>Accords préalables</h2> : <h1>Prise en charge</h1>}
          <p className="hint">Demandes d’accord préalable · Suivi manuel</p>
        </div>
        {!patient?.archivedAt && (
          <button className="btn" onClick={() => setAdd(true)}>
            <Plus size={16} />
            Suivre une demande
          </button>
        )}
      </div>
      <div className="coverage-grid">
        <div className="stack">
          <p className="warning-line">
            <Info size={17} />
            SESAM-Vitale et ADRi ne sont pas connectés. Super Orto n’interroge pas les droits et n’envoie
            ni demande ni feuille de soins.
          </p>
          <section className="panel">
            <div className="tab-row">
              {[
                ['open', 'En cours', active.length],
                ['due', 'À vérifier', due.length],
                ['all', 'Toutes', all.length],
              ].map(([key, title, n]) => (
                <button aria-pressed={key === filter} key={key} onClick={() => setFilter(String(key))}>
                  {title}
                  <span>{n}</span>
                </button>
              ))}
            </div>
            {all.length > 0 && !patient && (
              <div className="list-filters">
                <label className="search-field">
                  <Search size={16} />
                  <input
                    aria-label="Rechercher une demande par patient"
                    type="search"
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    placeholder="Nom, dossier, téléphone…"
                  />
                </label>
              </div>
            )}
            {!list.length ? (
              <Empty
                icon={FileCheck2}
                title={filter === 'due' ? 'Aucune vérification prévue' : 'Aucune demande dans cette vue'}
              >
                Enregistrez les étapes de la démarche à mesure que la famille vous les signale.
              </Empty>
            ) : (
              list.map((c) => {
                const p = people.get(c.patientId)!
                const check = reminder(c)
                return (
                  <article className="coverage-case" key={c.id}>
                    <div className="case-head">
                      <Link className="person" to={'/app/patients/' + p.id + '?onglet=accords'}>
                        <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={38} />
                        <div>
                          <b>{patientName(p)}</b>
                          <small>
                            {c.period} · {c.kind} · {c.form}
                          </small>
                        </div>
                        <ChevronRight size={14} />
                      </Link>
                      <span
                        className={
                          'badge ' +
                          (c.state === 'declined'
                            ? 'status-missed'
                            : c.state === 'approved' || c.state === 'started'
                              ? 'status-confirmed'
                              : 'status-scheduled')
                        }
                      >
                        {coverageStates[c.state]}
                      </span>
                    </div>
                    <div className="case-dates">
                      {(
                        [
                          ['handed', 'Remise'],
                          ['sent', 'Envoi'],
                          ['decision', 'Décision'],
                          ['started', 'Début'],
                        ] as const
                      ).map(([key, label]) => (
                        <div key={key} className={c[key] ? 'set' : ''}>
                          <span>{label}</span>
                          <b>{c[key] ? formatDay(c[key]) : '—'}</b>
                        </div>
                      ))}
                    </div>
                    {!!c.note && <p className="hint">{c.note}</p>}
                    {check && (
                      <p className={'inline-icon ' + (check <= day ? 'late' : '')}>
                        <CalendarClock size={16} />
                        Vérification le {formatDay(check)}
                        {!c.review ? ' · Repère indicatif' : ''}
                      </p>
                    )}
                    {!p.archivedAt && (
                      <div className="button-row">
                        <button className="btn light sm" onClick={() => setEdit(c)}>
                          <Pencil size={15} />
                          Mettre à jour
                        </button>
                        <button className="btn plain sm" onClick={() => setTask(c)}>
                          <ListPlus size={16} />
                          Créer une tâche
                        </button>
                      </div>
                    )}
                  </article>
                )
              })
            )}
          </section>
        </div>
        <Resources />
      </div>
      {(edit || add) && (
        <CoverageForm
          item={edit}
          patient={patient}
          onClose={() => {
            setEdit(undefined)
            setAdd(false)
          }}
        />
      )}
      {task && (
        <TaskForm
          draft={{
            patientId: task.patientId,
            category: 'Administratif',
            dueOn: reminder(task) || day,
            title: 'Vérifier la demande · ' + task.period,
          }}
          onClose={() => setTask(undefined)}
        />
      )}
    </>
  )
}
