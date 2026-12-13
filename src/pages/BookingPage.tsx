import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  FlaskConical,
  MapPin,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  applicantSchema,
  bookingStates,
  slotText,
  type BookingReceipt,
  type PublicDesk,
  type SlotDisplay,
} from '../../shared/booking'
import { familyKey } from '../../shared/family'
import { finishes } from '../../shared/crystal'
import { atMinute, at, capitalize, formatDay, today } from '../../shared/dates'
import { timeText } from '../../shared/planning'
import { calendarFile } from '../lib/calendarFile'
import { api, ApiError, queries } from '../lib/api'
import { useAction } from '../app/context'
import { Brand, Mark } from '../components/Brand'
import { Confirm, ErrorBox, Working } from '../components/Controls'
import '../styles/booking-page.css'

function Frame({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.title = 'Premier rendez-vous · Super Orto'
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  return (
    <div className="book-page">
      <header>
        <Brand small />
        <span>
          <FlaskConical size={16} />
          Démonstration
        </span>
      </header>
      <main>{children}</main>
      <footer>Super Orto · Espace de démonstration · Données fictives uniquement</footer>
    </div>
  )
}
function ClinicCard({ desk, cover }: { desk: PublicDesk; cover: NonNullable<PublicDesk['cover']> }) {
  const decorated = cover !== 'accueil'
  return (
    <aside className="book-clinic">
      {decorated ? (
        <div className="book-cover">
          <img src={'/cartes/' + cover + '.webp'} alt="" />
          <div>
            <span>
              <Mark />
              Orthodontie
            </span>
            <h2
              data-name={desk.label.length > 42 ? 'long' : desk.label.length > 23 ? 'medium' : 'short'}
            >
              {desk.label}
            </h2>
          </div>
        </div>
      ) : (
        <img src="/accueil.webp" alt="" />
      )}
      <section>
        {!decorated && <h2>{desk.label}</h2>}
        {desk.place && (
          <div>
            <MapPin size={17} />
            {desk.place}
          </div>
        )}
        <div>
          <Clock3 size={17} />
          Premier bilan · {desk.length} min
        </div>
        {desk.introduction && <p>{desk.introduction}</p>}
      </section>
    </aside>
  )
}
type Moment = 'am' | 'late' | 'any'
type Filters = { picked: string; moment: Moment; weekday: 0 | 3 | 6 }
const wholeWeek: Filters = { picked: '', moment: 'any', weekday: 0 }
const blank = { firstName: '', lastName: '', birthDate: '', email: '', example: false }
const sample = {
  firstName: 'Cléo',
  lastName: 'Rivière',
  birthDate: '2012-02-13',
  email: 'cleo@example.com',
  example: true,
}
type FormFields = typeof blank

function SlotSelector({
  desk,
  onPick,
  onRefresh,
  pending,
  filters,
  update,
}: {
  desk: PublicDesk
  filters: Filters
  update: (filters: Filters) => void
  onPick: (s: SlotDisplay) => void
  onRefresh: () => void
  pending: boolean
}) {
  const { picked, weekday, moment } = filters
  const days = [...new Set(desk.slots.map((s) => s.day))]
  const numbers = new Map(days.map((day) => [day, at(day).weekday]))
  const filtered = desk.slots.filter(
    (s) =>
      (!weekday || numbers.get(s.day) === weekday) &&
      (moment === 'any' || (moment === 'am' ? s.minute < 720 : s.minute >= 960)),
  )
  const available = [...new Set(filtered.map((s) => s.day))]
  const select = (picked: string) => update({ ...filters, picked })
  const daysOfWeek = [...numbers.values()]
  const periods = [
    { id: 'am', name: 'Matin', present: desk.slots.some((s) => s.minute < 720) },
    { id: 'late', name: 'Dès 16 h', present: desk.slots.some((s) => s.minute >= 960) },
  ] as const
  const weekdays = [
    { day: 3, name: 'Mercredi' },
    { day: 6, name: 'Samedi' },
  ] as const
  const shortcuts = periods.filter((p) => p.present || moment === p.id)
  const focused = weekdays.filter((d) => daysOfWeek.includes(d.day) || weekday === d.day)
  const filtering = weekday !== 0 || moment !== 'any'
  const day = available.includes(picked) ? picked : available[0]
  const index = Math.max(0, available.indexOf(day))
  const count = 5
  const offset = Math.floor(index / count) * count
  const choices = available.slice(offset, offset + count)
  const slots = filtered.filter((s) => s.day === day)
  return (
    <>
      <div className="book-step">
        <span>01</span>Disponibilités
        <button
          type="button"
          className="icon-btn"
          disabled={pending}
          aria-label="Actualiser les disponibilités"
          onClick={onRefresh}
        >
          <RefreshCw size={17} className={pending ? 'spin' : ''} />
        </button>
      </div>
      <h2>Choisissez un horaire</h2>
      <p>Heure de Paris · Confirmation par le cabinet</p>
      {desk.slots.length > 0 && (shortcuts.length > 0 || focused.length > 0) && (
        <div className="book-filters" role="group" aria-label="Filtrer les disponibilités">
          {shortcuts.map(({ id, name }) => (
            <button
              type="button"
              key={id}
              aria-pressed={moment === id}
              onClick={() => update({ ...filters, moment: moment === id ? 'any' : id })}
            >
              {name}
            </button>
          ))}
          {focused.map(({ day: d, name }) => (
            <button
              type="button"
              key={d}
              aria-pressed={weekday === d}
              onClick={() => update({ ...filters, weekday: weekday === d ? 0 : d })}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {day
          ? filtered.length +
            (filtered.length > 1 ? ' horaires sur ' : ' horaire sur ') +
            available.length +
            (available.length > 1 ? ' jours. ' : ' jour. ') +
            formatDay(day, 'cccc d LLLL yyyy') +
            '.'
          : ''}
      </span>
      {!day ? (
        <div className="book-notice" role="status">
          {filtering && desk.slots.length ? (
            <>
              Aucun horaire ne correspond à ces préférences.
              <button className="link" onClick={() => update(wholeWeek)}>
                Voir tous les horaires
              </button>
            </>
          ) : (
            'Le cabinet ne propose pas de créneau en ligne pour le moment.'
          )}
        </div>
      ) : (
        <>
          <div className="book-month">
            <b>{capitalize(formatDay(day, 'LLLL yyyy'))}</b>
            <div>
              <button
                className="icon-btn"
                disabled={offset === 0}
                aria-label="Dates précédentes"
                onClick={() => select(available[offset - count])}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                className="icon-btn"
                disabled={offset + count >= available.length}
                aria-label="Dates suivantes"
                onClick={() => select(available[offset + count])}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
          <div className="book-days" role="group" aria-label="Dates disponibles">
            {choices.map((d) => (
              <button
                key={d}
                title={formatDay(d, 'cccc d LLLL yyyy')}
                aria-pressed={day === d}
                onClick={() => select(d)}
              >
                {capitalize(formatDay(d, 'ccc').replace('.', ''))}
                <b>{formatDay(d, 'd')}</b>
                <small>{formatDay(d, 'LLL')}</small>
                <span className="sr-only"> {formatDay(d, 'yyyy')}</span>
              </button>
            ))}
          </div>
          {(
            [
              ['Matin', Sunrise, 0, 720],
              ['Après-midi', Sun, 720, 1080],
              ['Soir', Moon, 1080, 1440],
            ] as const
          ).map(([time, Icon, a, b]) => {
            const list = slots.filter((s) => s.minute >= a && s.minute < b)
            if (!list.length) return null
            return (
              <div className="book-range" key={time}>
                <h3>
                  <Icon size={16} />
                  {time}
                </h3>
                <div>
                  {list.map((s) => (
                    <button type="button" key={s.minute} onClick={() => onPick(s)}>
                      {timeText(s.minute)}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </>
      )}
    </>
  )
}

function RequestSlot({
  draft,
  change,
  slot,
  back,
  slug,
  version,
}: {
  draft: FormFields
  change: (value: FormFields) => void
  slot: SlotDisplay
  back: () => void
  slug: string
  version: number
}) {
  const navigate = useNavigate()
  const { example } = draft
  const input = (key: Exclude<keyof FormFields, 'example'>) => ({
    value: draft[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      change({ ...draft, [key]: event.target.value }),
  })
  const { busy, run, error } = useAction()
  const [conflict, missing] = useState(false)
  async function send(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const f = Object.fromEntries(new FormData(ev.currentTarget))
    void run(async () => {
      const parsed = applicantSchema.safeParse(f)
      if (!parsed.success)
        throw new Error(parsed.error.issues[0]?.message || 'Vérifiez les coordonnées fictives.')
      try {
        const result = await api<{ key: string }>('/booking/open/' + slug, 'POST', {
          day: slot.day,
          minute: slot.minute,
          version,
          applicant: parsed.data,
          fictional: true,
        })
        navigate('/demande#' + result.key, { replace: true })
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) missing(true)
        throw e
      }
    })
  }
  return (
    <>
      <div className="book-step">
        <span>02</span>Coordonnées
        <button className="link" disabled={busy} onClick={back}>
          <ArrowLeft size={15} />
          Horaire
        </button>
      </div>
      <h2>Pour qui est la visite ?</h2>
      <div className="book-chosen">
        <CalendarCheck size={19} />
        {capitalize(slotText(slot))} · {slot.length} min
      </div>
      <form className="form-grid" onSubmit={send} key={String(example)}>
        <button
          className="link full book-autofill"
          type="button"
          onClick={() => change(example ? blank : sample)}
        >
          <Sparkles size={16} />
          {example ? 'Vider les champs' : 'Utiliser un exemple'}
        </button>
        <label className="field">
          Prénom fictif
          <input required name="firstName" autoComplete="off" maxLength={60} {...input('firstName')} />
        </label>
        <label className="field">
          Nom fictif
          <input required name="lastName" autoComplete="off" maxLength={60} {...input('lastName')} />
        </label>
        <label className="field full">
          Adresse fictive en @example.com
          <input
            type="email"
            required
            name="email"
            maxLength={85}
            placeholder="cleo@example.com"
            autoComplete="off"
            {...input('email')}
          />
        </label>
        <label className="field full">
          Date de naissance fictive (facultatif)
          <input type="date" min="1900-01-01" max={today()} name="birthDate" {...input('birthDate')} />
        </label>
        <label className="check-line full">
          <input type="checkbox" required />
          Je confirme avoir utilisé uniquement des données fictives. Aucun e-mail ne sera envoyé.
        </label>
        {!!error && (
          <div className="full">
            <ErrorBox error={error} />
          </div>
        )}
        {conflict ? (
          <button type="button" className="pill full" onClick={back}>
            Choisir un nouvel horaire
          </button>
        ) : (
          <button className="pill full" disabled={busy}>
            {busy ? 'Envoi…' : 'Envoyer ma demande'}
            <ArrowRight size={17} />
          </button>
        )}
      </form>
    </>
  )
}

function Booking({ slug }: { slug: string }) {
  const { search } = useLocation()
  const style = new URLSearchParams(search).get('matiere')
  // Kept only in this page's memory. Changing a time must not erase the
  // fictional application, nor carry over confirmation of the previous choice.
  const [filters, update] = useState(wholeWeek)
  const [draft, change] = useState(blank)
  const [chosen, pick] = useState<{ slot: SlotDisplay; version: number }>()
  const { isFetching, error, data, refetch } = useQuery({
    queryKey: ['booking', slug],
    queryFn: () => api<PublicDesk>('/booking/open/' + slug),
    retry: false,
    staleTime: 0,
  })
  useEffect(() => {
    if (chosen) document.getElementById('book-slot')?.scrollIntoView({ block: 'start' })
  }, [chosen])
  if (error)
    return (
      <div className="book-box book-message">
        <h2>Page indisponible</h2>
        <ErrorBox error={error} />
        <Link to="/" className="link">
          Retour à Super Orto
        </Link>
      </div>
    )
  if (!data) return <Working />
  const cover = finishes.find((name) => name === style) ?? data.cover ?? 'accueil'
  return (
    <>
      <h1>
        Premier <em>rendez-vous.</em>
      </h1>
      <div className="book-grid" data-cover={cover}>
        <ClinicCard desk={data} cover={cover} />
        <section id="book-slot" className="book-box">
          {chosen ? (
            <RequestSlot
              draft={draft}
              change={change}
              slot={chosen.slot}
              version={chosen.version}
              slug={slug}
              back={() => {
                pick(undefined)
                void refetch()
              }}
            />
          ) : (
            <SlotSelector
              filters={filters}
              update={update}
              desk={data}
              pending={isFetching}
              onRefresh={() => void refetch()}
              onPick={(s) => {
                update({ ...filters, picked: s.day })
                pick({ slot: s, version: data.version })
              }}
            />
          )}
        </section>
      </div>
    </>
  )
}

function Receipt({ secret }: { secret: string }) {
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['booking-receipt', secret],
    queryFn: () => api<BookingReceipt>('/booking/receipt', 'POST', { key: secret }),
    refetchInterval: 25_000,
    retry: false,
    gcTime: 0,
  })
  const [cancel, ask] = useState(false)
  const url = window.location.origin + '/demande#' + secret
  const [copied, mark] = useState(false)
  if (error)
    return (
      <div className="book-box book-message">
        <ErrorBox error={error} />
      </div>
    )
  if (!data) return <Working />
  const pending = data.state === 'pending'
  const approved = data.state === 'approved'
  const expired = atMinute(data.day, data.minute) <= at(new Date().toISOString())
  return (
    <section className="book-box book-message">
      <div className="book-step">
        <span>
          <Check size={15} />
        </span>
        {data.label}
        <button
          className="icon-btn"
          aria-label="Vérifier la réponse"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          <RefreshCw size={17} className={isFetching ? 'spin' : ''} />
        </button>
      </div>
      <h1>
        {pending ? 'Demande envoyée.' : approved ? 'Visite confirmée.' : bookingStates[data.state] + '.'}
      </h1>
      <div className="book-chosen">
        <CalendarCheck size={19} />
        {capitalize(slotText(data))} · {data.length} min
      </div>
      {data.place && <p>{data.place}</p>}
      {pending || approved ? (
        <>
          <p>
            {pending
              ? 'Le cabinet doit encore valider le créneau. Conservez votre lien personnel pour suivre sa réponse.'
              : 'Le cabinet a confirmé cette date. Votre lien permet de vérifier tout changement d’horaire.'}
          </p>
          <label className="field">
            Mon lien de suivi
            <input value={url} readOnly onFocus={(e) => e.target.select()} />
          </label>
          <div className="button-row">
            <button
              className="btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  mark(true)
                } catch {
                  toast.info('Sélectionnez le lien pour le copier manuellement.')
                }
              }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? 'Lien copié' : 'Copier mon lien'}
            </button>
            {approved && !expired && (
              <button className="btn light" onClick={() => calendarFile(data)}>
                <CalendarPlus size={16} />
                Ajouter à l’agenda
              </button>
            )}
            {pending && (
              <button className="btn light" onClick={() => ask(true)}>
                <X size={15} />
                Retirer ma demande
              </button>
            )}
          </div>
          <p className="book-private">
            <ShieldCheck size={16} />
            Seule la personne qui détient ce lien peut consulter le suivi. Aucune notification par
            e-mail.
          </p>
        </>
      ) : (
        <p>
          Ce créneau n’est plus réservé. Pour une nouvelle demande, utilisez le lien fourni par le
          cabinet.
        </p>
      )}
      {cancel && pending && (
        <Confirm
          title="Retirer la demande ?"
          label="Retirer"
          onClose={() => ask(false)}
          onConfirm={async () => {
            await api('/booking/withdraw', 'POST', { key: secret })
            await refetch()
          }}
        >
          Le cabinet ne pourra plus valider cette demande.
        </Confirm>
      )}
    </section>
  )
}
export function BookingStatus() {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const [secret, set] = useState(() => familyKey.safeParse(hash.slice(1)).data || '')
  useEffect(() => {
    if (!hash) return
    const key = familyKey.safeParse(hash.slice(1)).data || ''
    set(key)
    if (key) void queries.invalidateQueries({ queryKey: ['booking-receipt', key] })
    navigate('/demande', { replace: true })
  }, [hash, navigate])
  return (
    <Frame>
      {secret ? (
        <Receipt secret={secret} />
      ) : (
        <div className="book-box book-message">
          <h2>Suivi de votre demande</h2>
          <p>
            Ouvrez le lien personnel affiché après votre demande pour consulter la réponse du cabinet.
          </p>
        </div>
      )}
    </Frame>
  )
}
export default function BookingPage() {
  const { slug = '' } = useParams()
  return (
    <Frame>
      <Booking key={slug} slug={slug} />
    </Frame>
  )
}
