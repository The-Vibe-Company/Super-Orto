import { PatientCalls } from './Calls'
import { PatientArchive } from './DataArchive'
import { VoiceField } from '../components/Dictation'
import { PatientDay } from './PatientDay'
import { Letters } from './Letters'
import { Treatment } from './Treatment'
import { PatientSections, availableSections } from './PatientSections'
import { Families } from './Families'
import { Lab } from './Lab'
import { PatientStockHistory } from './Inventory'
import { CoveragePanel } from './Coverage'
import { Finance } from './Finance'
import { ReportButton } from './Reports'
import { Files } from './Files'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  ChevronRight,
  ClipboardPenLine,
  Clock3,
  ContactRound,
  FilePenLine,
  History,
  Mail,
  NotebookPen,
  PencilLine,
  Phone,
  Plus,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { age, formatDay, today } from '../../shared/dates'
import {
  matchesPatient,
  noteKinds,
  patientName,
  reference,
  type Activity,
  type Dossier,
  type Note,
  type Patient,
} from '../../shared/models'
import { Avatar, Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useResource, useWorkspace, useWrite } from './context'
import { PatientForm } from './PatientForm'
import { Stage } from './Patients'
import { PatientVisits } from './Visits'
import { PatientTasks } from './Tasks'
import { DentalChart } from './DentalChart'
import { SessionForm } from './SessionForm'
import { TemplatePicker } from './NoteTemplates'
import '../styles/clinical.css'

function NoteForm({ patient, onClose }: { patient: Patient; onClose: () => void }) {
  const { clinic } = useWorkspace()
  const write = useWrite()
  const { busy, run, error } = useAction()
  const kinds = clinic.role === 'assistant' ? ['Appel', 'Administratif'] : noteKinds
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    void run(async () => {
      await write('/patients/' + patient.id + '/notes', 'POST', data)
      toast.success('Note ajoutée au dossier')
      onClose()
    })
  }
  return (
    <Modal
      title="Nouvelle note"
      icon={NotebookPen}
      onClose={onClose}
      footer={
        <>
          <button className="btn light" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" form="new-note" className="btn" disabled={busy}>
            <Check size={17} />
            Ajouter la note
          </button>
        </>
      }
    >
      <form className="form-grid" id="new-note" onSubmit={save}>
        <TemplatePicker />
        <label className="field">
          Catégorie
          <select name="category">
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Date
          <input
            type="date"
            name="date"
            required
            min="1900-01-01"
            max="2100-12-31"
            defaultValue={today()}
          />
        </label>
        <label className="field full">
          Titre <input name="title" placeholder="Facultatif" maxLength={150} />
        </label>
        <VoiceField
          label="Note"
          full
          name="body"
          placeholder="Consignez les points importants…"
          data-focus
          required
          maxLength={8000}
          rows={6}
        />
        <div className="full">
          <ErrorBox error={error} />
        </div>
      </form>
    </Modal>
  )
}

export function Log({ items, links = false }: { items: Activity[]; links?: boolean }) {
  const { patients } = useWorkspace()
  return items.length ? (
    <div className="log">
      {items.map((a) => {
        const p = links && patients.find((p) => p.id === a.patientId)
        return (
          <div key={a.id}>
            <Clock3 size={16} />
            <div>
              <b>{a.action}</b>
              {p && (
                <>
                  {' '}
                  ·{' '}
                  <Link className="link" to={'/app/patients/' + p.id}>
                    {patientName(p)}
                  </Link>
                </>
              )}
              <small>
                {a.actor || (a.action.startsWith('Famille ·') ? 'Espace famille' : 'Compte supprimé')} ·{' '}
                {formatDay(a.createdAt, "dd LLL yyyy 'à' HH:mm")}
              </small>
            </div>
          </div>
        )
      })}
    </div>
  ) : (
    <Empty icon={History} title="Aucune activité" />
  )
}

function Data({ name, children }: { name: string; children?: ReactNode }) {
  return children ? (
    <div className="datum">
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  ) : null
}
function ContactInfo({ p }: { p: Patient }) {
  const { patients } = useWorkspace()
  const relative = patients.filter(
    (item) =>
      item.id !== p.id &&
      !item.archivedAt &&
      ((p.guardianPhone &&
        p.guardianPhone.replace(/\D/g, '').length >= 6 &&
        matchesPatient(item, p.guardianPhone)) ||
        (p.guardianName &&
          p.guardianName.toLowerCase() === item.guardianName.toLowerCase() &&
          p.lastName === item.lastName)),
  )
  return (
    <section className="panel pad info-card">
      <h2>
        <ContactRound size={18} />
        Coordonnées
      </h2>
      <dl>
        <Data name="Téléphone">
          {p.phone && (
            <a href={'tel:' + p.phone} className="inline-icon">
              <Phone size={15} />
              {p.phone}
            </a>
          )}
        </Data>
        <Data name="E-mail">
          {p.email && (
            <a className="inline-icon" href={'mailto:' + p.email}>
              <Mail size={15} />
              {p.email}
            </a>
          )}
        </Data>
        <Data name="Adresse">
          {[p.address, [p.zip, p.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')}
        </Data>
        {!(p.phone || p.email || p.address || p.zip || p.city) && (
          <p className="hint">Aucune coordonnée renseignée.</p>
        )}
        <Data name={'Responsable' + (p.relationship ? ' · ' + p.relationship : '')}>
          {p.guardianName}
        </Data>
        <Data name="Téléphone du contact">
          {p.guardianPhone && (
            <a className="inline-icon" href={'tel:' + p.guardianPhone}>
              <Phone size={15} />
              {p.guardianPhone}
            </a>
          )}
        </Data>
        <Data name="E-mail du contact">
          {p.guardianEmail && <a href={'mailto:' + p.guardianEmail}>{p.guardianEmail}</a>}
        </Data>
        <Data name="Correspondant">
          {p.referrerId ? (
            <Link className="link" to={'/app/correspondants?fiche=' + p.referrerId}>
              {p.referrer}
            </Link>
          ) : (
            p.referrer
          )}
        </Data>
        <Data name="Informations administratives">{p.comment}</Data>
      </dl>
      <PatientCalls id={p.id} />
      {!!relative.length && (
        <div className="related">
          <b>Contact en commun</b>
          {relative.map((item) => (
            <Link className="link" key={item.id} to={'/app/patients/' + item.id}>
              {patientName(item)}
              <ChevronRight size={14} />
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}

function Notes({ notes, onAdd }: { notes: Note[]; onAdd?: () => void }) {
  return (
    <section className="panel pad">
      <div className="section-title">
        <h2>
          <NotebookPen size={18} />
          Notes de suivi
        </h2>
        {onAdd && (
          <button className="btn light sm" onClick={onAdd}>
            <Plus size={16} />
            Nouvelle note
          </button>
        )}
      </div>
      {notes.length ? (
        <div className="notes">
          {notes.map((n) => (
            <article key={n.id}>
              <div className="note-meta">
                <span className="badge">{n.category}</span> {formatDay(n.date, 'dd LLL yyyy')} ·{' '}
                {n.author || 'Compte supprimé'}
              </div>
              {n.title && <h3>{n.title}</h3>}
              <p>{n.body}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="hint">Aucune note de suivi pour l’instant.</p>
      )}
    </section>
  )
}

export function PatientPage() {
  const { id } = useParams()
  return <PatientRecord key={id} id={id!} />
}
function PatientRecord({ id }: { id: string }) {
  const path = '/patients/' + id
  const { data, error, isPending } = useResource<Dossier>(path)
  const { clinic } = useWorkspace()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState('')
  const [params, setParams] = useSearchParams()
  const tab = availableSections(clinic.role).find((s) => s.id === params.get('onglet'))?.id || 'dossier'
  const write = useWrite()
  if (isPending) return <Working />
  if (error)
    return (
      <>
        <Link className="back" to="/app/patients">
          <ArrowLeft size={16} />
          Patients
        </Link>
        <ErrorBox error={error} />
      </>
    )
  const { patient: p, notes, activity } = data
  const close = () => setDialog('')
  const archived = !!p.archivedAt
  async function archive() {
    await write(path + '/archive', 'PATCH', { archived: !archived, version: p.version })
    toast.success(archived ? 'Dossier restauré' : 'Dossier archivé')
  }
  async function remove() {
    await write(path, 'DELETE', { version: p.version })
    toast.success('Dossier supprimé')
    navigate('/app/patients?vue=archives', { replace: true })
  }
  return (
    <>
      <PatientDay patient={p} tab={tab} />
      <header className="page-title patient-header">
        <div className="person">
          <Avatar name={patientName(p)} size={62} portrait={p.portrait} color={p.number} />
          <div>
            <h1>{patientName(p)}</h1>
            <p>
              <span>{reference(p.number)}</span>
              {p.sourceRef && <span>Ancienne réf. {p.sourceRef}</span>}
              {p.birthDate && (
                <span>
                  {formatDay(p.birthDate)} · {age(p.birthDate)}
                </span>
              )}
              {p.isExample && <span>Exemple</span>}
            </p>
          </div>
        </div>
        <div className="button-row">
          {archived ? (
            <>
              {clinic.role !== 'assistant' && (
                <button className="btn" onClick={() => setDialog('archive')}>
                  <ArchiveRestore size={16} />
                  Restaurer
                </button>
              )}
              {clinic.role === 'owner' && (
                <button className="btn light" onClick={() => setDialog('delete')}>
                  <Trash2 size={16} />
                  Supprimer
                </button>
              )}
            </>
          ) : (
            <>
              <button
                className="btn light file-edit"
                aria-label="Modifier"
                title="Modifier"
                onClick={() => setDialog('edit')}
              >
                <PencilLine size={16} />
                <span>Modifier</span>
              </button>
              {clinic.role !== 'assistant' && (
                <button className="btn light" onClick={() => setDialog('session')}>
                  <ClipboardPenLine size={16} />
                  Fiche de séance
                </button>
              )}
              <button className="btn" onClick={() => setDialog('note')}>
                <Plus size={17} />
                <span>Nouvelle note</span>
              </button>
            </>
          )}
        </div>
      </header>
      {archived && (
        <div className="warning-line detail-alert">
          <Archive size={16} />
          Dossier archivé le {formatDay(p.archivedAt!)}. Restaurez-le pour le modifier.
        </div>
      )}
      {p.alert && (
        <div className="warning-line detail-alert">
          <TriangleAlert size={18} />
          {p.alert}
        </div>
      )}
      <PatientSections
        role={clinic.role}
        tab={tab}
        change={(key) => setParams({ onglet: key }, { replace: true })}
      />
      {tab === 'dossier' && (
        <div className="patient-layout">
          <div className="stack">
            <section className="panel pad care-plan">
              <div className="section-title">
                <h2>Traitement</h2>
                {!archived && clinic.role !== 'assistant' && (
                  <button className="btn light sm" onClick={() => setDialog('treatment')}>
                    <FilePenLine size={15} />
                    Mettre à jour
                  </button>
                )}
              </div>
              <div
                className={
                  'care-visual ' +
                  (p.appliance === 'Aligneurs'
                    ? 'aligners'
                    : p.appliance === 'Multi-attaches'
                      ? 'brackets'
                      : 'general')
                }
              >
                <div className="care-stage">
                  <Stage stage={p.stage} />
                  <strong>{p.appliance === 'À définir' ? 'Appareil à définir' : p.appliance}</strong>
                </div>
                {p.total > 0 && (
                  <div className="steps">
                    <div>
                      <b>
                        {p.appliance === 'Aligneurs' ? 'Aligneur' : 'Étape'} {p.step} sur {p.total}
                      </b>
                      <span>{Math.round((p.step * 100) / p.total)} %</span>
                    </div>
                    <progress aria-label="Progression du traitement" max={p.total} value={p.step} />
                  </div>
                )}
                {(p.appliance === 'Aligneurs' || p.appliance === 'Multi-attaches') && (
                  <small>Illustration</small>
                )}
              </div>
              <dl className="treatment-data">
                <Data name="Début">{p.startDate && formatDay(p.startDate)}</Data>
                <Data name="Fin prévue">{p.endDate && formatDay(p.endDate)}</Data>
                <Data name="Contrôle à prévoir">{p.nextCheck && formatDay(p.nextCheck)}</Data>
              </dl>
              <Data name="Objectifs">{p.goals}</Data>
              <Data name="Plan de traitement">{p.plan}</Data>
              {clinic.role !== 'assistant' && (
                <button className="link care-open" onClick={() => setParams({ onglet: 'parcours' })}>
                  Voir le parcours <ChevronRight size={16} />
                </button>
              )}
            </section>
            <Notes notes={notes.slice(0, 3)} />
            {notes.length > 3 && (
              <button className="link" onClick={() => setParams({ onglet: 'notes' })}>
                Voir les {notes.length} notes
              </button>
            )}
          </div>
          <aside className="stack">
            <PatientVisits patient={p} compact />
            <ContactInfo p={p} />
            {!archived && clinic.role !== 'assistant' && (
              <button className="btn plain" onClick={() => setDialog('archive')}>
                <Archive size={16} />
                Archiver le dossier
              </button>
            )}
          </aside>
        </div>
      )}
      {tab === 'schema' && clinic.role !== 'assistant' && (
        <DentalChart key={p.id} patientId={p.id} archived={archived} />
      )}
      {tab === 'documents' && (
        <Files
          key={p.id}
          patientId={p.id}
          archived={archived}
          actions={<ReportButton dossier={data} />}
        />
      )}
      {tab === 'courriers' && <Letters key={p.id} patient={p} />}
      {tab === 'parcours' && <Treatment key={p.id} patient={p} />}
      {tab === 'rdv' && <PatientVisits patient={p} />}
      {tab === 'famille' && <Families key={p.id} patient={p} />}
      {tab === 'laboratoire' && (
        <>
          <Lab key={p.id} patient={p} />
          <PatientStockHistory id={p.id} />
        </>
      )}
      {tab === 'accords' && <CoveragePanel key={p.id} patient={p} />}
      {tab === 'finances' && <Finance key={p.id} patient={p} />}
      {tab === 'taches' && <PatientTasks id={p.id} archived={archived} />}
      {tab === 'notes' && <Notes notes={notes} onAdd={archived ? undefined : () => setDialog('note')} />}
      {tab === 'historique' && (
        <section className="panel pad">
          <div className="section-title">
            <h2>Historique du dossier</h2>
            {clinic.role === 'owner' && <PatientArchive patient={p} />}
          </div>
          <Log items={activity} />
        </section>
      )}
      {(dialog === 'edit' || dialog === 'treatment') && (
        <PatientForm patient={p} initial={dialog === 'edit' ? 0 : 2} onClose={close} onSaved={close} />
      )}
      {dialog === 'session' && <SessionForm patient={p} onClose={close} />}
      {dialog === 'note' && <NoteForm patient={p} onClose={close} />}
      {dialog === 'archive' && (
        <Confirm
          title={archived ? 'Restaurer le dossier ?' : 'Archiver le dossier ?'}
          label={archived ? 'Restaurer' : 'Archiver'}
          onClose={close}
          onConfirm={archive}
        >
          {patientName(p)}{' '}
          {archived
            ? 'réapparaîtra dans la liste des patients.'
            : 'quittera la liste des patients en suivi. Son historique restera disponible dans les archives. Ses accès famille seront désactivés.'}
        </Confirm>
      )}
      {dialog === 'delete' && (
        <Confirm
          title="Supprimer définitivement ?"
          label="Supprimer le dossier"
          onClose={close}
          onConfirm={remove}
          danger
        >
          Le dossier de {patientName(p)} et tout son historique seront effacés. Cette action est
          irréversible.
        </Confirm>
      )}
    </>
  )
}
