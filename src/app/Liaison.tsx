import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronRight,
  ClipboardCheck,
  Flag,
  LockKeyhole,
  MessageCircle,
  MessageSquareText,
  Pin,
  PinOff,
  Plus,
  Search,
  Send,
  UsersRound,
} from 'lucide-react'
import { toast } from 'sonner'
import { dateLabel, formatDay, today } from '../../shared/dates'
import { patientName, plain } from '../../shared/models'
import { unread, type Conversation, type Discussion, type HandoverSummary } from '../../shared/liaison'
import { Avatar, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { PatientPicker } from './PatientPicker'
import { useTasks } from './usePlanning'
import { TaskForm } from './Tasks'
import '../styles/liaison.css'

export function LiaisonButton() {
  const { data } = useLiveResource<HandoverSummary>('/discussions/count', 60000)
  const location = useLocation()
  const count = data?.unread ?? 0
  return (
    <Link
      className={
        'handover-link' +
        (location.pathname === '/app/liaison' ? ' on' : '') +
        (data?.urgent ? ' urgent' : '')
      }
      to="/app/liaison"
      aria-label={
        'Cahier de liaison' + (count ? ' · ' + count + ' non lu' + (count === 1 ? '' : 's') : '')
      }
      title="Cahier de liaison"
    >
      <MessageSquareText size={20} />
      {!!count && <b>{count > 99 ? '99+' : count}</b>}
    </Link>
  )
}
function NewDiscussion({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const { clinic } = useWorkspace()
  const [clinical, setClinical] = useState(false)
  const [patientId, select] = useState<string | null>(null)
  const { run, error, busy } = useAction()
  const write = useWrite()
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    void run(async () => {
      const { id } = await write<{ id: string }>('/discussions', 'POST', {
        subject: f.subject,
        body: f.body,
        clinical,
        urgent: !!f.urgent,
        targetId: f.target || null,
        patientId,
      })
      onSaved(id)
      toast.success('Sujet publié dans le cahier de liaison')
    })
  }
  return (
    <Modal
      title="Nouveau sujet"
      icon={MessageSquareText}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Fermer
          </button>
          <button className="btn" form="new-discussion" type="submit" disabled={busy}>
            <Send size={16} />
            Publier le sujet
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit} id="new-discussion">
        <label className="field full">
          Sujet
          <input
            name="subject"
            required
            maxLength={150}
            data-focus
            placeholder="Passation de l’accueil, livraison, planning…"
          />
        </label>
        <label className="field">
          Visible par
          <select
            value={clinical ? 'clinical' : 'team'}
            onChange={(e) => setClinical(e.target.value === 'clinical')}
          >
            <option value="team">Toute l’équipe</option>
            {clinic.role !== 'assistant' && <option value="clinical">Praticiens uniquement</option>}
          </select>
        </label>
        <label className="field">
          À l’attention de
          <select key={String(clinical)} name="target">
            <option value="">Tous les destinataires</option>
            {clinic.members
              .filter((m) => !clinical || m.role !== 'assistant')
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
        <p className="hint full">
          {clinical
            ? 'Échange réservé aux praticiens du cabinet.'
            : 'Visible par tous les membres du cabinet, même si vous désignez un collègue. Restez sur les informations pratiques.'}
        </p>
        <PatientPicker optional value={patientId} choose={select} />
        <label className="field full">
          Message
          <textarea
            required
            name="body"
            rows={5}
            maxLength={4000}
            placeholder="Qu’est-ce que l’équipe doit savoir ?"
          />
        </label>
        <label className="check-line full">
          <input type="checkbox" name="urgent" /> Signaler comme prioritaire
        </label>
        <div className="full">
          <ErrorBox error={error} />
        </div>
      </form>
    </Modal>
  )
}

function ConversationPanel({
  item: d,
  back,
  body,
  text,
}: {
  item: Discussion
  back: () => void
  body: string
  text: (value: string) => void
}) {
  const { patients, identity, clinic } = useWorkspace()
  const { tasks } = useTasks()
  const path = '/discussions/' + d.id
  const { data, error, isPending } = useLiveResource<Conversation>(path)
  const [task, open] = useState(false)
  const { run, busy, error: message } = useAction()
  const write = useWrite()
  const patient = patients.find((p) => p.id === d.patientId)
  const member = (id: string | null) => clinic.members.find((m) => m.id === id)?.name ?? 'Ancien membre'
  const last = data?.messages.at(-1)?.ordinal ?? 0
  const readers = data?.seen.filter((r) => r.latest >= last && r.userId !== identity.user.id) ?? []
  const linked = tasks.find((t) => t.id === d.taskId)
  const history = useRef<HTMLDivElement>(null)
  const [bottom, follow] = useState(true)
  useEffect(() => {
    const el = history.current
    if (el && bottom) el.scrollTop = el.scrollHeight
  }, [last, bottom])
  const active = !d.closedAt && !patient?.archivedAt
  function act(action: string) {
    void run(async () => {
      await write(path, 'PATCH', { action, version: d.version })
      if (action === 'close' || action === 'reopen') {
        back()
        toast.success(action === 'close' ? 'Sujet résolu' : 'Sujet rouvert')
      }
    })
  }
  function reply(e: FormEvent) {
    e.preventDefault()
    if (!body.trim()) return
    void run(async () => {
      await write(path + '/replies', 'POST', { body })
      text('')
      follow(true)
      if (history.current) history.current.scrollTop = history.current.scrollHeight
    })
  }
  return (
    <section className="panel discussion">
      <header>
        <button className="link handover-back" onClick={back}>
          <ArrowLeft size={15} />
          Tous les sujets
        </button>
        <div className="discussion-title">
          <h2>
            {d.urgent && <Flag size={17} color="#c6384e" />}
            {d.subject}
          </h2>
          {!d.closedAt && (
            <button
              type="button"
              className="icon-btn"
              title={d.pinned ? 'Désépingler' : 'Épingler'}
              aria-label={d.pinned ? 'Désépingler' : 'Épingler'}
              onClick={() => act(d.pinned ? 'unpin' : 'pin')}
              disabled={busy}
            >
              {d.pinned ? <PinOff size={17} /> : <Pin size={17} />}
            </button>
          )}
        </div>
        <div className="discussion-meta">
          <span>
            {d.clinical ? <LockKeyhole size={14} /> : <UsersRound size={14} />}
            {d.clinical ? 'Praticiens uniquement' : 'Toute l’équipe'}
          </span>
          {d.targetId && <span>Pour {member(d.targetId)}</span>}
          {patient && (
            <Link className="link inline-icon" to={'/app/patients/' + patient.id}>
              {patientName(patient)}
              <ChevronRight size={14} />
            </Link>
          )}
        </div>
        <div className="button-row">
          <button
            className="btn light sm"
            type="button"
            onClick={() => act(d.closedAt ? 'reopen' : 'close')}
            disabled={busy}
          >
            <Check size={15} />
            {d.closedAt ? 'Rouvrir le sujet' : 'Marquer résolu'}
          </button>
          {!d.clinical && (linked || active) && (
            <button disabled={busy} className="btn light sm" type="button" onClick={() => open(true)}>
              <ClipboardCheck size={15} />
              {linked ? (linked.doneAt ? 'Tâche terminée' : 'Voir la tâche') : 'Créer une tâche'}
            </button>
          )}
        </div>
      </header>
      <ErrorBox error={error} />
      {isPending ? (
        <Working />
      ) : (
        <div
          className="discussion-log"
          ref={history}
          role="log"
          aria-label="Messages du sujet"
          onScroll={(e) => {
            const el = e.currentTarget
            follow(el.scrollHeight - el.scrollTop - el.clientHeight < 32)
          }}
        >
          {data?.messages.map((m) => {
            const mine = m.authorId === identity.user.id
            const author = member(m.authorId)
            return (
              <article className={mine ? 'outgoing' : ''} key={m.ordinal}>
                {!mine && <Avatar size={30} name={author} color={author.length} />}
                <div>
                  <small>
                    {mine ? 'Moi' : author} · {dateLabel(formatDay(m.createdAt, 'yyyy-LL-dd'))} à{' '}
                    {formatDay(m.createdAt, 'HH:mm')}
                  </small>
                  <p>{m.body}</p>
                </div>
              </article>
            )
          })}
        </div>
      )}
      {data && (
        <div className="readers">
          <span>
            <CheckCheck size={15} />
            {readers.length
              ? 'Lu par ' + readers.map((r) => member(r.userId)).join(', ')
              : 'Aucune autre lecture confirmée'}
          </span>
          {unread(d) && last > d.latest && (
            <button
              className="btn sm light"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await write(path + '/read', 'POST', { through: last })
                  toast.success('Lecture confirmée')
                })
              }
            >
              J’ai lu
            </button>
          )}
        </div>
      )}
      <ErrorBox error={message} />
      {active ? (
        <form className="reply-form" onSubmit={reply}>
          <textarea
            rows={2}
            placeholder="Répondre au sujet…"
            aria-label="Votre réponse"
            required
            maxLength={4000}
            value={body}
            disabled={busy}
            onChange={(e) => text(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) reply(e)
            }}
          />
          <button className="btn" title="Répondre" aria-label="Répondre" disabled={busy || !body.trim()}>
            <Send size={18} />
          </button>
        </form>
      ) : (
        <p className="discussion-end">
          {d.closedAt ? 'Sujet résolu le ' + formatDay(d.closedAt) : 'Ce dossier patient est archivé.'}
        </p>
      )}
      {task &&
        (linked ? (
          <TaskForm draft={{ task: linked }} onClose={() => open(false)} />
        ) : (
          <LinkTask item={d} onClose={() => open(false)} />
        ))}
    </section>
  )
}

function LinkTask({ item, onClose }: { item: Discussion; onClose: () => void }) {
  const { clinic } = useWorkspace()
  const target = clinic.members.find((m) => m.id === item.targetId)
  const { run, error, busy } = useAction()
  const write = useWrite()
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const dueOn = new FormData(e.currentTarget).get('dueOn')
    void run(async () => {
      await write('/discussions/' + item.id + '/task', 'POST', { version: item.version, dueOn })
      toast.success('Tâche ajoutée au cabinet')
      onClose()
    })
  }
  return (
    <Modal title="Créer une tâche liée" onClose={onClose} icon={ClipboardCheck}>
      <form className="stack" onSubmit={save}>
        <b>{item.subject}</b>
        <p className="hint">
          {target ? 'Confiée à ' + target.name : 'Sans responsable désigné'} ·{' '}
          {item.urgent ? 'Prioritaire' : 'Priorité normale'}. Le titre du sujet sera repris dans les
          tâches du cabinet.
        </p>
        <label className="field">
          Échéance
          <input
            name="dueOn"
            type="date"
            defaultValue={today()}
            min="1900-01-01"
            max="2100-12-31"
            required
          />
        </label>
        <ErrorBox error={error} />
        <button className="btn" disabled={busy}>
          Ajouter aux tâches
        </button>
      </form>
    </Modal>
  )
}
export function Liaison() {
  const { identity, patients } = useWorkspace()
  const { data: list = [], error, isPending } = useLiveResource<Discussion[]>('/discussions')
  const [params, setParams] = useSearchParams()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const selected = list.find((d) => d.id === params.get('sujet'))
  const [create, show] = useState(false)
  const [search, query] = useState('')
  const [filter, choose] = useState('open')
  const unreadCount = list.filter(unread).length
  const view = list.filter((d) => {
    if (filter === 'open' && d.closedAt) return false
    if (filter === 'unread' && !unread(d)) return false
    if (filter === 'me' && (d.targetId !== identity.user.id || d.closedAt)) return false
    if (filter === 'clinical' && (!d.clinical || d.closedAt)) return false
    if (filter === 'closed' && !d.closedAt) return false
    const p = d.patientId && patients.find((p) => p.id === d.patientId)
    return plain([d.subject, d.preview, p ? patientName(p) : ''].join(' ')).includes(plain(search))
  })
  function select(id?: string) {
    setParams(id ? { sujet: id } : {}, { replace: !!selected })
  }
  const active = selected ?? view[0]
  const { clinic } = useWorkspace()
  return (
    <>
      <header className="page-title">
        <div>
          <h1>Cahier de liaison</h1>
          <p>
            {unreadCount
              ? unreadCount + ' sujet' + (unreadCount === 1 ? ' à lire' : 's à lire')
              : 'Aucun sujet non lu'}{' '}
            · {clinic.members.length} membre{clinic.members.length > 1 ? 's' : ''}
          </p>
        </div>
        <div className="button-row">
          <Link className="btn light" to="/app/parametres?onglet=equipe">
            <UsersRound size={16} />
            Équipe
          </Link>
          <button className="btn" onClick={() => show(true)}>
            <Plus size={16} />
            Nouveau sujet
          </button>
        </div>
      </header>
      <ErrorBox error={error} />
      {isPending ? (
        <Working />
      ) : !list.length ? (
        <section className="panel">
          <Empty
            icon={MessageCircle}
            title="Laissez une consigne à l’équipe"
            action={
              <button className="btn light" onClick={() => show(true)}>
                Ouvrir un premier sujet
              </button>
            }
          >
            Reliez un échange à un dossier, confirmez sa lecture et transformez la consigne en tâche.
          </Empty>
        </section>
      ) : (
        <div className={'handover-columns' + (selected ? ' expanded' : '')}>
          <section className="panel discussion-list">
            <header>
              <label className="search-field">
                <Search size={16} />
                <input
                  aria-label="Rechercher un sujet"
                  placeholder="Sujet ou patient…"
                  type="search"
                  value={search}
                  onChange={(e) => {
                    query(e.target.value)
                    select()
                  }}
                />
              </label>
              <select
                aria-label="Filtrer les sujets"
                value={filter}
                onChange={(e) => {
                  choose(e.target.value)
                  select()
                }}
              >
                <option value="open">En cours</option>
                <option value="unread">Non lus ({unreadCount})</option>
                <option value="me">Pour moi</option>
                {clinic.role !== 'assistant' && <option value="clinical">Entre praticiens</option>}
                <option value="closed">Résolus</option>
              </select>
            </header>
            {!view.length ? (
              <Empty
                icon={MessageCircle}
                title="Aucun sujet"
                action={
                  <button
                    className="link"
                    onClick={() => {
                      choose('open')
                      query('')
                      select()
                    }}
                  >
                    Voir les sujets en cours
                  </button>
                }
              />
            ) : (
              view.map((d) => (
                <button
                  className="discussion-item"
                  key={d.id}
                  aria-pressed={d.id === active?.id}
                  onClick={() => select(d.id)}
                >
                  <span>
                    <span>
                      {d.pinned && <Pin size={14} />} {d.urgent && <Flag size={14} color="#bb3454" />}
                      {d.clinical && <LockKeyhole size={14} />} {unread(d) && <i />} {d.sequence} message
                      {d.sequence > 1 ? 's' : ''}
                    </span>
                    <time>{formatDay(d.updatedAt, 'dd/LL · HH:mm')}</time>
                  </span>
                  <b>{d.subject}</b>
                  <p>{d.preview}</p>
                </button>
              ))
            )}
          </section>
          {active && (
            <ConversationPanel
              key={active.id}
              item={active}
              back={() => select()}
              body={drafts[active.id] ?? ''}
              text={(value) => {
                if (!selected && value) select(active.id)
                setDrafts((prev) => ({ ...prev, [active.id]: value }))
              }}
            />
          )}
        </div>
      )}
      {create && (
        <NewDiscussion
          onClose={() => show(false)}
          onSaved={(id) => {
            select(id)
            choose('open')
            query('')
            show(false)
          }}
        />
      )}
    </>
  )
}
