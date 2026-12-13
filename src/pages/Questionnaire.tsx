import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  FileText,
  LockKeyhole,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { familyKey } from '../../shared/family'
import {
  accepts,
  choicesFor,
  invalidAnswer,
  type Answers,
  type PublicForm,
  type Question,
} from '../../shared/forms'
import { formatDay } from '../../shared/dates'
import { Brand } from '../components/Brand'
import { Modal, Working, ErrorBox } from '../components/Controls'
import { api } from '../lib/api'
import { useAction } from '../app/context'
import '../styles/questionnaire.css'

function Field({
  question: q,
  index,
  values,
  change,
}: {
  question: Question
  index: number
  values: string[]
  change: (items: string[]) => void
}) {
  const options = choicesFor(q)
  const multi = q.kind === 'multiple'
  const name = 'q-' + index
  const title = q.label + (q.required ? ' *' : '')
  return (
    <fieldset className="question" id={name}>
      <legend>
        <span>{index + 1}</span> {title}
      </legend>
      {q.kind === 'text' ? (
        <textarea
          aria-label={title}
          rows={3}
          maxLength={500}
          required={q.required}
          placeholder="Votre réponse fictive…"
          value={values[0] ?? ''}
          onChange={(e) => change([e.target.value])}
        />
      ) : q.kind === 'date' ? (
        <input
          aria-label={title}
          type="date"
          min="1900-01-01"
          max="2100-12-31"
          required={q.required}
          value={values[0] ?? ''}
          onChange={(e) => change(e.target.value ? [e.target.value] : [])}
        />
      ) : (
        <>
          {multi && <p className="hint">Plusieurs réponses possibles</p>}
          <div>
            {options.map((opt) => {
              const chosen = values.includes(opt)
              return (
                <label className={chosen ? 'on' : ''} key={opt}>
                  <input
                    type={multi ? 'checkbox' : 'radio'}
                    name={name}
                    checked={chosen}
                    value={opt}
                    onChange={() =>
                      change(
                        multi ? (chosen ? values.filter((v) => v !== opt) : [...values, opt]) : [opt],
                      )
                    }
                  />
                  {opt}
                </label>
              )
            })}
          </div>
          {!q.required && !multi && !!values.length && (
            <button type="button" className="link" onClick={() => change([])}>
              Effacer la réponse
            </button>
          )}
        </>
      )}
    </fieldset>
  )
}
function QuestionnaireForm({
  form: q,
  secret,
  family,
  onSaved,
}: {
  form: PublicForm
  secret: string
  family?: boolean
  onSaved: () => void | Promise<void>
}) {
  const { run, error, busy, setError } = useAction()
  const [answers, set] = useState<Answers>(() => q.spec.fields.map(() => []))
  const [demo, accept] = useState(false)
  const clean = answers.map((a) => a.map((v) => v.trim()).filter(Boolean))
  const filled = clean.filter((a) => !!a.length).length
  const ref = useRef<HTMLFormElement>(null)
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!accepts(q.spec, clean)) {
      const index = q.spec.fields.findIndex((f, i) => invalidAnswer(f, clean[i]))
      setError('Vérifiez les questions obligatoires et renseignez au moins une réponse.')
      ref.current
        ?.querySelector<HTMLElement>('#q-' + Math.max(index, 0) + ' :is(input,textarea)')
        ?.focus()
      return
    }
    void run(async () => {
      await api('/forms/submit', 'POST', {
        id: q.id,
        key: secret,
        answers: clean,
        demo,
        via: family ? 'family' : 'direct',
      })
      await onSaved()
    })
  }
  return (
    <form className="public-questions" ref={ref} onSubmit={send}>
      <div className="question-intro">
        <h2>{q.spec.title}</h2>
        {q.spec.description && <p>{q.spec.description}</p>}
        <div>
          <LockKeyhole size={15} />
          {q.spec.clinical
            ? 'Réponses réservées aux praticiens'
            : 'Réponses visibles par l’équipe du cabinet'}
        </div>
        <div className="question-progress" aria-label="Progression">
          {answers.map((_, i) => (
            <i key={i} className={clean[i].length ? 'done' : ''} />
          ))}
        </div>
        <small>
          {filled} sur {answers.length} · * Obligatoire
        </small>
      </div>
      <p className="warning-line">
        Démonstration uniquement. Utilisez des réponses inventées, sans nom ni donnée de santé réelle.
      </p>
      {q.spec.fields.map((field, i) => (
        <Field
          key={i}
          question={field}
          index={i}
          values={answers[i]}
          change={(values) => {
            set((a) => a.map((v, j) => (i === j ? values : v)))
            setError('')
          }}
        />
      ))}
      <section className="question-submit">
        <label className="check-line">
          <input type="checkbox" required checked={demo} onChange={(e) => accept(e.target.checked)} />
          Je confirme que ces réponses sont fictives.
        </label>
        <p className="hint">
          Après l’envoi, les réponses ne seront plus accessibles depuis ce lien. Il expire le{' '}
          {formatDay(q.expiresAt, "d LLLL yyyy 'à' HH:mm")}.
        </p>
        <ErrorBox error={error} />
        <button className="btn" type="submit" disabled={!demo || busy}>
          <Send size={16} />
          Transmettre mes réponses
        </button>
      </section>
    </form>
  )
}

export function FamilyQuestion({
  form,
  secret,
  refresh,
}: {
  form: PublicForm
  secret: string
  refresh: () => Promise<unknown>
}) {
  const [open, show] = useState(false)
  return (
    <>
      <button className="family-form-invite" onClick={() => show(true)}>
        <FileText size={22} />
        <span>
          <b>{form.spec.title}</b>
          <small>Questionnaire à remplir · {form.spec.fields.length} questions</small>
        </span>
        <ArrowRight size={17} />
      </button>
      {open && (
        <Modal title="Questionnaire du cabinet" icon={ClipboardCheck} onClose={() => show(false)} wide>
          <QuestionnaireForm
            family
            form={form}
            secret={secret}
            onSaved={async () => {
              show(false)
              toast.success('Réponses transmises au cabinet')
              await refresh()
            }}
          />
        </Modal>
      )}
    </>
  )
}
function SingleForm({ secret, complete }: { secret: string; complete: () => void }) {
  const [id] = useState(() => crypto.randomUUID())
  const { data, error } = useQuery({
    queryKey: ['questionnaire', id],
    queryFn: () => api<PublicForm>('/forms/view', 'POST', { key: secret }),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  if (error)
    return (
      <section className="question-done">
        <ShieldCheck size={33} />
        <h1>Questionnaire indisponible</h1>
        <ErrorBox error={error} />
      </section>
    )
  if (!data) return <Working />
  return <QuestionnaireForm form={data} secret={secret} onSaved={complete} />
}
export default function Questionnaire() {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const [done, finish] = useState(false)
  const [secret, set] = useState(() => familyKey.safeParse(hash.slice(1)).data || '')
  useEffect(() => {
    document.title = 'Questionnaire privé · Super Orto'
    if (!hash) return
    finish(false)
    set(familyKey.safeParse(hash.slice(1)).data || '')
    navigate('/questionnaire', { replace: true })
  }, [hash, navigate])
  return (
    <div className="questionnaire">
      <header>
        <Brand small />
        <span>
          <ShieldCheck size={16} />
          Questionnaire privé
        </span>
      </header>
      <main>
        {done ? (
          <section className="question-done">
            <span>
              <Check size={29} />
            </span>
            <h1>Merci pour vos réponses.</h1>
            <p>Le cabinet les a bien reçues. Vous pouvez fermer cette fenêtre.</p>
          </section>
        ) : secret ? (
          <SingleForm
            key={secret}
            secret={secret}
            complete={() => {
              set('')
              finish(true)
              window.scrollTo(0, 0)
            }}
          />
        ) : (
          <section className="question-done">
            <ClipboardCheck size={33} />
            <h1>Votre questionnaire</h1>
            <p>Ouvrez le lien fourni par le cabinet ou scannez son QR code.</p>
          </section>
        )}
      </main>
    </div>
  )
}
