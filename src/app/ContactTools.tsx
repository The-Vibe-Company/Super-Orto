import { useEffect, useState } from 'react'
import {
  ArrowRight,
  BookUser,
  Check,
  ChevronRight,
  ContactRound,
  Download,
  Link2,
  Plus,
  Search,
  Smartphone,
  UsersRound,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  contactLabel,
  contactPlace,
  referralGroups,
  type Contact,
  type UnlinkedReferrer,
} from '../../shared/directory'
import { patientName, plain, reference, type EntityVersion } from '../../shared/models'
import { Avatar, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { download } from '../lib/download'
import { vCard } from '../lib/vcard'
import { useAction, useResource, useWorkspace, useWrite } from './context'
import { ContactForm } from './ContactFields'

export function ContactCardFile({ contact, close }: { contact: Contact; close: () => void }) {
  const text = vCard(contact)
  const [qr, show] = useState<string>()
  useEffect(() => {
    let active = true
    import('qrcode')
      .then((module) =>
        module.toDataURL(text, {
          errorCorrectionLevel: 'M',
          width: 720,
          margin: 4,
          color: { dark: '#071f42', light: '#ffffff' },
        }),
      )
      .then((src) => {
        if (active) show(src)
      })
      .catch(() => {
        if (active) show('')
      })
    return () => {
      active = false
    }
  }, [text])
  return (
    <Modal
      title="Carte de visite"
      icon={ContactRound}
      onClose={close}
      footer={
        <>
          <button className="btn light" onClick={close}>
            Fermer
          </button>
          <button
            className="btn"
            onClick={() =>
              download(
                text,
                'text/vcard;charset=utf-8',
                'contact-' +
                  plain(contact.name)
                    .replace(/[^a-z0-9]+/g, '-')
                    .slice(0, 60) +
                  '.vcf',
              )
            }
          >
            <Download size={15} />
            Télécharger la vCard
          </button>
        </>
      }
    >
      <div className="card-file">
        <div className="contact-cover" />
        <h3>{contact.name}</h3>
        <p>{[contact.specialty, contact.practice].filter(Boolean).join(' · ')}</p>
        <div>
          {qr === undefined ? (
            <Working />
          ) : qr ? (
            <img src={qr} alt="Code QR des coordonnées professionnelles" />
          ) : (
            <p>Le code QR n’a pas pu être généré. Téléchargez le fichier de contact.</p>
          )}
        </div>
        <strong>{[contact.phone, contact.email].filter(Boolean).join(' · ')}</strong>
        <p>{contactPlace(contact)}</p>
        <p className="hint">
          <Smartphone size={16} />
          Le code et le fichier contiennent les coordonnées professionnelles. Les notes internes et les
          dossiers sont exclus.
        </p>
      </div>
    </Modal>
  )
}

type Group = ReturnType<typeof referralGroups>[number]
function Reconcile({
  group,
  contacts,
  close,
  success,
}: {
  group: Group
  contacts: Contact[]
  close: () => void
  success: (c: Contact) => void
}) {
  const { patients } = useWorkspace()
  const byPatient = new Map(patients.map((p) => [p.id, p]))
  const write = useWrite()
  const { run, busy, error } = useAction()
  const [selected, choose] = useState<Contact>()
  const [creating, create] = useState(false)
  const [included, select] = useState<EntityVersion[]>([])
  const profiles = group.profiles.filter((r) => byPatient.has(r.id)).slice(0, 500)
  const available = contacts.filter((c) => !c.archivedAt)
  const selectedActive =
    selected && available.some((c) => c.id === selected.id && c.version === selected.version)
  async function save() {
    if (!selected || !selectedActive || !included.length) return
    await write('/directory/' + selected.id + '/reconcile', 'POST', {
      version: selected.version,
      label: group.label,
      profiles: included,
    })
    toast.success(
      included.length === 1
        ? 'Un dossier rattaché à l’annuaire'
        : included.length + ' dossiers rattachés à l’annuaire',
    )
    success(selected)
  }
  return (
    <Modal
      wide
      title="Relier un adresseur"
      icon={Link2}
      onClose={close}
      footer={
        <>
          <button className="btn light" onClick={close} disabled={busy}>
            Retour
          </button>
          <button
            className="btn"
            onClick={() => run(save)}
            disabled={!included.length || busy || !selectedActive}
          >
            <Check size={16} />
            Relier {included.length} dossier{included.length === 1 ? '' : 's'}
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="referral-source">
          <div>
            <small>Nom dans les dossiers</small>
            <b>{group.label}</b>
          </div>
          <ArrowRight size={17} />
          <div>
            <small>Fiche de l’annuaire</small>
            <b>{selectedActive ? selected.name : 'À choisir'}</b>
          </div>
        </div>
        {group.similar.length > 0 && (
          <div className="referral-options">
            <p className="hint">
              {group.similar.length === 1
                ? 'Un nom similaire dans votre annuaire'
                : 'Plusieurs noms similaires. Vérifiez la spécialité et les coordonnées.'}
            </p>
            {group.similar.map((c) => (
              <button
                key={c.id}
                className="person"
                aria-pressed={selected?.id === c.id}
                onClick={() => choose(c)}
              >
                <Avatar size={32} name={c.name} />
                <div>
                  <b>{contactLabel(c)}</b>
                  <small>{[c.specialty, c.phone || c.email].filter(Boolean).join(' · ')}</small>
                </div>
                {selected?.id === c.id ? <Check size={16} /> : <ChevronRight size={16} />}
              </button>
            ))}
          </div>
        )}
        <div className="referral-choice">
          <label className="field">
            Choisir dans l’annuaire
            <select
              value={selected?.id || ''}
              onChange={(e) => choose(available.find((c) => c.id === e.target.value))}
            >
              <option value="">Sélectionnez une fiche</option>
              {available.map((c) => (
                <option key={c.id} value={c.id}>
                  {[contactLabel(c), c.specialty, c.email || c.phone].filter(Boolean).join(' · ')}
                </option>
              ))}
            </select>
          </label>
          <button className="btn light" onClick={() => create(true)}>
            <Plus size={16} />
            Créer une fiche
          </button>
        </div>
        {selected && !selectedActive && (
          <ErrorBox error="Cette fiche a été modifiée. Revenez en arrière et vérifiez l’annuaire." />
        )}
        <div className="referral-select">
          <b>Patients à rattacher</b>
          <button
            className="link"
            onClick={() =>
              select(
                included.length === profiles.length
                  ? []
                  : profiles.map(({ id, version }) => ({ id, version })),
              )
            }
          >
            {included.length === profiles.length ? 'Tout désélectionner' : 'Tout sélectionner'}
          </button>
        </div>
        <div className="referral-list">
          {profiles.map(({ id, version }) => {
            const p = byPatient.get(id)!
            return (
              <label key={id} className="person">
                <input
                  type="checkbox"
                  checked={included.some((row) => row.id === id)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...included, { id, version }]
                        : included.filter((row) => row.id !== id),
                    )
                  }
                />
                <Avatar name={patientName(p)} size={33} portrait={p.portrait} color={p.number} />
                <div>
                  <b>{patientName(p)}</b>
                  <small>{[reference(p.number), p.sourceRef].filter(Boolean).join(' · ')}</small>
                </div>
              </label>
            )
          })}
        </div>
        <p className="hint">
          Le nom libre des dossiers cochés sera remplacé par le nom de la fiche sélectionnée. Les autres
          dossiers restent inchangés.
          {group.profiles.length > 500
            ? ' Seuls les 500 premiers dossiers sont présentés. Vous pourrez rattacher les suivants après validation.'
            : ''}
        </p>
        <ErrorBox error={error} />
      </div>
      {creating && (
        <ContactForm
          initial={group.label}
          onClose={() => create(false)}
          onSaved={(c) => {
            choose(c)
            create(false)
          }}
        />
      )}
    </Modal>
  )
}

export function LooseContacts({
  list,
  onSelect,
}: {
  list: Contact[]
  onSelect: (contact: Contact) => void
}) {
  const { clinic } = useWorkspace()
  const { data: rows = [], error } = useResource<UnlinkedReferrer[]>(
    '/directory/unlinked',
    clinic.role === 'owner',
  )
  const [open, show] = useState(false)
  const [group, select] = useState<Group>()
  const [term, search] = useState('')
  const groups = referralGroups(rows, list).filter((g) => plain(g.label).includes(plain(term)))
  if (clinic.role !== 'owner') return null
  if (error) return <ErrorBox error={error} />
  if (!rows.length && !open) return null
  return (
    <>
      <button className="referral-alert" onClick={() => show(true)}>
        <span>
          <UsersRound size={20} />
        </span>
        <span>
          <b>Adresseurs à relier</b>
          <small>
            {rows.length} dossier{rows.length === 1 ? '' : 's'} avec un nom saisi librement
          </small>
        </span>
        <span className="inline-icon">
          Vérifier <ArrowRight size={15} />
        </span>
      </button>
      {open && (
        <Modal
          wide
          title="Adresseurs à relier"
          icon={BookUser}
          onClose={() => show(false)}
          footer={
            <button className="btn light" onClick={() => show(false)}>
              Fermer
            </button>
          }
        >
          <div className="stack">
            <p className="hint">
              Ces noms ont été saisis ou importés sans lien avec l’annuaire. Ouvrez un groupe pour
              vérifier le correspondant et choisir les dossiers à rattacher.
            </p>
            <label className="search-field">
              <Search size={16} />
              <input
                type="search"
                aria-label="Rechercher un nom d’adresseur"
                placeholder="Nom saisi dans les dossiers…"
                value={term}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <div className="referral-options">
              {groups.map((g) => (
                <button className="person" key={g.label} onClick={() => select(g)}>
                  <Avatar name={g.label} size={36} />
                  <div>
                    <b>{g.label}</b>
                    <small>
                      {g.profiles.length} dossier{g.profiles.length === 1 ? '' : 's'} ·{' '}
                      {g.similar.length === 1
                        ? '1 nom similaire'
                        : g.similar.length > 1
                          ? g.similar.length + ' noms similaires'
                          : 'Aucune correspondance directe'}
                    </small>
                  </div>
                  <ChevronRight size={16} />
                </button>
              ))}
              {!groups.length && (
                <Empty
                  icon={BookUser}
                  title={rows.length ? 'Aucun résultat' : 'Toutes les fiches sont reliées'}
                />
              )}
            </div>
          </div>
          {group && (
            <Reconcile
              group={group}
              contacts={list}
              close={() => select(undefined)}
              success={(c) => {
                select(undefined)
                show(false)
                onSelect(c)
              }}
            />
          )}
        </Modal>
      )}
    </>
  )
}
