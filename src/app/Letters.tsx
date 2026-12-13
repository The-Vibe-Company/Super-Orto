import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Archive,
  Ban,
  Check,
  ChevronRight,
  Clock3,
  Download,
  FilePenLine,
  Files,
  FolderDown,
  Mail,
  MailCheck,
  MailPlus,
  Search,
  ListPlus,
  Printer,
} from 'lucide-react'
import { toast } from 'sonner'
import type { Contact } from '../../shared/directory'
import { MailDesk } from './MailDesk'
import { LetterBatch } from './LetterBatch'
import { LetterLog, LogLetterEvent } from './LetterHistory'
import {
  dueDay,
  lateLetter,
  letterStates,
  type Letter,
  type LetterEventInput,
  type LetterOverview,
} from '../../shared/letters'
import { formatDay, today } from '../../shared/dates'
import { plain, type Patient } from '../../shared/models'
import { Avatar, Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { api } from '../lib/api'
import { download } from '../lib/download'
import { useAction, useResource, useLiveResource, useWorkspace, useWrite } from './context'
import { TaskForm } from './Tasks'
import { LetterForm, LetterTemplates, type LetterDraft } from './LetterForm'
import '../styles/letters.css'

function State({ item }: { item: LetterOverview }) {
  const tint = { draft: 'gray', ready: 'blue', delivered: 'lilac', answered: 'mint', void: 'rose' }
  return lateLetter(item) ? (
    <span className="badge apricot">
      <Clock3 size={13} />À relancer
    </span>
  ) : (
    <span className={'badge ' + tint[item.status]}>{letterStates[item.status]}</span>
  )
}
const actions = {
  draft: [
    'ready',
    'Valider le courrier',
    'Le texte et les coordonnées seront figés. Vous pourrez ensuite télécharger le PDF.',
  ],
  ready: [
    'delivered',
    'Marquer comme remis',
    'Confirmez que vous avez remis ce courrier par vos propres moyens. Super Orto n’envoie pas le document.',
  ],
  delivered: [
    'answered',
    'Noter la réponse',
    'Marquer la réponse comme reçue aujourd’hui et retirer le courrier des relances.',
  ],
} as const
function LetterDetail({
  letter: l,
  onClose,
  edit,
}: {
  letter: Letter
  onClose: () => void
  edit: () => void
}) {
  const { clinic, url, patients, refresh } = useWorkspace()
  const p = patients.find((p) => p.id === l.patientId)
  const writable = p && !p.archivedAt && l.status !== 'void'
  const printable = l.status !== 'draft' && l.status !== 'void'
  const action = l.status === 'answered' || l.status === 'void' ? undefined : actions[l.status]
  const [confirm, ask] = useState<number>()
  const [event, record] = useState<LetterEventInput['kind']>()
  const [voiding, cancel] = useState<number>()
  const [reason, justify] = useState('')
  const [task, plan] = useState(false)
  const filed = !!l.copyId
  const write = useWrite()
  const { run, error, busy } = useAction()
  const v = l.info
  async function output(save = false) {
    const { makeLetter } = await import('../lib/report')
    const file = await makeLetter(clinic, l)
    const filename = 'courrier-' + v.date + '-' + l.id.slice(0, 8) + '.pdf'
    if (save) {
      await api(url + '/patients/' + l.patientId + '/files', 'POST', undefined, {
        file: new File([file], filename, { type: file.type }),
        meta: {
          title: v.subject,
          date: v.date,
          category: 'Courrier',
          letter: { id: l.id, version: l.version },
        },
      })
      await refresh()
      toast.success('Copie classée dans les documents du patient')
    } else download(file, file.type, filename)
  }
  async function transition(to: string) {
    if (to === 'void' && l.version !== voiding)
      throw new Error('Ce courrier a changé. Vérifiez-le avant de l’annuler.')
    if (to === 'ready' && l.version !== confirm)
      throw new Error('Le brouillon a changé. Relisez-le avant de le valider.')
    await write('/letters/' + l.id, 'PATCH', { version: l.version, to, reason })
    toast.success(to === 'void' ? 'Courrier annulé' : 'État du courrier mis à jour')
  }
  return (
    <Modal
      title="Courrier au correspondant"
      icon={Mail}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Fermer
          </button>
          {writable && l.status === 'draft' && (
            <button className="btn light" onClick={edit}>
              <FilePenLine size={16} />
              Modifier
            </button>
          )}
          {writable && action && (
            <button
              className="btn"
              onClick={() => (action[0] === 'ready' ? ask(l.version) : record(action[0]))}
              disabled={busy}
            >
              <Check size={16} />
              {action[1]}
            </button>
          )}
        </>
      }
    >
      <div className="stack">
        <div className="letter-info">
          <State item={l} />
          <Link className="inline-icon link" to={'/app/patients/' + l.patientId} onClick={onClose}>
            {v.identity}
            <ChevronRight size={14} />
          </Link>
        </div>
        <article className="letter-proof">
          <header>
            <b>{v.clinicName}</b>
            <span>{formatDay(v.date, 'd LLLL yyyy')}</span>
          </header>
          <p className="letter-recipient">{v.recipient}</p>
          <h3>{v.subject}</h3>
          <p>{v.body}</p>
          <strong>{l.approvedBy ?? v.author}</strong>
        </article>
        <div className="letter-events">
          {l.approvedAt && (
            <p>
              <MailCheck size={15} />
              Validé le {formatDay(l.approvedAt)} par {l.approvedBy}
            </p>
          )}
          {l.deliveredAt && (
            <p>
              <Check size={15} />
              Remise enregistrée le {formatDay(l.deliveredAt)}
            </p>
          )}
          {l.answeredAt && (
            <p>
              <Check size={15} />
              Retour enregistré le {formatDay(l.answeredAt)}
            </p>
          )}
          {dueDay(l) && !l.answeredAt && writable && (
            <p>
              <Clock3 size={15} />
              Réponse attendue le {formatDay(dueDay(l))}
            </p>
          )}
          {l.voidReason && (
            <p>
              <Ban size={15} />
              Annulation · {l.voidReason}
            </p>
          )}
        </div>
        {l.deliveredAt && <LetterLog l={l} />}
        <div className="button-row">
          {printable && (
            <button className="btn light sm" disabled={busy} onClick={() => run(() => output())}>
              <Download size={15} />
              Télécharger le PDF
            </button>
          )}
          {writable && printable && (
            <button
              className="btn light sm"
              disabled={busy || filed}
              onClick={() => run(() => output(true))}
            >
              <FolderDown size={15} />
              {filed ? 'Copie classée' : 'Classer une copie'}
            </button>
          )}
          {writable && l.status === 'delivered' && (
            <button className="btn light sm" onClick={() => record('followup')}>
              <Clock3 size={15} />
              Consigner une relance
            </button>
          )}
          {writable && l.status === 'delivered' && (
            <button className="btn light sm" onClick={() => plan(true)}>
              <ListPlus size={15} />
              Planifier une relance
            </button>
          )}
          {writable && (
            <button className="btn sm plain" onClick={() => cancel(l.version)}>
              <Archive size={15} />
              Annuler ce courrier
            </button>
          )}
        </div>
        {l.status === 'draft' && (
          <p className="hint">
            Relisez le document avant de le valider. La validation ne déclenche aucun envoi.
          </p>
        )}
        <ErrorBox error={error} />
      </div>
      {task && (
        <TaskForm
          draft={{
            patientId: l.patientId,
            title: ('Relancer ' + v.recipient.split('\n')[0]).slice(0, 180),
            dueOn: dueDay(l) || today(),
            category: 'Courrier',
          }}
          onClose={() => plan(false)}
        />
      )}
      {event && <LogLetterEvent letter={l} kind={event} close={() => record(undefined)} />}
      {confirm && action?.[0] === 'ready' && (
        <Confirm
          title={action[1] + ' ?'}
          label="Confirmer"
          onConfirm={() => transition('ready')}
          onClose={() => ask(undefined)}
        >
          {action[2]}
        </Confirm>
      )}
      {voiding && (
        <Confirm
          title="Annuler le courrier ?"
          label="Confirmer l’annulation"
          danger
          onClose={() => cancel(undefined)}
          onConfirm={async () => {
            if (!reason.trim()) throw new Error('Indiquez le motif de l’annulation.')
            await transition('void')
          }}
        >
          Le courrier restera dans l’historique. Une copie déjà classée ou remise restera inchangée.
          <label className="field">
            Motif de l’annulation
            <input maxLength={250} required value={reason} onChange={(e) => justify(e.target.value)} />
          </label>
        </Confirm>
      )}
    </Modal>
  )
}

export function Letters({ patient }: { patient?: Patient }) {
  const { clinic } = useWorkspace()
  if (clinic.role === 'assistant') return <Navigate replace to="/app/correspondants" />
  return <LetterDesk patient={patient} />
}
function LetterDesk({ patient: p }: { patient?: Patient }) {
  const [params, setParams] = useSearchParams()
  const { patients } = useWorkspace()
  const people = new Map(patients.map((p) => [p.id, p]))
  const { data: contacts = [] } = useResource<Contact[]>('/directory', !p)
  const contactId = !p ? params.get('correspondant') || '' : ''
  const contact = contacts.find((c) => c.id === contactId)
  function selectContact(id: string) {
    setParams(id ? { correspondant: id } : {}, { replace: true })
    choose('')
    query('')
  }
  const {
    data: all = [],
    isPending,
    error,
  } = useLiveResource<LetterOverview[]>('/letters?summary=1' + (p ? '&patientId=' + p.id : ''))
  const list = contactId ? all.filter((l) => l.contactId === contactId) : all
  const [selected, open] = useState<string>()
  const [draft, setDraft] = useState<LetterDraft | undefined>(() =>
    !p && params.get('nouveau') ? { contactId: params.get('nouveau')! } : undefined,
  )
  const [templates, show] = useState(false)
  const [search, query] = useState('')
  const [filter, choose] = useState('')
  const [sort, order] = useState('recent')
  const [batch, prepare] = useState(false)
  const { data: current, error: detailError } = useResource<Letter>('/letters/' + selected, !!selected)
  const day = today()
  function pick(value: string) {
    query('')
    choose(value)
    order(value === 'due' || value === 'waiting' ? 'deadline' : 'recent')
  }
  const letters = list.filter(
    (l) =>
      (!filter ||
        (filter === 'due'
          ? lateLetter(l, day)
          : filter === 'waiting'
            ? l.status === 'delivered' && !!dueDay(l)
            : l.status === filter)) &&
      plain([l.info.subject, l.info.recipient, l.info.identity].join(' ')).includes(plain(search)),
  )
  if (sort === 'deadline')
    letters.sort((a, b) =>
      ((a.status === 'delivered' && dueDay(a)) || '9999').localeCompare(
        (b.status === 'delivered' && dueDay(b)) || '9999',
      ),
    )
  if (sort === 'patient') letters.sort((a, b) => a.info.identity.localeCompare(b.info.identity, 'fr'))
  if (sort === 'date') letters.sort((a, b) => b.info.date.localeCompare(a.info.date))
  const ready = letters.filter(
    (l) => l.status === 'ready' && people.has(l.patientId) && !people.get(l.patientId)?.archivedAt,
  )
  const due = list.filter((l) => lateLetter(l, day)).length
  function close() {
    setDraft(undefined)
    if (!p && params.has('nouveau')) setParams({}, { replace: true })
  }
  function create() {
    setDraft({ patientId: p?.id, contactId: contact && !contact.archivedAt ? contact.id : undefined })
  }
  return (
    <>
      {!p && (
        <Link
          className="back"
          to={contactId ? '/app/correspondants?fiche=' + contactId : '/app/correspondants'}
        >
          <ArrowLeft size={15} />
          Correspondants
        </Link>
      )}
      <header className={p ? 'section-title letter-local' : 'page-title'}>
        <div>
          {p ? <h2>Courriers</h2> : <h1>Courriers</h1>}
          <p className="hint">
            {list.length} courrier{list.length > 1 ? 's' : ''} · {due} à relancer
          </p>
        </div>
        <div className="button-row">
          <button className="btn light" onClick={() => show(true)}>
            <Files size={16} />
            Modèles de courriers
          </button>
          {!p?.archivedAt && (
            <button className="btn" onClick={create}>
              <MailPlus size={16} />
              Nouveau courrier
            </button>
          )}
        </div>
      </header>
      {!p && !isPending && !error && <MailDesk list={list} filter={filter} choose={pick} />}
      <section className="panel letter-list" id="mail-list">
        <div className="letter-filters">
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label="Rechercher un courrier"
              type="search"
              value={search}
              onChange={(e) => query(e.target.value)}
              placeholder="Patient, correspondant, objet…"
            />
          </label>
          <select aria-label="État des courriers" value={filter} onChange={(e) => pick(e.target.value)}>
            <option value="">Tous les courriers</option>
            <option value="due">À relancer ({due})</option>
            <option value="waiting">Réponses attendues</option>
            {Object.entries(letterStates).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          {!p && (
            <select
              aria-label="Destinataire des courriers"
              value={contactId}
              onChange={(e) => selectContact(e.target.value)}
            >
              <option value="">Destinataires</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.city ? ' · ' + c.city : ''}
                  {c.archivedAt ? ' · Archivé' : ''}
                </option>
              ))}
              {contactId && !contact && <option value={contactId}>Ancienne fiche</option>}
            </select>
          )}
        </div>
        <div className="mail-sort">
          <span>
            {letters.length} courrier{letters.length === 1 ? '' : 's'}
          </span>
          {(filter || contactId || search) && (
            <button
              className="link"
              onClick={() => {
                if (!p) selectContact('')
                pick('')
              }}
            >
              Tout afficher
            </button>
          )}
          {!p && ready.length > 0 && (
            <button className="link inline-icon" onClick={() => prepare(true)}>
              <Printer size={15} />
              Impression groupée
            </button>
          )}
          <select aria-label="Trier les courriers" value={sort} onChange={(e) => order(e.target.value)}>
            <option value="recent">Dernière activité</option>
            <option value="deadline">Échéance de réponse</option>
            <option value="date">Date du courrier</option>
            <option value="patient">Patient</option>
          </select>
        </div>
        <ErrorBox error={error} />
        {isPending ? (
          <Working />
        ) : !letters.length ? (
          <Empty icon={Mail} title={list.length ? 'Aucun résultat' : 'Votre premier courrier'}>
            {list.length
              ? 'Modifiez votre recherche ou le filtre.'
              : 'Préparez vos courriers, relisez-les et suivez les réponses de vos correspondants.'}
          </Empty>
        ) : (
          letters.map((l) => (
            <button key={l.id} className="letter-row" onClick={() => open(l.id)}>
              <Avatar
                name={l.info.identity.split(' · ')[0]}
                color={people.get(l.patientId)?.number}
                portrait={people.get(l.patientId)?.portrait}
                size={41}
              />
              <span>
                <b>{l.info.subject}</b>
                <small>
                  {l.info.identity.split(' · ')[0]} · {l.info.recipient.split('\n')[0]}
                </small>
              </span>
              <time className={lateLetter(l, day) ? 'is-late' : ''}>
                {formatDay(l.info.date)}
                {l.status === 'delivered' && dueDay(l) && (
                  <small>Retour le {formatDay(dueDay(l))}</small>
                )}
              </time>
              <State item={l} />
              <ChevronRight size={16} />
            </button>
          ))
        )}
      </section>
      {draft ? (
        <LetterForm
          draft={draft}
          onClose={close}
          onSaved={(item) => {
            open(item.id)
            close()
          }}
        />
      ) : (
        selected &&
        (current ? (
          <LetterDetail
            key={current.id}
            letter={current}
            onClose={() => open(undefined)}
            edit={() => setDraft({ letter: current })}
          />
        ) : (
          <Modal title="Courrier au correspondant" icon={Mail} onClose={() => open(undefined)}>
            {detailError ? <ErrorBox error={detailError} /> : <Working />}
          </Modal>
        ))
      )}
      {batch && <LetterBatch items={ready} close={() => prepare(false)} />}
      {templates && <LetterTemplates onClose={() => show(false)} />}
    </>
  )
}
