import { useState, type FormEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ClipboardList,
  Copy,
  FilePenLine,
  LockKeyhole,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  fieldKinds,
  formSchema,
  type FormSpec,
  type FormTemplate,
  type Question,
} from '../../shared/forms'
import { Confirm, ErrorBox, Modal } from '../components/Controls'
import { useAction, useResource, useWrite } from './context'

export function useFormTemplates() {
  return useResource<{ standard: FormTemplate[]; custom: FormTemplate[] }>('/forms/templates')
}
const blank = (): Question => ({ label: '', kind: 'text', required: true, options: [] })
function ModelEditor({
  item,
  onClose,
}: {
  item?: { template: FormTemplate; clone: boolean }
  onClose: () => void
}) {
  const write = useWrite()
  const { run, error, busy } = useAction()
  const base = item?.template.spec
  const [fields, set] = useState(base?.fields ?? [blank()])
  const edit = item && !item.clone ? item.template : null
  function update(i: number, patch: Partial<Question>) {
    set(fields.map((f, j) => (i === j ? { ...f, ...patch } : f)))
  }
  function shift(i: number, dir: number) {
    const next = fields.slice()
    next.splice(i + dir, 0, ...next.splice(i, 1))
    set(next)
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    void run(async () => {
      const result = formSchema.safeParse({
        title: data.title,
        description: data.description,
        clinical: data.visibility === 'clinical',
        fields,
      })
      if (!result.success)
        throw new Error(
          'Vérifiez les libellés, les champs et les listes de choix. Les listes doivent contenir de 2 à 8 options distinctes.',
        )
      const spec: FormSpec = result.data
      if (edit) await write('/forms/templates/' + edit.id, 'PUT', { version: edit.version, spec })
      else await write('/forms/templates', 'POST', spec)
      toast.success('Questionnaire enregistré')
      onClose()
    })
  }
  return (
    <Modal
      title={edit ? 'Modifier le questionnaire' : 'Créer un questionnaire'}
      icon={ClipboardList}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Annuler
          </button>
          <button className="btn" form="question-model" disabled={busy}>
            <Check size={16} />
            Enregistrer le modèle
          </button>
        </>
      }
    >
      <form className="stack" id="question-model" onSubmit={submit}>
        <label className="field">
          Titre du formulaire
          <input name="title" defaultValue={base?.title} data-focus required maxLength={90} />
        </label>
        <label className="field">
          Introduction
          <textarea name="description" rows={2} defaultValue={base?.description} maxLength={450} />
        </label>
        <label className="field">
          Accès aux réponses
          <select name="visibility" defaultValue={base?.clinical === false ? 'team' : 'clinical'}>
            <option value="clinical">Praticiens uniquement</option>
            <option value="team">Toute l’équipe · administratif</option>
          </select>
        </label>
        <p className="hint">
          Réservez les questions de santé aux praticiens. Les libellés sont visibles par les familles.
          N’y insérez pas d’information personnelle.
        </p>
        {fields.map((q, i) => (
          <section className="question-input" key={i}>
            <header>
              <b>Question {i + 1}</b>
              <div className="button-row">
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={'Monter la question ' + (i + 1)}
                  disabled={!i}
                  onClick={() => shift(i, -1)}
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={'Descendre la question ' + (i + 1)}
                  disabled={i === fields.length - 1}
                  onClick={() => shift(i, 1)}
                >
                  <ArrowDown size={15} />
                </button>
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={'Retirer la question ' + (i + 1)}
                  disabled={fields.length === 1}
                  onClick={() => set(fields.filter((_, index) => index !== i))}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </header>
            <input
              aria-label={'Libellé de la question ' + (i + 1)}
              placeholder="Votre question…"
              value={q.label}
              maxLength={180}
              required
              onChange={(e) => update(i, { label: e.target.value })}
            />
            <div>
              <select
                aria-label={'Type de la question ' + (i + 1)}
                value={q.kind}
                onChange={(e) => {
                  const kind = e.target.value as Question['kind']
                  update(i, {
                    kind,
                    options: ['single', 'multiple'].includes(kind)
                      ? q.options.length
                        ? q.options
                        : ['', '']
                      : [],
                  })
                }}
              >
                {Object.entries(fieldKinds).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={q.required}
                  onChange={(e) => update(i, { required: e.target.checked })}
                />
                Obligatoire
              </label>
            </div>
            {q.options.map((o, j) => (
              <div key={j}>
                <input
                  aria-label={'Choix ' + (j + 1) + ' de la question ' + (i + 1)}
                  value={o}
                  required
                  maxLength={80}
                  placeholder={'Choix ' + (j + 1)}
                  onChange={(e) =>
                    update(i, { options: q.options.map((s, k) => (j === k ? e.target.value : s)) })
                  }
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={'Retirer le choix ' + (j + 1)}
                  disabled={q.options.length === 2}
                  onClick={() => update(i, { options: q.options.filter((_, k) => k !== j) })}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            {!!q.options.length && q.options.length < 8 && (
              <button
                className="link"
                type="button"
                onClick={() => update(i, { options: [...q.options, ''] })}
              >
                Ajouter une option
              </button>
            )}
          </section>
        ))}
        {fields.length < 12 && (
          <button type="button" className="btn light" onClick={() => set([...fields, blank()])}>
            <Plus size={16} />
            Ajouter une question
          </button>
        )}
        <ErrorBox error={error} />
      </form>
    </Modal>
  )
}

export function QuestionModels({ onClose }: { onClose: () => void }) {
  const { data, error } = useFormTemplates()
  const [form, set] = useState<'new' | { template: FormTemplate; clone: boolean }>()
  const [deleted, ask] = useState<FormTemplate>()
  const write = useWrite()
  return (
    <Modal
      title="Modèles de questionnaires"
      icon={ClipboardList}
      onClose={onClose}
      wide
      footer={
        <button className="btn" onClick={() => set('new')}>
          <Plus size={16} />
          Créer un modèle
        </button>
      }
    >
      <div className="stack">
        <ErrorBox error={error} />
        <p className="hint">
          Personnalisez les exemples ou rédigez vos propres questions. Les questionnaires déjà partagés
          restent inchangés.
        </p>
        {data &&
          (['custom', 'standard'] as const).map((type) => (
            <div key={type} className="model-collection">
              <h3>{type === 'custom' ? 'Mes modèles' : 'Modèles Super Orto'}</h3>
              {!data[type].length && <p className="hint">Aucun modèle personnalisé.</p>}
              {data[type].map((t) => (
                <div key={t.id} className="question-model-item">
                  <span>
                    <b>{t.spec.title}</b>
                    <small>
                      {t.spec.clinical && <LockKeyhole size={13} />}
                      {t.spec.clinical ? 'Praticiens' : 'Toute l’équipe'} · {t.spec.fields.length}{' '}
                      question{t.spec.fields.length > 1 ? 's' : ''}
                    </small>
                  </span>
                  <div>
                    <button
                      className="icon-btn"
                      aria-label={'Dupliquer ' + t.spec.title}
                      title="Dupliquer"
                      onClick={() => set({ template: t, clone: true })}
                    >
                      <Copy size={16} />
                    </button>
                    {type === 'custom' && (
                      <>
                        <button
                          className="icon-btn"
                          aria-label={'Modifier ' + t.spec.title}
                          title="Modifier"
                          onClick={() => set({ template: t, clone: false })}
                        >
                          <FilePenLine size={16} />
                        </button>
                        <button
                          className="icon-btn"
                          aria-label={'Supprimer ' + t.spec.title}
                          title="Supprimer"
                          onClick={() => ask(t)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}
      </div>
      {form && <ModelEditor item={form === 'new' ? undefined : form} onClose={() => set(undefined)} />}
      {deleted && (
        <Confirm
          title="Supprimer le modèle ?"
          label="Supprimer"
          danger
          onClose={() => ask(undefined)}
          onConfirm={async () => {
            await write('/forms/templates/' + deleted.id, 'DELETE', { version: deleted.version })
            toast.success('Modèle supprimé')
          }}
        >
          Les formulaires distribués et les réponses déjà reçues seront conservés.
        </Confirm>
      )}
    </Modal>
  )
}
