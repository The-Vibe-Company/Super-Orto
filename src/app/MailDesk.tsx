import { ArrowRight, ArrowUpRight, CheckCheck, Clock3, FilePenLine, MailCheck } from 'lucide-react'
import { lateLetter, type LetterOverview } from '../../shared/letters'
import { today } from '../../shared/dates'

const steps = [
  { key: 'draft', label: 'Brouillons', text: 'À relire', Icon: FilePenLine },
  { key: 'ready', label: 'Validés', text: 'À remettre', Icon: MailCheck },
  { key: 'answered', label: 'Réponses', text: 'Reçues', Icon: CheckCheck },
] as const
export function MailDesk({
  list,
  filter,
  choose,
}: {
  list: LetterOverview[]
  filter: string
  choose: (value: string) => void
}) {
  const day = today()
  const due = list.filter((l) => lateLetter(l, day))
  const waiting = list.filter((l) => l.status === 'delivered' && (l.replyDue || l.info.replyBy))
  const action = due.length ? 'due' : waiting.length ? 'waiting' : ''
  function toggle(key: string) {
    choose(filter === key ? '' : key)
    document.getElementById('mail-list')?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <section className="mail-desk" aria-label="Suivi du courrier">
      <button
        className="mail-attention"
        aria-pressed={!!filter && filter === action}
        onClick={() => toggle(action)}
      >
        <span>
          <Clock3 size={15} />
          Suivi des retours
        </span>
        <strong>
          {due.length ? (
            <>
              {due.length} relance{due.length === 1 ? '' : 's'}
              <br />
              <em>à faire.</em>
            </>
          ) : (
            <>
              Tout est
              <br />
              <em>à jour.</em>
            </>
          )}
        </strong>
        <span>
          {filter && filter === action
            ? 'Voir tous les courriers'
            : action === 'due'
              ? 'Voir les relances'
              : action === 'waiting'
                ? 'Retours attendus'
                : 'Tous les courriers'}
          <ArrowRight size={15} />
        </span>
      </button>
      <div className="panel mail-piles">
        {steps.map(({ key, label, text, Icon }) => (
          <button key={key} className={key} aria-pressed={filter === key} onClick={() => toggle(key)}>
            <span>
              <Icon size={20} />
            </span>
            <ArrowUpRight size={16} />
            <strong>{list.filter((l) => l.status === key).length}</strong>
            <b>{label}</b>
            <small>{text}</small>
          </button>
        ))}
      </div>
    </section>
  )
}
