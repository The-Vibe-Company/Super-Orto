import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarPlus,
  Check,
  ChevronRight,
  Clock3,
  History,
  NotebookPen,
  Phone,
  PhoneCall,
  RotateCcw,
  Search,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  claimMinutes,
  outcomes,
  targets,
  type CallTarget,
  type CallClaim,
  type CallEvent,
  type Outcome,
} from '../../shared/calls'
import { dateLabel, formatDay, now, today } from '../../shared/dates'
import { matchesPatient, patientName, reference, type PatientSummary } from '../../shared/models'
import { recalls, type Recall } from '../../shared/planning'
import { Avatar, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { useNow, useVisits } from './usePlanning'
import { VisitForm } from './Visits'
import '../styles/calls.css'

const endpoint = (id: string) => '/patients/' + id + '/calls'

function useOwners() {
  const { identity, clinic } = useWorkspace()
  const { data = [], error, isPending } = useLiveResource<CallClaim[]>('/calls/active', 15_000)
  const stamp = useNow().toMillis()
  const claims = new Map(
    data.filter((item) => Date.parse(item.expiresAt) > stamp).map((item) => [item.patientId, item]),
  )
  function ownership(id: string) {
    const claim = claims.get(id)
    const mine = !!claim && claim.userId === identity.user.id
    const other = claim && !mine
    const name = mine
      ? 'Vous'
      : (clinic.members.find((m) => m.id === claim?.userId)?.name ?? 'Un collègue')
    return { claim, mine, other, name }
  }
  return { ownership, error, isPending }
}
function Timeline({ entries }: { entries: CallEvent[] }) {
  return (
    <div className="calls-log">
      {entries.length === 0 ? (
        <p className="hint">Aucun échange enregistré dans le journal.</p>
      ) : (
        entries.map((e) => (
          <article key={e.id}>
            <i>{e.outcome === 'resume' ? <RotateCcw size={15} /> : <Phone size={15} />}</i>
            <div>
              <strong>{outcomes[e.outcome]}</strong>
              <small>
                {targets[e.target]} · {formatDay(e.createdAt, 'dd LLL yyyy à HH:mm')} ·{' '}
                {e.author ?? 'Compte supprimé'}
              </small>
              {!!e.resumeOn && <p>Relance prévue le {formatDay(e.resumeOn)}</p>}
              {!!e.memo && <p>{e.memo}</p>}
            </div>
          </article>
        ))
      )}
    </div>
  )
}

function Notebook({
  initial,
  onClose,
  canSnooze,
}: {
  initial: PatientSummary
  onClose: () => void
  canSnooze: boolean
}) {
  const { people } = useVisits()
  const p = people.get(initial.id) ?? initial
  const url = endpoint(p.id)
  const { data: events = [], error: readError, isPending } = useLiveResource<CallEvent[]>(url)
  const { ownership, error: claimError, isPending: pendingClaims } = useOwners()
  const { claim, mine, other, name } = ownership(p.id)
  const [previous] = useState(initial.lastCall?.id ?? null)
  const [target, select] = useState<CallTarget>(p.guardianPhone ? 'guardian' : 'patient')
  const [outcome, setOutcome] = useState<Outcome>('reached')
  const [pause, postpone] = useState(false)
  const [date, onDate] = useState(now().plus({ days: 1 }).toISODate()!)
  const [memo, note] = useState('')
  const write = useWrite()
  const { busy, run, error } = useAction()
  const changed =
    !isPending && ((p.lastCall?.id ?? null) !== previous || (events[0]?.id ?? null) !== previous)
  const editing = mine && !changed && !p.archivedAt
  const resuming = !!p.lastCall?.resumeOn && p.lastCall.resumeOn > today() && canSnooze
  const chooseDate = canSnooze && (pause || outcome === 'callback')
  useEffect(() => {
    if (!canSnooze && outcome === 'callback') setOutcome('reached')
  }, [canSnooze, outcome])
  function take() {
    void run(async () => {
      await write(url + '/claim', 'PUT', { previous })
    })
  }
  function release() {
    void run(async () => {
      await write(url + '/claim', 'DELETE')
      onClose()
      toast.success('Rappel rendu à l’équipe')
    })
  }
  function save(e: FormEvent) {
    e.preventDefault()
    void run(async () => {
      await write(url, 'POST', { previous, outcome, target, memo, resumeOn: chooseDate ? date : null })
      toast.success(chooseDate ? 'Relance prévue le ' + formatDay(date) : 'Échange ajouté au journal')
      onClose()
    })
  }
  function resume() {
    void run(async () => {
      await write(url, 'POST', { previous, outcome: 'resume', target: 'none', memo: '', resumeOn: null })
      toast.success('Dossier replacé dans les rappels')
      onClose()
    })
  }
  const numbers = [
    { id: 'patient' as const, label: patientName(p), value: p.phone },
    { id: 'guardian' as const, label: p.guardianName || 'Responsable', value: p.guardianPhone },
  ].filter((item) => item.value)
  return (
    <Modal
      title="Journal d’appels"
      icon={PhoneCall}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          {mine ? (
            <button className="btn light" type="button" disabled={busy} onClick={release}>
              Libérer
            </button>
          ) : (
            <button className="btn light" type="button" onClick={onClose}>
              Fermer
            </button>
          )}
          {editing && !isPending ? (
            <button
              className="btn"
              type="submit"
              form="call-event"
              disabled={busy || !!readError || !!claimError}
            >
              <Check size={16} />
              Enregistrer l’appel
            </button>
          ) : (
            !p.archivedAt &&
            !other &&
            !changed &&
            !isPending &&
            !pendingClaims && (
              <button
                className="btn"
                type="button"
                disabled={busy || !!claimError || !!readError}
                onClick={take}
              >
                <PhoneCall size={16} />
                Prendre en charge
              </button>
            )
          )}
        </>
      }
    >
      <div className="call-logbook stack">
        <Link className="person" onClick={onClose} to={'/app/patients/' + p.id}>
          <Avatar name={patientName(p)} size={45} color={p.number} portrait={p.portrait} />
          <span>
            <b>{patientName(p)}</b>
            <small>{reference(p.number)}</small>
          </span>
          <ChevronRight size={17} />
        </Link>
        <ErrorBox error={error || claimError || readError} />
        {changed ? (
          <div className="warning-line">Un échange a été ajouté. Rouvrez ce journal pour continuer.</div>
        ) : (
          !p.archivedAt &&
          (claim ? (
            <div className="call-claim">
              <Clock3 size={16} />
              {name} · en charge jusqu’à {formatDay(claim.expiresAt, 'HH:mm')}
            </div>
          ) : (
            <p className="hint">
              Prenez en charge ce contact pendant {claimMinutes} minutes. L’équipe verra qui s’en occupe.
              Aucun appel automatique.
            </p>
          ))
        )}
        {!changed && resuming && !other && (
          <div className="call-scheduled">
            <span>Reporté au {formatDay(p.lastCall!.resumeOn!)}</span>
            <button type="button" className="link inline-icon" disabled={busy} onClick={resume}>
              <RotateCcw size={14} />
              Réactiver le rappel
            </button>
          </div>
        )}
        {editing && !isPending && (
          <>
            {numbers.length ? (
              <div className="call-numbers">
                {numbers.map((n) => (
                  <a key={n.id} href={'tel:' + n.value} onClick={() => select(n.id)}>
                    <Phone size={16} />
                    <span>
                      <small>{n.label}</small>
                      <b>{n.value}</b>
                    </span>
                  </a>
                ))}
              </div>
            ) : (
              <p className="hint">Aucun numéro enregistré sur ce dossier.</p>
            )}
            <form className="form-grid" onSubmit={save} id="call-event">
              <label className="field">
                Interlocuteur
                <select value={target} onChange={(e) => select(e.target.value as CallTarget)}>
                  {(['patient', 'guardian', 'other'] as const).map((key) => (
                    <option key={key} value={key}>
                      {targets[key]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Résultat de l’appel
                <select value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)}>
                  {(Object.keys(outcomes) as Outcome[])
                    .filter((key) => key !== 'resume' && (key !== 'callback' || canSnooze))
                    .map((key) => (
                      <option key={key} value={key}>
                        {outcomes[key]}
                      </option>
                    ))}
                </select>
              </label>
              <label className="field full">
                Note pour l’équipe
                <textarea
                  rows={2}
                  maxLength={600}
                  value={memo}
                  onChange={(e) => note(e.target.value)}
                  placeholder="Ex. Disponible après 17 h le mardi"
                />
              </label>
              {canSnooze && (
                <label className="check-line full">
                  <input
                    type="checkbox"
                    checked={chooseDate}
                    onChange={(e) => postpone(e.target.checked)}
                    disabled={outcome === 'callback'}
                  />
                  Reporter la relance
                </label>
              )}
              {chooseDate && (
                <div className="full call-defer">
                  <label className="field">
                    Date de rappel
                    <input
                      type="date"
                      value={date}
                      min={now().plus({ days: 1 }).toISODate()!}
                      max={now().plus({ years: 1 }).toISODate()!}
                      onChange={(e) => onDate(e.target.value)}
                      required
                    />
                  </label>
                  <div className="button-row">
                    {[1, 3, 7, 30].map((n) => (
                      <button
                        type="button"
                        key={n}
                        className="btn light sm"
                        onClick={() => onDate(now().plus({ days: n }).toISODate()!)}
                      >
                        {n === 1 ? 'Demain' : '+ ' + n + ' j'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {canSnooze && !chooseDate && (
                <p className="hint full">
                  Sans report, le dossier reste à rappeler tant qu’aucun rendez-vous n’est prévu.
                </p>
              )}
            </form>
          </>
        )}
        <div>
          <h3 className="inline-icon">
            <History size={17} />
            Historique
          </h3>
          {isPending ? <Working /> : <Timeline entries={events} />}
        </div>
      </div>
    </Modal>
  )
}

export function PatientCalls({ id }: { id: string }) {
  const { people, visits } = useVisits()
  const [open, show] = useState(false)
  const p = people.get(id)
  if (!p) return null
  const eligible =
    open && [false, true].some((paused) => recalls([p], visits, today(), undefined, paused).length > 0)
  return (
    <>
      <button
        className="btn light sm patient-calls"
        aria-label="Journal d’appels"
        onClick={() => show(true)}
      >
        <PhoneCall size={15} />
        Journal d’appels{p.lastCall && <span>· {dateLabel(p.lastCall.createdAt)}</span>}
      </button>
      {open && <Notebook initial={p} canSnooze={eligible} onClose={() => show(false)} />}
    </>
  )
}

export function CallDesk({ due, paused }: { due: Recall[]; paused: Recall[] }) {
  const [search, find] = useState('')
  const [folder, choose] = useState<'due' | 'paused' | 'mine'>('due')
  const { ownership, error: problem, isPending } = useOwners()
  const [log, open] = useState<PatientSummary>()
  const [booking, book] = useState<PatientSummary>()
  const write = useWrite()
  const { run, busy, error } = useAction()
  const ordered = paused
    .slice()
    .sort((a, b) => a.patient.lastCall!.resumeOn!.localeCompare(b.patient.lastCall!.resumeOn!))
  const mine = [...due, ...paused].filter(({ patient }) => ownership(patient.id).mine)
  const selected = folder === 'due' ? due : folder === 'paused' ? ordered : mine
  const list = selected.filter(({ patient }) => matchesPatient(patient, search))
  function start(p: PatientSummary) {
    void run(async () => {
      if (!ownership(p.id).mine)
        await write(endpoint(p.id) + '/claim', 'PUT', { previous: p.lastCall?.id ?? null })
      open(p)
    })
  }
  return (
    <>
      <div className="call-tools">
        <div>
          {(
            [
              ['due', 'À traiter', due.length],
              ['paused', 'Reportés', paused.length],
              ['mine', 'En charge', mine.length],
            ] as const
          ).map(([id, label, n]) => (
            <button key={id} type="button" aria-pressed={folder === id} onClick={() => choose(id)}>
              {label} <small>{n}</small>
            </button>
          ))}
        </div>
        <div className="search-field">
          <Search size={16} />
          <input
            aria-label="Filtrer les rappels"
            type="search"
            placeholder="Nom, dossier ou téléphone…"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        </div>
      </div>
      <p className="hint">
        Les rendez-vous manqués, les contrôles à prévoir et les suivis sans prochain rendez-vous
        alimentent cette liste. Planifier la prochaine séance en retire le dossier.
      </p>
      <ErrorBox error={error || problem} />
      {isPending ? (
        <Working />
      ) : list.length ? (
        <div className="call-list">
          {list.map(({ patient: p, reason, day }) => {
            const { mine, other, claim, name } = ownership(p.id)
            const last = p.lastCall
            return (
              <article key={p.id} className="call-item">
                <Link to={'/app/patients/' + p.id} className="person">
                  <Avatar name={patientName(p)} size={42} portrait={p.portrait} color={p.number} />
                  <div>
                    <b>{patientName(p)}</b>
                    <small>
                      {reason} · {formatDay(day, 'dd LLL')}
                    </small>
                  </div>
                </Link>
                <div>
                  {claim ? (
                    <strong className="call-working">
                      {name} · jusqu’à {formatDay(claim.expiresAt, 'HH:mm')}
                    </strong>
                  ) : last?.resumeOn && last.resumeOn > today() ? (
                    <strong className="call-later">
                      <Clock3 size={13} />
                      Rappel le {formatDay(last.resumeOn, 'd LLL')}
                    </strong>
                  ) : (
                    <strong>{p.guardianPhone || p.phone || 'Sans numéro'}</strong>
                  )}
                  <small>
                    {last
                      ? outcomes[last.outcome] + ' · ' + dateLabel(last.createdAt)
                      : p.guardianPhone
                        ? p.guardianName || 'Responsable'
                        : 'Patient'}
                  </small>
                </div>
                <div className="button-row">
                  <button
                    className="icon-btn"
                    type="button"
                    title="Journal d’appels"
                    aria-label={'Journal d’appels de ' + patientName(p)}
                    onClick={() => open(p)}
                  >
                    <History size={17} />
                  </button>
                  <button
                    className="btn light sm"
                    onClick={() => book(p)}
                    aria-label={'Planifier pour ' + patientName(p)}
                  >
                    <CalendarPlus size={16} />
                    Planifier
                  </button>
                  <button
                    className="btn sm"
                    type="button"
                    disabled={busy || other || !!problem}
                    onClick={() => start(p)}
                  >
                    {mine ? <NotebookPen size={15} /> : <PhoneCall size={15} />}
                    {other ? 'En cours' : mine ? 'Reprendre' : 'Prendre'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <Empty
          icon={PhoneCall}
          title={
            search
              ? 'Aucun rappel trouvé'
              : folder === 'paused'
                ? 'Aucune relance reportée'
                : folder === 'mine'
                  ? 'Aucun rappel en charge'
                  : 'Aucune relance à prévoir'
          }
        />
      )}
      {log && (
        <Notebook
          initial={log}
          canSnooze={
            due.some((r) => r.patient.id === log.id) || paused.some((r) => r.patient.id === log.id)
          }
          onClose={() => open(undefined)}
        />
      )}
      {booking && (
        <VisitForm draft={{ patientId: booking.id, kind: 'Contrôle' }} onClose={() => book(undefined)} />
      )}
    </>
  )
}

export function CallBanner({ due, paused }: { due: Recall[]; paused: Recall[] }) {
  return (
    <section className="panel call-home">
      <div>
        <i className="glass-icon glass-3" aria-hidden="true" />
        <div>
          <h2>
            {due.length
              ? due.length + ' ' + (due.length > 1 ? 'patients' : 'patient') + ' à rappeler'
              : 'Rappels à jour'}
          </h2>
          <p>
            {paused.length ? paused.length + ' reporté' + (paused.length > 1 ? 's' : '') + ' · ' : ''}
            Prenez un rappel pour prévenir vos collègues.
          </p>
        </div>
      </div>
      <div className="faces" aria-hidden="true">
        {due.slice(0, 5).map(({ patient: p }) => (
          <Avatar key={p.id} name={patientName(p)} size={40} color={p.number} portrait={p.portrait} />
        ))}
      </div>
    </section>
  )
}
