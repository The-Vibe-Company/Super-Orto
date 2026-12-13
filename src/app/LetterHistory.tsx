import { useState, type FormEvent } from 'react'
import { CalendarClock, Check, Clock3, Download, FileText, MailCheck, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { at, formatDay, now, today } from '../../shared/dates'
import {
  letterUpdates,
  letterChannels,
  letterEventSchema,
  type Letter,
  type LetterEvent,
  type LetterEventInput,
} from '../../shared/letters'
import type { FileLibrary } from '../../shared/media'
import { ErrorBox, Modal } from '../components/Controls'
import { useAction, useResource, useWorkspace, useWrite } from './context'

type Kind = LetterEventInput['kind']
const titles = {
  answered: 'Noter la réponse',
  delivered: 'Marquer comme remis',
  followup: 'Consigner une relance',
}
const hints = {
  answered:
    'Consignez une réponse reçue par vos propres moyens. Elle mettra fin aux relances pour ce courrier.',
  delivered: 'Enregistrez une remise déjà effectuée. Cette action ne déclenche aucun envoi.',
  followup:
    'Notez le contact déjà effectué et fixez une nouvelle date de suivi. Le courrier d’origine reste inchangé.',
}

export function LogLetterEvent({
  letter: l,
  kind,
  close,
}: {
  letter: Letter
  kind: Kind
  close: () => void
}) {
  const write = useWrite()
  const { run, error, busy } = useAction()
  const [version] = useState(l.version)
  const [day, date] = useState(today)
  const [due, change] = useState(() => now().plus({ days: 7 }).toISODate()!)
  const { data, error: loadError } = useResource<FileLibrary>(
    '/patients/' + l.patientId + '/files',
    kind === 'answered',
  )
  const documents =
    data?.files.filter(
      (f) =>
        f.id !== l.copyId && ['Courrier', 'Compte rendu'].includes(f.category) && f.mime !== 'model/stl',
    ) ?? []
  const [attachment, pick] = useState<{ id: string; version: number } | null>(null)
  const current = documents.find((d) => d.id === attachment?.id && d.version === attachment.version)
  const stale = version !== l.version || (!!attachment && !current)
  const stop = () => {
    if (!busy) close()
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      if (stale) throw new Error('Une information a changé. Vérifiez le courrier et le document choisi.')
      const input = letterEventSchema.safeParse({
        kind,
        version,
        channel: form.get('channel'),
        memo: form.get('memo'),
        on: day,
        replyBy: kind === 'followup' ? due : '',
        document: attachment,
      })
      if (!input.success)
        throw new Error(input.error.issues[0]?.message || 'Vérifiez les dates et le contenu.')
      await write('/letters/' + l.id + '/events', 'POST', input.data)
      toast.success(
        {
          delivered: 'Remise enregistrée',
          answered: 'Réponse enregistrée',
          followup: 'Relance enregistrée',
        }[kind],
      )
      close()
    })
  }
  return (
    <Modal
      title={titles[kind]}
      icon={kind === 'followup' ? CalendarClock : kind === 'answered' ? MessageCircle : MailCheck}
      onClose={stop}
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={stop}>
            Annuler
          </button>
          <button className="btn" form="log-letter" disabled={busy || stale}>
            <Check size={16} />
            Confirmer
          </button>
        </>
      }
    >
      <form id="log-letter" onSubmit={submit} className="stack">
        <div className="letter-recorder">
          <b>{l.info.subject}</b>
          <p>
            {l.info.recipient.split('\n')[0]} · {formatDay(l.info.date)}
          </p>
        </div>
        <p className="hint">{hints[kind]}</p>
        <div className="form-grid">
          <label className="field">
            {kind === 'delivered'
              ? 'Date de remise'
              : kind === 'answered'
                ? 'Date de réponse'
                : 'Date de relance'}
            <input
              type="date"
              min={l.info.date}
              max={today()}
              value={day}
              onChange={(e) => date(e.target.value)}
              required
            />
          </label>
          <label className="field">
            Canal
            <select name="channel" defaultValue="Non précisé">
              {letterChannels
                .filter((c) => kind !== 'delivered' || c !== 'Téléphone')
                .map((c) => (
                  <option key={c}>{c}</option>
                ))}
            </select>
          </label>
        </div>
        <label className="field">
          Note interne (facultatif)
          <textarea
            name="memo"
            rows={3}
            maxLength={2000}
            placeholder={
              kind === 'answered' ? 'Résumé de la réponse…' : 'Précisions utiles au praticien…'
            }
          />
        </label>
        {kind === 'followup' && (
          <label className="field">
            Prochaine échéance
            <input
              type="date"
              value={due}
              min={day ? at(day).plus({ days: 1 }).toISODate()! : undefined}
              max="2100-12-31"
              required
              onChange={(e) => change(e.target.value)}
            />
          </label>
        )}
        {kind === 'answered' && (
          <>
            <label className="field">
              Joindre un document du dossier
              <select
                value={attachment?.id || ''}
                onChange={(e) => {
                  const f = documents.find((d) => d.id === e.target.value)
                  pick(f ? { id: f.id, version: f.version } : null)
                }}
              >
                <option value="">Aucun document</option>
                {documents.map((f) => (
                  <option key={f.id} value={f.id}>
                    {formatDay(f.date)} · {f.title}
                  </option>
                ))}
              </select>
            </label>
            <p className="hint">
              Les documents déjà classés en « Courrier » ou « Compte rendu » dans ce dossier peuvent être
              liés à la réponse.
            </p>
            <ErrorBox error={loadError} />
          </>
        )}
        <ErrorBox
          error={
            stale
              ? 'Le courrier ou le document a changé. Fermez cette fenêtre et revérifiez les informations.'
              : error
          }
        />
      </form>
    </Modal>
  )
}

export function LetterLog({ l }: { l: Letter }) {
  const { url } = useWorkspace()
  const { data: events = [], error } = useResource<LetterEvent[]>(
    '/letters/' + l.id + '/events',
    !!l.deliveredAt,
  )
  if (error) return <ErrorBox error={error} />
  if (!events.length) return null
  return (
    <section className="letter-log">
      <h3>Historique des échanges</h3>
      {events.map((e) => (
        <article key={e.id}>
          <span>
            {e.kind === 'followup' ? (
              <Clock3 size={16} />
            ) : e.kind === 'answered' ? (
              <MessageCircle size={16} />
            ) : (
              <MailCheck size={16} />
            )}
          </span>
          <div>
            <b>
              {letterUpdates[e.kind]} · {formatDay(e.on)}
              {e.channel !== 'Non précisé' ? ' · ' + e.channel : ''}
            </b>
            {e.memo && <p>{e.memo}</p>}
            {e.fileTitle &&
              (e.fileId ? (
                <a
                  className="link inline-icon"
                  download
                  href={'/api' + url + '/patients/' + l.patientId + '/files/' + e.fileId + '/original'}
                >
                  <FileText size={14} />
                  {e.fileTitle}
                  <Download size={14} />
                </a>
              ) : (
                <small>Document retiré du dossier · {e.fileTitle}</small>
              ))}
            {e.replyBy && <p>Échéance fixée au {formatDay(e.replyBy)}</p>}
            <small>
              Enregistré le {formatDay(e.createdAt, 'dd/LL/yyyy à HH:mm')} · {e.actor || 'Ancien membre'}
            </small>
          </div>
        </article>
      ))}
    </section>
  )
}
