import { FamilyQuestion } from './Questionnaire'
import { FamilyColour } from './FamilyColour'
import { ticketNumber } from '../../shared/reception'
import type { PublicOffer } from '../../shared/offers'
import { Confirm } from '../components/Controls'
import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FlaskConical,
  LogOut,
  MapPin,
  Phone,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { at, capitalize, formatDay, today } from '../../shared/dates'
import {
  familyActions,
  familyKey,
  stillFuture,
  preferenceLabels,
  requestStates,
  type FamilyAppointment,
  type FamilyKind,
  type FamilyView,
} from '../../shared/family'
import { timeText } from '../../shared/planning'
import { Brand } from '../components/Brand'
import { ErrorBox, Modal, Working } from '../components/Controls'
import { api } from '../lib/api'
import { calendarFile } from '../lib/calendarFile'
import { useAction } from '../app/context'
import '../styles/family-page.css'

type FamilyPatient = FamilyView['patients'][number]
type Contact = { person: FamilyPatient; kind: FamilyKind; visit?: FamilyAppointment }
function RequestForm({
  action,
  onSave,
  onClose,
}: {
  action: Contact
  onSave: (data: Record<string, unknown>) => Promise<void>
  onClose: () => void
}) {
  const { person, kind, visit } = action
  const { run, error, busy } = useAction()
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    void run(async () => {
      await onSave({
        ...data,
        ref: person.ref,
        kind,
        visitId: visit?.id || null,
        version: visit?.version || null,
      })
      onClose()
    })
  }
  return (
    <Modal
      title={
        kind === 'cancel'
          ? 'Demander l’annulation'
          : kind === 'move'
            ? 'Changer de date'
            : 'Demander un rappel'
      }
      icon={kind === 'call' ? PhoneCall : CalendarDays}
      onClose={onClose}
    >
      <form className="stack" onSubmit={send}>
        <p>
          <b>{person.alias}</b>
          {visit ? ' · ' + formatDay(visit.day) + ' à ' + timeText(visit.minute) : ''}
        </p>
        {kind !== 'cancel' && (
          <>
            <label className="field">
              {kind === 'move' ? 'Nouvelle date souhaitée' : 'Jour de rappel souhaité'} (facultatif)
              <input
                type="date"
                name="preferredDay"
                min={today()}
                max={at(today()).plus({ months: 6 }).toISODate()!}
              />
            </label>
            <label className="field">
              Moment de préférence
              <select name="preference">
                {Object.entries(preferenceLabels).map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <p className="hint">
          {kind === 'call'
            ? 'Le cabinet verra votre demande dans son espace. Cette démonstration ne déclenche aucun appel.'
            : 'Votre rendez-vous reste réservé jusqu’à la réponse du cabinet. Vous pourrez suivre votre demande ici.'}
        </p>
        <ErrorBox error={error} />
        <button className="btn" disabled={busy}>
          Envoyer ma demande <ChevronRight size={17} />
        </button>
      </form>
    </Modal>
  )
}
function NextVisit({
  visit: v,
  pending,
  request,
  confirm,
  arrive,
}: {
  visit: FamilyAppointment
  pending: boolean
  request: (type: 'move' | 'cancel') => void
  confirm: () => Promise<void>
  arrive: () => Promise<void>
}) {
  const { busy, run, error } = useAction()
  const confirmed = v.status === 'confirmed'
  const [present, setPresent] = useState(false)
  const future = stillFuture(v)
  if (v.status === 'waiting' && v.ticket)
    return (
      <article className={'family-number' + (v.calledTo ? ' called' : '')} aria-live="polite">
        <strong>{ticketNumber(v.ticket)}</strong>
        <div>
          <h3>{v.calledTo ? 'Rejoignez le fauteuil ' + v.calledTo : 'Votre arrivée est enregistrée'}</h3>
          <p>
            {v.calledTo
              ? 'L’équipe vous attend.'
              : 'Gardez votre numéro à portée de main. L’équipe vous appellera.'}
          </p>
        </div>
      </article>
    )
  return (
    <article
      className={'family-appointment' + (v.requested && !pending && future ? ' needs-confirmation' : '')}
    >
      {v.requested && !pending && future && !confirmed && (
        <p className="family-prompt">
          <Clock3 size={16} />
          Le cabinet vous invite à confirmer votre présence.
        </p>
      )}
      <div className="family-date">
        <div>
          <small>{formatDay(v.day, 'LLL')}</small>
          {formatDay(v.day, 'dd')}
        </div>
        <div>
          <h3>{capitalize(formatDay(v.day, 'cccc d LLLL yyyy'))}</h3>
          <p>
            <Clock3 size={15} />
            {timeText(v.minute)} – {timeText(v.minute + v.length)} · {v.length} min
          </p>
        </div>
        {confirmed && (
          <span>
            <CheckCircle2 size={16} />
            Confirmé
          </span>
        )}
      </div>
      <div className="button-row">
        {v.canArrive && !pending && (
          <button className="btn sm" onClick={() => setPresent(true)} disabled={busy}>
            Signaler mon arrivée
          </button>
        )}
        {present && (
          <Confirm
            title="Vous êtes au cabinet ?"
            label="Oui, je suis sur place"
            onClose={() => setPresent(false)}
            onConfirm={arrive}
          >
            Prévenez l’équipe uniquement lorsque vous êtes en salle d’attente. Vous recevrez un numéro
            pour ce rendez-vous.
          </Confirm>
        )}
        {!confirmed && !pending && future && (!v.canArrive || v.requested) && (
          <button className="btn sm" onClick={() => run(confirm)} disabled={busy}>
            <Check size={16} />
            Confirmer ma présence
          </button>
        )}
        {future && (
          <button className="btn light sm" onClick={() => calendarFile(v)}>
            <CalendarPlus size={16} />
            Ajouter au calendrier
          </button>
        )}
        {!pending && future && (
          <>
            <button className="family-text-action" disabled={busy} onClick={() => request('move')}>
              Déplacer
            </button>
            <button className="family-text-action" disabled={busy} onClick={() => request('cancel')}>
              Annuler
            </button>
          </>
        )}
      </div>
      {pending && (
        <p className="family-pending">
          Le cabinet doit répondre à votre demande. Votre réservation est maintenue.
        </p>
      )}
      <ErrorBox error={error} />
    </article>
  )
}
function FamilyOptions({
  offer,
  respond,
}: {
  offer: PublicOffer
  respond: (index: number | null) => Promise<void>
}) {
  const [picked, pick] = useState<number | null>()
  const choice = offer.choices.find((c) => c.index === picked)
  return (
    <section className="family-options">
      <h3>
        <CalendarPlus size={19} />
        Un nouveau rendez-vous
      </h3>
      {offer.choices.length ? (
        <p>
          Choisissez un horaire avant le {formatDay(offer.expiresAt, "d LLLL 'à' HH:mm")}. La
          disponibilité sera vérifiée à la confirmation.
        </p>
      ) : (
        <p>Les horaires proposés ne sont plus disponibles. Vous pouvez demander à être rappelé.</p>
      )}
      {offer.choices.map((c) => (
        <button key={c.index} className="option-time" onClick={() => pick(c.index)}>
          <span>
            {capitalize(formatDay(c.day, 'cccc d LLLL'))}
            <small>
              {timeText(c.minute)} – {timeText(c.minute + c.length)} · {c.length} min
            </small>
          </span>
          <ChevronRight size={17} />
        </button>
      ))}
      <button className="family-text-action" onClick={() => pick(null)}>
        Décliner la proposition
      </button>
      {picked !== undefined && (
        <Confirm
          title={picked === null ? 'Décliner ces horaires ?' : 'Réserver cet horaire ?'}
          label={picked === null ? 'Décliner' : 'Confirmer la réservation'}
          onClose={() => pick(undefined)}
          onConfirm={() => respond(picked)}
        >
          {picked === null
            ? 'Aucun rendez-vous ne sera ajouté.'
            : choice
              ? 'Le ' +
                formatDay(choice.day) +
                ' à ' +
                timeText(choice.minute) +
                '. Le rendez-vous sera immédiatement confirmé dans l’agenda du cabinet.'
              : 'Cet horaire vient de changer. Fermez la fenêtre pour revoir les possibilités.'}
        </Confirm>
      )}
    </section>
  )
}
function FamilyAgenda({ secret, leave }: { secret: string; leave: () => void }) {
  // The key stays in the component. It is never a URL parameter, a cache key or a persistent browser value.
  const [viewId] = useState(() => crypto.randomUUID())
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['family-view', viewId],
    queryFn: () => api<FamilyView>('/family/view', 'POST', { key: secret }),
    refetchInterval: (q) =>
      q.state.data?.patients.some((p) => p.visits.some((v) => v.status === 'waiting')) ? 5_000 : 30_000,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
  const [action, ask] = useState<Contact>()
  const [history, show] = useState(false)
  const { error: failure, run, busy } = useAction()
  async function send(path: string, body: Record<string, unknown>, message: string) {
    try {
      await api('/family/' + path, 'POST', { key: secret, ...body })
      toast.success(message)
    } finally {
      await refetch()
    }
  }
  if (error)
    return (
      <section className="family-closed">
        <ShieldCheck size={29} />
        <h1>Accès indisponible</h1>
        <ErrorBox error={error} />
        <button className="btn light" onClick={() => refetch()}>
          Actualiser
        </button>
      </section>
    )
  if (!data) return <Working label="Ouverture de votre agenda…" />
  const { clinic, patients } = data
  return (
    <>
      <section className="family-welcome">
        <div>
          <p>{clinic.name}</p>
          <h1>Vos rendez-vous</h1>
          <span>
            Horaires de Paris · Accès jusqu’au {formatDay(data.expiresAt, "d LLLL yyyy 'à' HH:mm")}
          </span>
        </div>
        <button
          className="family-refresh"
          aria-label="Actualiser l’agenda"
          title="Actualiser"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw size={18} className={isFetching ? 'spin' : ''} />
        </button>
      </section>
      {(clinic.address || clinic.phone) && (
        <div className="family-practical">
          {clinic.address && (
            <p>
              <MapPin size={17} />
              {clinic.address}
            </p>
          )}
          {clinic.phone && (
            <p>
              <Phone size={16} />
              {clinic.phone}
            </p>
          )}
        </div>
      )}
      <ErrorBox error={failure} />
      {patients.map((person) => {
        const pending = person.requests.filter((r) => r.state === 'pending')
        const requests = history
          ? person.requests
          : person.requests.filter((r, i) => i < 3 || r.state === 'pending')
        return (
          <section className="family-person" key={person.ref}>
            <div className="family-person-header">
              <h2>{person.alias}</h2>
              {!pending.some((r) => r.kind === 'call') && (
                <button className="link inline-icon" onClick={() => ask({ person, kind: 'call' })}>
                  <PhoneCall size={15} />
                  Être rappelé
                </button>
              )}
            </div>
            <div className="family-appointments">
              {data.forms
                ?.filter((q) => q.ref === person.ref)
                .map((q) => (
                  <FamilyQuestion form={q} key={q.id} secret={secret} refresh={refetch} />
                ))}
              {data.offers
                .filter((o) => o.ref === person.ref)
                .map((o) => (
                  <FamilyOptions
                    offer={o}
                    key={o.id}
                    respond={(index) =>
                      send(
                        'choose',
                        { id: o.id, index },
                        index === null ? 'Proposition déclinée' : 'Rendez-vous réservé',
                      )
                    }
                  />
                ))}
              {person.visits.length ? (
                person.visits.map((v) => (
                  <Fragment key={v.id}>
                    <NextVisit
                      visit={v}
                      pending={pending.some((r) => r.visitId === v.id)}
                      arrive={() => send('arrive', { id: v.id, version: v.version }, 'Arrivée signalée')}
                      confirm={() =>
                        send('confirm', { id: v.id, version: v.version }, 'Présence confirmée')
                      }
                      request={(kind) => ask({ person, visit: v, kind })}
                    />
                    {v.palette && (
                      <FamilyColour
                        key={v.palette.id + ':' + v.palette.version}
                        alias={person.alias}
                        secret={secret}
                        visit={v}
                        item={v.palette}
                        refresh={refetch}
                      />
                    )}
                  </Fragment>
                ))
              ) : (
                <p className="family-none">
                  <CalendarCheck size={19} />
                  Aucun rendez-vous à venir.
                </p>
              )}
              {requests.length > 0 && (
                <div className="family-answers">
                  <h3>Vos demandes</h3>
                  {requests.map((r) => (
                    <div key={r.id}>
                      <div>
                        <b>
                          {familyActions[r.kind]}
                          {r.day ? ' · ' + formatDay(r.day) + ' à ' + timeText(r.minute!) : ''}
                        </b>
                        <small>
                          {r.state === 'handled' && r.kind === 'cancel'
                            ? 'Rendez-vous annulé'
                            : r.state === 'handled' && r.kind === 'move'
                              ? 'Rendez-vous déplacé'
                              : requestStates[r.state]}{' '}
                          · {formatDay(r.answeredAt || r.createdAt, "dd/LL 'à' HH:mm")}
                        </small>
                      </div>
                      {r.state === 'pending' && (
                        <button
                          className="family-text-action"
                          disabled={busy}
                          onClick={() => run(() => send('withdraw', { id: r.id }, 'Demande retirée'))}
                        >
                          <X size={15} />
                          Retirer
                        </button>
                      )}
                    </div>
                  ))}
                  {person.requests.length > 3 && (
                    <button className="link" onClick={() => show(!history)}>
                      {history ? 'Voir moins' : 'Toutes les demandes'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        )
      })}
      <footer>
        <p>
          <FlaskConical size={16} />
          Démonstration · Familles fictives uniquement
        </p>
        <button className="link inline-icon" onClick={leave}>
          <LogOut size={15} />
          Fermer l’accès sur cet écran
        </button>
      </footer>
      {action && (
        <RequestForm
          action={action}
          onSave={(body) => send('request', body, 'Demande transmise au cabinet')}
          onClose={() => ask(undefined)}
        />
      )}
    </>
  )
}
export default function FamilyPage() {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const [secret, setSecret] = useState(() => familyKey.safeParse(hash.slice(1)).data || '')
  useEffect(() => {
    document.title = 'Espace famille · Super Orto'
    if (!hash) return
    setSecret(familyKey.safeParse(hash.slice(1)).data || '')
    navigate('/famille', { replace: true })
  }, [hash, navigate])
  return (
    <div className="family-page">
      <header>
        <Brand small />
        <span>
          <ShieldCheck size={15} />
          Espace famille
        </span>
      </header>
      <main>
        {secret ? (
          <FamilyAgenda key={secret} secret={secret} leave={() => setSecret('')} />
        ) : (
          <section className="family-closed">
            <CalendarCheck size={33} />
            <h1>Votre espace famille</h1>
            <p>
              Ouvrez le lien fourni par le cabinet ou scannez son QR code pour consulter vos rendez-vous.
            </p>
          </section>
        )}
      </main>
    </div>
  )
}
