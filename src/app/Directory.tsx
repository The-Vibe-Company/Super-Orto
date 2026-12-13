import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Archive,
  ArrowLeft,
  BookUser,
  Building2,
  Check,
  ChevronRight,
  Download,
  FilePenLine,
  Mail,
  MailPlus,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Search,
  UserRoundPlus,
} from 'lucide-react'
import { toast } from 'sonner'
import { matchesContact, contactPlace, specialties, type Contact } from '../../shared/directory'
import { patientName, reference, stages, type Dossier } from '../../shared/models'
import { today } from '../../shared/dates'
import { Avatar, Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useResource, useWorkspace, useWrite } from './context'
import { download } from '../lib/download'
import { csv } from '../lib/csv'
import { ContactForm } from './ContactFields'
import { PatientPicker } from './PatientPicker'
import '../styles/directory.css'

function AssignPatient({ contact: c, onClose }: { contact: Contact; onClose: () => void }) {
  const write = useWrite()
  const [patientId, select] = useState<string | null>(null)
  const { data, error, isLoading } = useResource<Dossier>('/patients/' + patientId, !!patientId)
  const { run, busy, error: message } = useAction()
  const patient = data?.patient
  const current = patient?.referrerId === c.id
  const assign = () =>
    run(async () => {
      if (!patient) return
      await write('/directory/' + c.id + '/patients', 'POST', { patientId, version: patient.version })
      toast.success('Adresseur mis à jour')
      onClose()
    })
  return (
    <Modal
      title="Rattacher un patient"
      icon={UserRoundPlus}
      onClose={onClose}
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Annuler
          </button>
          <button
            className="btn"
            type="button"
            onClick={assign}
            disabled={!patient || current || busy || isLoading || !!error}
          >
            <Check size={16} />
            Confirmer le rattachement
          </button>
        </>
      }
    >
      <div className="stack">
        <p className="hint">
          <b>{c.name}</b> sera indiqué comme adresseur du dossier.
        </p>
        <PatientPicker value={patientId} choose={select} />
        {current ? (
          <p className="hint">Ce dossier est déjà rattaché à ce correspondant.</p>
        ) : (
          patient?.referrer && (
            <p className="warning-line">
              L’adresseur actuel, {patient.referrer}, sera remplacé par {c.name}.
            </p>
          )
        )}
        <ErrorBox error={error || message} />
      </div>
    </Modal>
  )
}

function ContactCard({
  contact: c,
  edit,
  back,
}: {
  contact: Contact
  edit: () => void
  back: () => void
}) {
  const { patients, clinic } = useWorkspace()
  const write = useWrite()
  const [confirm, ask] = useState(false)
  const [add, show] = useState(false)
  const [q, setQ] = useState('')
  const archived = !!c.archivedAt
  const attached = patients.filter((p) => p.referrerId === c.id)
  const matches = attached.filter((p) =>
    patientName(p).toLocaleLowerCase('fr').includes(q.trim().toLocaleLowerCase('fr')),
  )
  const address = contactPlace(c)
  return (
    <section className="contact-card panel">
      <button className="link directory-back" onClick={back}>
        <ArrowLeft size={15} /> Annuaire
      </button>
      <div className="contact-identity">
        <Avatar name={c.name} size={57} color={specialties.indexOf(c.specialty)} />
        <div>
          <h2>{c.name}</h2>
          <p>
            {c.specialty}
            {archived ? ' · Archivé' : ''}
          </p>
        </div>
        {!archived && (
          <button
            className="icon-btn"
            title="Modifier le correspondant"
            aria-label="Modifier le correspondant"
            onClick={edit}
          >
            <FilePenLine size={17} />
          </button>
        )}
      </div>
      <div className="contact-data">
        {c.practice && (
          <div>
            <Building2 size={16} />
            {c.practice}
          </div>
        )}
        {c.phone && (
          <a href={'tel:' + c.phone}>
            <Phone size={16} />
            {c.phone}
          </a>
        )}
        {c.email && (
          <a href={'mailto:' + c.email}>
            <Mail size={16} />
            {c.email}
          </a>
        )}
        {address && (
          <div>
            <MapPin size={16} />
            {address}
          </div>
        )}
        {!!c.notes && <p>{c.notes}</p>}
        {!c.practice && !c.email && !address && !c.phone && !c.notes && <p>Coordonnées à compléter.</p>}
      </div>
      {!archived && clinic.role !== 'assistant' && (
        <div className="contact-letter">
          <Link className="btn light sm" to={'/app/correspondants/courriers?nouveau=' + c.id}>
            <MailPlus size={15} />
            Rédiger un courrier
          </Link>
        </div>
      )}
      <div className="contact-cases">
        <header>
          <h3>
            Patients adressés <small>{attached.length}</small>
          </h3>
          {!archived && (
            <button className="link inline-icon" onClick={() => show(true)}>
              <UserRoundPlus size={15} />
              Rattacher
            </button>
          )}
        </header>
        {attached.length > 6 && (
          <label className="search-field">
            <Search size={16} />
            <input
              type="search"
              value={q}
              aria-label="Chercher parmi les patients adressés"
              placeholder="Nom du patient"
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        )}
        {!matches.length && (
          <p className="hint">
            {attached.length
              ? 'Aucun résultat pour cette recherche.'
              : 'Aucun dossier rattaché pour le moment.'}
          </p>
        )}
        {matches.map((p) => (
          <Link className="person" key={p.id} to={'/app/patients/' + p.id}>
            <Avatar name={patientName(p)} size={33} portrait={p.portrait} color={p.number} />
            <div>
              <b>{patientName(p)}</b>
              <small>
                {reference(p.number)} · {p.archivedAt ? 'Archivé' : stages[p.stage]}
              </small>
            </div>
            <ChevronRight size={16} />
          </Link>
        ))}
      </div>
      {clinic.role === 'owner' && (
        <div className="contact-foot">
          <button className="inline-icon" onClick={() => ask(true)}>
            {archived ? <RotateCcw size={15} /> : <Archive size={15} />}
            {archived ? 'Réactiver la fiche' : 'Archiver la fiche'}
          </button>
        </div>
      )}
      {confirm && (
        <Confirm
          title={archived ? 'Réactiver ce correspondant ?' : 'Archiver ce correspondant ?'}
          label={archived ? 'Réactiver' : 'Archiver'}
          onClose={() => ask(false)}
          onConfirm={async () => {
            await write('/directory/' + c.id, 'PATCH', { version: c.version, archived: !archived })
            toast.success(archived ? 'Correspondant réactivé' : 'Correspondant archivé')
            back()
          }}
        >
          {archived
            ? 'Vous pourrez à nouveau utiliser cette fiche dans les nouveaux dossiers.'
            : 'Les dossiers déjà rattachés garderont leur adresseur. Cette fiche sera masquée des choix proposés aux nouveaux patients.'}
        </Confirm>
      )}
      {add && <AssignPatient contact={c} onClose={() => show(false)} />}
    </section>
  )
}

export function Directory() {
  const { patients, clinic } = useWorkspace()
  const { data: list = [], error, isPending } = useResource<Contact[]>('/directory')
  const [params, setParams] = useSearchParams()
  const id = params.get('fiche')
  const selected = list.find((c) => c.id === id)
  const [archives, archived] = useState(false)
  const [search, query] = useState('')
  const [type, choose] = useState('')
  const [form, setForm] = useState<Contact | 'new'>()
  const all = list.filter((c) => !!c.archivedAt === (selected ? !!selected.archivedAt : archives))
  const view = all.filter((c) => (!type || type === c.specialty) && matchesContact(c, search))
  const current = selected ?? view[0]
  const counted = new Map<string, number>()
  for (const p of patients)
    if (p.referrerId) counted.set(p.referrerId, (counted.get(p.referrerId) ?? 0) + 1)
  const attached = all.reduce((acc, c) => acc + (counted.get(c.id) ?? 0), 0)
  function show(contact?: Contact) {
    if (contact) archived(!!contact.archivedAt)
    setParams(contact ? { fiche: contact.id } : {}, { replace: !!id })
  }
  function reset() {
    query('')
    choose('')
    archived(false)
    show()
  }
  const exportCSV = () => {
    download(
      csv([
        [
          'Nom',
          'Spécialité',
          'Structure',
          'E-mail',
          'Téléphone',
          'Adresse',
          'Code postal',
          'Ville',
          'Dossiers liés',
        ],
        ...view.map((c) => [
          c.name,
          c.specialty,
          c.practice,
          c.email,
          c.phone,
          c.address,
          c.zip,
          c.city,
          counted.get(c.id) ?? 0,
        ]),
      ]),
      'text/csv;charset=utf-8',
      'annuaire-' + today() + '.csv',
    )
  }
  return (
    <>
      <header className="page-title">
        <div>
          <h1>Correspondants</h1>
          <p>
            {all.length} fiche{all.length > 1 ? 's' : ''} · {attached} dossier{attached > 1 ? 's' : ''}{' '}
            rattaché{attached > 1 ? 's' : ''}
          </p>
        </div>
        <div className="button-row">
          {clinic.role !== 'assistant' && (
            <Link className="btn light" to="/app/correspondants/courriers">
              <Mail size={16} />
              Courriers
            </Link>
          )}
          <button className="btn light" disabled={!view.length} onClick={exportCSV}>
            <Download size={15} />
            CSV
          </button>
          <button className="btn" onClick={() => setForm('new')}>
            <Plus size={16} />
            Nouveau correspondant
          </button>
        </div>
      </header>
      <ErrorBox error={error} />
      {isPending ? (
        <Working />
      ) : !list.length ? (
        <section className="panel">
          <Empty
            icon={BookUser}
            title="L’annuaire du cabinet"
            action={
              <button className="btn light" onClick={() => setForm('new')}>
                <Plus size={16} />
                Créer la première fiche
              </button>
            }
          >
            Retrouvez les coordonnées de vos correspondants et les patients qu’ils vous ont adressés.
          </Empty>
        </section>
      ) : (
        <>
          <div className={'directory-grid' + (selected ? ' detail' : '')}>
            <section className="directory-list panel">
              <header>
                <label className="search-field">
                  <Search size={17} />
                  <input
                    value={search}
                    type="search"
                    aria-label="Chercher un correspondant"
                    onChange={(e) => {
                      query(e.target.value)
                      show()
                    }}
                    placeholder="Nom, ville, téléphone…"
                  />
                </label>
                <div>
                  <select
                    aria-label="Filtrer par spécialité"
                    value={type}
                    onChange={(e) => {
                      choose(e.target.value)
                      show()
                    }}
                  >
                    <option value="">Toutes les spécialités</option>
                    {specialties.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <label className="check-line">
                    <input
                      type="checkbox"
                      checked={selected ? !!selected.archivedAt : archives}
                      onChange={(e) => {
                        archived(e.target.checked)
                        show()
                      }}
                    />
                    Archives
                  </label>
                </div>
              </header>
              {!view.length ? (
                <Empty
                  icon={BookUser}
                  title="Aucun correspondant"
                  action={
                    <button onClick={reset} className="link">
                      Afficher l’annuaire
                    </button>
                  }
                />
              ) : (
                view.map((c) => (
                  <button
                    key={c.id}
                    className="person"
                    onClick={() => show(c)}
                    aria-pressed={c.id === current?.id}
                  >
                    <Avatar name={c.name} size={40} color={specialties.indexOf(c.specialty)} />
                    <div>
                      <b>{c.name}</b>
                      <small>{[c.specialty, c.city].filter(Boolean).join(' · ')}</small>
                    </div>
                    {!!counted.get(c.id) && <span className="directory-count">{counted.get(c.id)}</span>}
                    <ChevronRight size={16} />
                  </button>
                ))
              )}
            </section>
            {current && (
              <ContactCard
                contact={current}
                key={current.id}
                back={() => show()}
                edit={() => setForm(current)}
              />
            )}
          </div>
        </>
      )}
      {form && (
        <ContactForm
          contact={form === 'new' ? undefined : form}
          onClose={() => setForm(undefined)}
          onSaved={(c) => {
            setForm(undefined)
            query('')
            choose('')
            show(c)
          }}
        />
      )}
    </>
  )
}
