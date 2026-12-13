import { useState, type FormEvent } from 'react'
import { BookUser, Check, Plus, UserRoundPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { contactSchema, contactLabel, specialties, type Contact } from '../../shared/directory'
import { Avatar, ErrorBox, Modal } from '../components/Controls'
import { useAction, useResource, useWrite } from './context'

export function ContactForm({
  contact: c,
  initial,
  onSaved,
  onClose,
}: {
  contact?: Contact
  initial?: string
  onSaved: (c: Contact) => void
  onClose: () => void
}) {
  const write = useWrite()
  const { run, error, busy } = useAction()
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      const parsed = contactSchema.safeParse(Object.fromEntries(form))
      if (!parsed.success) throw new Error('Vérifiez les coordonnées du correspondant.')
      const saved = c
        ? await write<Contact>('/directory/' + c.id, 'PUT', { info: parsed.data, version: c.version })
        : await write<Contact>('/directory', 'POST', parsed.data)
      toast.success(c ? 'Correspondant mis à jour' : 'Correspondant ajouté')
      onSaved(saved)
    })
  }
  return (
    <Modal
      title={c ? 'Modifier le correspondant' : 'Nouveau correspondant'}
      icon={BookUser}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Annuler
          </button>
          <button className="btn" form="contact-form" disabled={busy}>
            <Check size={16} />
            {c ? 'Enregistrer' : 'Ajouter à l’annuaire'}
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={save} id="contact-form">
        <label className="field full">
          Nom du correspondant *
          <input
            name="name"
            required
            maxLength={150}
            data-focus
            defaultValue={c?.name ?? initial}
            placeholder="Dr Camille Exemple"
          />
        </label>
        <label className="field">
          Spécialité
          <select name="specialty" defaultValue={c?.specialty}>
            {specialties.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Cabinet ou structure
          <input name="practice" maxLength={150} defaultValue={c?.practice} />
        </label>
        <label className="field">
          Téléphone professionnel
          <input name="phone" type="tel" maxLength={35} defaultValue={c?.phone} />
        </label>
        <label className="field">
          E-mail professionnel
          <input name="email" type="email" maxLength={254} defaultValue={c?.email} />
        </label>
        <label className="field full">
          Adresse postale
          <input name="address" maxLength={250} defaultValue={c?.address} />
        </label>
        <label className="field">
          Code postal
          <input name="zip" maxLength={15} defaultValue={c?.zip} />
        </label>
        <label className="field">
          Ville
          <input name="city" maxLength={100} defaultValue={c?.city} />
        </label>
        <label className="field full">
          Informations pratiques
          <textarea
            name="notes"
            maxLength={1200}
            defaultValue={c?.notes}
            placeholder="Accueil téléphonique, horaires, consignes pour le courrier…"
          />
        </label>
        {c && (
          <p className="hint full">
            Si vous modifiez le nom, les dossiers rattachés à cette fiche seront actualisés.
          </p>
        )}
        {error && (
          <div className="full">
            <ErrorBox error={error} />
          </div>
        )}
      </form>
    </Modal>
  )
}

export function ReferrerPicker({
  id,
  value,
  set,
}: {
  id: string | null
  value: string
  set: (id: string | null, name: string) => void
}) {
  const { data: list = [], error } = useResource<Contact[]>('/directory')
  const [create, show] = useState(false)
  const current = list.find((c) => c.id === id)
  const options = list.filter((c) => !c.archivedAt)
  return (
    <div className="full referrer-field">
      {id ? (
        <>
          <span className="field">Correspondant ou praticien adresseur</span>
          <div className="picked">
            <div className="person">
              <Avatar name={current?.name || value || 'Contact'} size={34} />
              <div>
                <b>{current?.name ?? value}</b>
                <small>
                  {current?.specialty}
                  {current?.archivedAt ? ' · Archivé' : ''}
                </small>
              </div>
            </div>
            <button
              type="button"
              aria-label="Détacher le correspondant"
              className="icon-btn"
              onClick={() => set(null, '')}
            >
              <X size={17} />
            </button>
          </div>
        </>
      ) : (
        <>
          <label className="field">
            Correspondant ou praticien adresseur
            <input
              name="referrer"
              maxLength={150}
              value={value}
              onChange={(e) => set(null, e.target.value)}
              placeholder="Nom libre ou sélection dans l’annuaire"
            />
          </label>
          <div className="button-row">
            {options.length > 0 && (
              <select
                aria-label="Choisir dans l’annuaire"
                value=""
                onChange={(e) => {
                  const c = options.find((c) => c.id === e.target.value)
                  if (c) set(c.id, c.name)
                }}
              >
                <option value="">Choisir dans l’annuaire</option>
                {options.map((c) => (
                  <option key={c.id} value={c.id}>
                    {contactLabel(c)}
                  </option>
                ))}
              </select>
            )}
            <button className="btn sm light" type="button" onClick={() => show(true)}>
              {options.length ? <Plus size={14} /> : <UserRoundPlus size={14} />}Créer une fiche
            </button>
          </div>
        </>
      )}
      <ErrorBox error={error} />
      {create && (
        <ContactForm
          initial={value}
          onClose={() => show(false)}
          onSaved={(c) => {
            set(c.id, c.name)
            show(false)
          }}
        />
      )}
    </div>
  )
}
