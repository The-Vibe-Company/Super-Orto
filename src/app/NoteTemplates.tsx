import { useState, type FormEvent } from 'react'
import { BookOpenText, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { noteKinds } from '../../shared/models'
import type { NoteTemplate } from '../../shared/clinical'
import { Confirm, ErrorBox, Modal } from '../components/Controls'
import { useAction, useResource, useWorkspace, useWrite } from './context'

const defaults: NoteTemplate[] = [
  {
    id: 'call',
    name: 'Appel de la famille',
    title: 'Échange téléphonique',
    category: 'Appel',
    body: 'Interlocuteur\n\nObjet de l’appel\n\nRéponse et suite à donner\n',
  },
  {
    id: 'admin',
    name: 'Pièces à compléter',
    title: 'Pièces du dossier',
    category: 'Administratif',
    body: 'Pièces reçues\n\nPièces manquantes\n\nProchaine relance\n',
  },
  {
    id: 'assessment',
    name: 'Premier rendez-vous',
    title: 'Premier bilan',
    category: 'Bilan',
    body: 'Motif de la consultation\n\nAttentes du patient\n\nObservations\n\nÉléments discutés\n\nSuite prévue\n',
  },
  {
    id: 'review',
    name: 'Contrôle',
    title: 'Contrôle',
    category: 'Séance',
    body: 'Depuis le dernier rendez-vous\n\nObservations\n\nActes réalisés\n\nProchaine étape\n',
  },
]
export function TemplatePicker() {
  const { clinic } = useWorkspace()
  const { data = [] } = useResource<NoteTemplate[]>('/note-templates')
  const [selected, setSelected] = useState('')
  const [append, setAppend] = useState<NoteTemplate>()
  const choices = [
    ...defaults.filter(
      (t) => clinic.role !== 'assistant' || ['Appel', 'Administratif'].includes(t.category),
    ),
    ...data,
  ]
  function insert(item: NoteTemplate, keep: boolean) {
    const form = document.querySelector<HTMLFormElement>('#new-note')!
    const body = form.elements.namedItem('body') as HTMLTextAreaElement
    const title = form.elements.namedItem('title') as HTMLInputElement
    const category = form.elements.namedItem('category') as HTMLSelectElement
    if (!keep || !body.value) {
      title.value = item.title
      category.value = item.category
      body.value = item.body
    } else if (body.value.length + item.body.length + 2 <= 8000) {
      body.value += '\n\n' + item.body
      if (clinic.role !== 'assistant' && !['Appel', 'Administratif'].includes(item.category))
        category.value = item.category
    } else {
      toast.error('La note dépasserait 8 000 caractères.')
      return
    }
    setSelected(item.id)
    body.focus()
  }
  return (
    <label className="field full">
      Modèle de note
      <select
        value={selected}
        onChange={(e) => {
          const t = choices.find((t) => t.id === e.target.value)
          if (!t) {
            setSelected('')
            return
          }
          const content = (e.currentTarget.form?.elements.namedItem('body') as HTMLTextAreaElement)
            ?.value
          if (content?.trim()) setAppend(t)
          else insert(t, false)
        }}
      >
        <option value="">Saisie libre</option>
        {choices.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      {append && (
        <Confirm
          title="Ajouter le modèle ?"
          label="Ajouter à la suite"
          onClose={() => setAppend(undefined)}
          onConfirm={async () => insert(append, true)}
        >
          Le texte déjà saisi sera conservé.
        </Confirm>
      )}
    </label>
  )
}
export function TemplateLibrary() {
  const { clinic } = useWorkspace()
  const { data = [], error: load } = useResource<NoteTemplate[]>('/note-templates')
  const [add, setAdd] = useState(false),
    [remove, setRemove] = useState<NoteTemplate>()
  const { run, busy, error } = useAction()
  const write = useWrite()
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    void run(async () => {
      await write('/note-templates', 'POST', values)
      setAdd(false)
      toast.success('Modèle disponible dans les notes')
    })
  }
  return (
    <section className="panel pad">
      <div className="section-title">
        <h2>
          <BookOpenText size={18} />
          Modèles de notes
        </h2>
        <button className="btn" onClick={() => setAdd(true)}>
          <Plus size={16} />
          Créer un modèle
        </button>
      </div>
      <p className="hint">
        Ajoutez des trames vierges réutilisables par l’équipe. Les catégories Appel et Administratif sont
        aussi visibles par les assistants. Les modèles ne doivent contenir aucune information
        personnelle.
      </p>
      <ErrorBox error={load} />
      {[...data, ...defaults].map((t) => (
        <details key={t.id} className="template-preview">
          <summary>
            {t.name}
            <span className="badge">{t.category}</span>
          </summary>
          <p>{t.body}</p>
          {data.includes(t) && clinic.role === 'owner' && (
            <button className="btn plain sm danger-link" onClick={() => setRemove(t)}>
              <Trash2 size={15} />
              Retirer ce modèle
            </button>
          )}
        </details>
      ))}
      {remove && (
        <Confirm
          title="Retirer ce modèle ?"
          label="Retirer"
          danger
          onClose={() => setRemove(undefined)}
          onConfirm={async () => {
            await write('/note-templates/' + remove.id, 'DELETE')
          }}
        >
          Les notes déjà créées seront conservées.
        </Confirm>
      )}
      {add && (
        <Modal title="Créer un modèle" icon={BookOpenText} onClose={() => setAdd(false)}>
          <form className="stack" onSubmit={submit}>
            <label className="field">
              Nom du modèle
              <input name="name" required maxLength={85} data-focus />
            </label>
            <label className="field">
              Catégorie
              <select name="category">
                {noteKinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Titre de la note
              <input name="title" maxLength={150} />
            </label>
            <label className="field">
              Texte du modèle
              <textarea name="body" required rows={7} maxLength={8000} />
            </label>
            <ErrorBox error={error} />
            <button className="btn" disabled={busy}>
              Enregistrer le modèle
            </button>
          </form>
        </Modal>
      )}
    </section>
  )
}
