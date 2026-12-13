import { VoiceField } from '../components/Dictation'
import { useRef, useState, type FormEvent } from 'react'
import { Check, ChevronRight, FilePenLine, Files, MailPlus, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  letterSchema,
  letterTemplateSchema,
  personalize,
  samples,
  tags,
  type LetterTemplate,
  type TemplateInput,
  type Letter,
} from '../../shared/letters'
import { contactLabel, type Contact } from '../../shared/directory'
import { today, formatDay } from '../../shared/dates'
import { isUpcoming, timeText } from '../../shared/planning'
import { Confirm, ErrorBox, Modal } from '../components/Controls'
import { useAction, useResource, useWorkspace, useWrite } from './context'
import { ContactForm } from './ContactFields'
import { PatientPicker } from './PatientPicker'
import { useVisits } from './usePlanning'
import '../styles/letters.css'

type ModelProps = { existing?: LetterTemplate; initial?: TemplateInput; onClose: () => void }
function TemplateForm({ existing, initial, onClose }: ModelProps) {
  const write = useWrite()
  const { run, error, busy } = useAction()
  const body = useRef<HTMLTextAreaElement>(null)
  const subject = useRef<HTMLInputElement>(null)
  const [mode, focus] = useState<'title' | 'body'>('body')
  const insert = (field: string) => {
    const area = mode === 'body' ? body.current : subject.current
    if (!area) return
    area.setRangeText(
      '{{' + field + '}}',
      area.selectionStart ?? area.value.length,
      area.selectionEnd ?? area.value.length,
      'end',
    )
    area.focus()
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    void run(async () => {
      const parsed = letterTemplateSchema.safeParse(data)
      if (!parsed.success)
        throw new Error(
          parsed.error.issues[0]?.code === 'custom'
            ? parsed.error.issues[0].message
            : 'Vérifiez les trois champs du modèle.',
        )
      const input = parsed.data
      if (existing)
        await write('/letter-templates/' + existing.id, 'PUT', { version: existing.version, input })
      else await write('/letter-templates', 'POST', input)
      toast.success('Modèle de courrier enregistré')
      onClose()
    })
  }
  return (
    <Modal
      title={existing ? 'Modifier le modèle' : 'Nouveau modèle de courrier'}
      icon={FilePenLine}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Fermer
          </button>
          <button className="btn" form="template-letter" disabled={busy}>
            <Check size={16} />
            Enregistrer le modèle
          </button>
        </>
      }
    >
      <form className="stack" id="template-letter" onSubmit={save}>
        <label className="field">
          Nom du modèle
          <input
            name="name"
            required
            maxLength={85}
            data-focus
            defaultValue={existing?.name ?? initial?.name}
          />
        </label>
        <label className="field">
          Objet du courrier
          <input
            ref={subject}
            name="subject"
            required
            maxLength={130}
            defaultValue={existing?.subject ?? initial?.subject}
            onFocus={() => focus('title')}
          />
        </label>
        <section className="letter-tags">
          <p>Insérer dans {mode === 'body' ? 'le texte' : 'l’objet'}</p>
          <div>
            {Object.entries(tags).map(([field, label]) => (
              <button type="button" key={field} onClick={() => insert(field)}>
                {label}
              </button>
            ))}
          </div>
        </section>
        <label className="field">
          Texte du modèle
          <textarea
            ref={body}
            rows={8}
            required
            maxLength={8000}
            name="body"
            onFocus={() => focus('body')}
            defaultValue={existing?.body ?? initial?.body}
          />
        </label>
        <p className="hint">
          Les praticiens de ce cabinet pourront utiliser ce modèle. Placez les champs de fusion à la
          place des informations personnelles.
        </p>
        <ErrorBox error={error} />
      </form>
    </Modal>
  )
}
export function LetterTemplates({ onClose }: { onClose: () => void }) {
  const write = useWrite()
  const { data: list = [], error } = useResource<LetterTemplate[]>('/letter-templates')
  const [create, show] = useState<TemplateInput | 'empty'>()
  const [edit, change] = useState<LetterTemplate>()
  const [remove, ask] = useState<LetterTemplate>()
  const close = () => {
    show(undefined)
    change(undefined)
  }
  return (
    <Modal
      title="Modèles de courriers"
      onClose={onClose}
      icon={Files}
      footer={
        <button className="btn" onClick={() => show('empty')}>
          <Plus size={16} />
          Nouveau modèle
        </button>
      }
    >
      <div className="stack">
        <h3>Au cabinet</h3>
        {!list.length && <p className="hint">Créez un modèle ou personnalisez l’un des exemples.</p>}
        {list.map((m) => (
          <div key={m.id} className="letter-model">
            <button onClick={() => change(m)}>
              <b>{m.name}</b>
              <small>{m.subject}</small>
            </button>
            <button className="icon-btn" onClick={() => ask(m)} aria-label={'Supprimer ' + m.name}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        <ErrorBox error={error} />
        <h3>Exemples à personnaliser</h3>
        {samples.map((m) => (
          <div className="letter-model" key={m.name}>
            <button onClick={() => show(m)}>
              <b>{m.name}</b>
              <small>{m.subject}</small>
            </button>
            <ChevronRight size={16} />
          </div>
        ))}
      </div>
      {(create || edit) && (
        <TemplateForm
          existing={edit}
          initial={create === 'empty' ? undefined : create}
          onClose={close}
        />
      )}
      {remove && (
        <Confirm
          title="Supprimer le modèle ?"
          danger
          label="Supprimer le modèle"
          onClose={() => ask(undefined)}
          onConfirm={async () => {
            await write('/letter-templates/' + remove.id, 'DELETE', { version: remove.version })
            toast.success('Modèle supprimé')
          }}
        >
          Les courriers déjà créés depuis « {remove.name} » seront conservés.
        </Confirm>
      )}
    </Modal>
  )
}

export type LetterDraft = { patientId?: string; contactId?: string; letter?: Letter }
type FormProps = { draft: LetterDraft; onClose: () => void; onSaved: (l: Letter) => void }
export function LetterForm({ draft, onClose, onSaved }: FormProps) {
  const { clinic, identity, patients } = useWorkspace()
  const { visits } = useVisits()
  const existing = draft.letter
  const [patientId, select] = useState<string | null>(existing?.patientId ?? draft.patientId ?? null)
  const patient = patients.find((p) => p.id === patientId)
  const [contactId, contact] = useState(
    existing?.contactId ?? draft.contactId ?? patient?.referrerId ?? '',
  )
  const [date, day] = useState(existing?.info.date ?? today())
  const [subject, title] = useState(existing?.info.subject ?? '')
  const [body, text] = useState(existing?.info.body ?? '')
  const [create, add] = useState(false)
  const [replace, ask] = useState<TemplateInput>()
  const { data: list = [], error: err } = useResource<Contact[]>('/directory')
  const { data: templates = [] } = useResource<LetterTemplate[]>('/letter-templates')
  const active = list.filter((c) => !c.archivedAt)
  const recipient = active.find((c) => c.id === contactId)
  const next = visits.find((v) => v.patientId === patientId && isUpcoming(v))
  const { error, run, busy, setError } = useAction()
  const write = useWrite()
  function useModel(model: TemplateInput) {
    if (!patient || !recipient) return
    const values = {
      patient,
      contact: recipient,
      clinic: clinic.name,
      doctor: identity.user.name,
      day: date || today(),
      next: next ? formatDay(next.day, 'd LLLL yyyy') + ' à ' + timeText(next.minute) : '',
    }
    title(personalize(model.subject, values))
    text(personalize(model.body, values))
    setError('')
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      if (!patient || !recipient) throw new Error('Choisissez un patient et un correspondant.')
      const data = letterSchema.safeParse({
        patientId,
        contactId,
        date,
        subject,
        body,
        replyBy: form.get('replyBy'),
      })
      if (!data.success)
        throw new Error(
          data.error.issues[0]?.code === 'custom'
            ? data.error.issues[0].message
            : 'Vérifiez le texte, l’objet et les dates du courrier.',
        )
      const saved = existing
        ? await write<Letter>('/letters/' + existing.id, 'PUT', {
            input: data.data,
            version: existing.version,
          })
        : await write<Letter>('/letters', 'POST', data.data)
      toast.success('Brouillon enregistré')
      onSaved(saved)
    })
  }
  const models = [...templates, ...samples]
  return (
    <Modal
      title={existing ? 'Modifier le brouillon' : 'Nouveau courrier'}
      icon={MailPlus}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn light" onClick={onClose}>
            Annuler
          </button>
          <button className="btn" form="letter-form" disabled={busy || !patient || !recipient}>
            <Check size={16} />
            Enregistrer le brouillon
          </button>
        </>
      }
    >
      <form id="letter-form" className="form-grid" onSubmit={save}>
        <PatientPicker
          value={patientId}
          disabled={!!(existing || draft.patientId || body || subject)}
          choose={(id) => {
            select(id)
            if (!draft.contactId) contact(patients.find((p) => p.id === id)?.referrerId ?? '')
          }}
        />
        <div className="full letter-contact">
          <label className="field">
            Correspondant
            <select required value={recipient?.id ?? ''} onChange={(e) => contact(e.target.value)}>
              <option value="">Choisir dans l’annuaire</option>
              {active.map((c) => (
                <option key={c.id} value={c.id}>
                  {contactLabel(c)}
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn light"
            title="Créer un correspondant"
            aria-label="Créer un correspondant"
            type="button"
            onClick={() => add(true)}
          >
            <Plus size={16} />
          </button>
        </div>
        {contactId && !recipient && (
          <p className="warning-line full">
            Ce correspondant est indisponible. Choisissez une autre fiche.
          </p>
        )}
        <label className="field">
          Date du courrier
          <input
            required
            type="date"
            min="1900-01-01"
            max={today()}
            value={date}
            onChange={(e) => day(e.target.value)}
          />
        </label>
        <label className="field">
          Réponse attendue le
          <input
            type="date"
            name="replyBy"
            min={date}
            max="2100-12-31"
            defaultValue={existing?.info.replyBy}
          />
        </label>
        {patient && recipient && (
          <>
            <label className="field full">
              Partir d’un modèle
              <select
                value=""
                onChange={(e) => {
                  if (!e.target.value) return
                  const model = models[Number(e.target.value) - 1]
                  if (subject || body) ask(model)
                  else useModel(model)
                }}
              >
                <option value="">Insérer un modèle personnalisé…</option>
                {models.map((m, i) => (
                  <option key={i} value={i + 1}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field full">
              Objet du courrier
              <input required maxLength={130} value={subject} onChange={(e) => title(e.target.value)} />
            </label>
            <VoiceField
              label="Texte du courrier"
              full
              required
              rows={8}
              maxLength={12000}
              value={body}
              onChange={(e) => text(e.target.value)}
              onText={text}
            />
            <p className="hint full">
              Relisez les noms et les dates après toute modification. Le courrier sera conservé ici pour
              validation par un praticien. Aucun message ne sera envoyé.
            </p>
          </>
        )}
        {(err || error) && (
          <div className="full">
            <ErrorBox error={err || error} />
          </div>
        )}
      </form>
      {create && (
        <ContactForm
          onClose={() => add(false)}
          onSaved={(c) => {
            add(false)
            contact(c.id)
          }}
        />
      )}
      {replace && (
        <Confirm
          title="Remplacer le texte actuel ?"
          label="Utiliser le modèle"
          onClose={() => ask(undefined)}
          onConfirm={async () => useModel(replace)}
        >
          L’objet et le texte du brouillon seront remplacés par « {replace.name} » avec les informations
          du dossier.
        </Confirm>
      )}
    </Modal>
  )
}
