import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Armchair,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookHeart,
  Boxes,
  CalendarDays,
  CalendarCheck,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  DoorOpen,
  Eye,
  EyeOff,
  FileClock,
  FolderSync,
  Image,
  MessagesSquare,
  Palette,
  Presentation,
  Route,
  ShoppingCart,
  Truck,
  UserPlus,
  UsersRound,
  Wallet,
} from 'lucide-react'
import { capitalize } from '../../shared/dates'
import { labInfo, supplyWarnings } from '../../shared/operations'
import { timeText, type Visit, type EventDraft } from '../../shared/planning'
import { ticketNumber } from '../../shared/reception'
import { patientName } from '../../shared/models'
import { ErrorBox, Working, Modal } from '../components/Controls'
import Pavilion, { type CabinetMap } from '../maquette/Pavilion'
import { arrival, type Choice } from '../maquette/places'
import { elapsedSince, delayThreshold } from '../lib/reception'
import { chairPlan } from '../lib/roomPlan'
import { useWorkspace } from './context'
import { useToday } from './usePlanning'
import { useInventory, useLab } from './useCabinet'
import { VisitDetails, VisitForm } from './Visits'
import { PatientPicker } from './PatientPicker'
import '../styles/practice-map.css'

const quantity = (n: number, singular: string, plural = singular + 's') =>
  n + ' ' + (n > 1 ? plural : singular)
const hour = (visit: Visit) => timeText(visit.minute)

type Pick = 'consultation' | 'images'
function ChooseFile({ type, close }: { type: Pick; close: () => void }) {
  const [id, pick] = useState<string | null>(null)
  const { patients } = useWorkspace()
  const selected = patients.find((p) => p.id === id && !p.archivedAt)
  const navigate = useNavigate()
  const consult = type === 'consultation'
  return (
    <Modal
      title={consult ? 'Préparer une consultation' : 'Consulter les images'}
      icon={consult ? Presentation : Image}
      onClose={close}
      footer={
        <>
          <button className="btn light" onClick={close}>
            Annuler
          </button>
          <button
            className="btn"
            disabled={!selected}
            onClick={() => {
              if (selected)
                navigate(
                  '/app/patients/' + selected.id + (consult ? '?vue=presentation' : '?onglet=documents'),
                )
            }}
          >
            Ouvrir le dossier <ArrowRight size={17} />
          </button>
        </>
      }
    >
      <p className="hint">
        Sélectionnez le dossier et vérifiez l’identité du patient avant de continuer.
      </p>
      <PatientPicker value={id} choose={pick} />
    </Modal>
  )
}

type Today = ReturnType<typeof useToday>
function Chairs({
  today,
  show,
  book,
}: {
  today: Today
  show: (v: Visit) => void
  book: (d: EventDraft) => void
}) {
  const { clinic } = useWorkspace()
  const [names, reveal] = useState(false)
  const [more, setMore] = useState<number[]>([])
  const [threshold] = useState(delayThreshold)
  useEffect(() => {
    if (!names) return
    const stop = window.setTimeout(() => reveal(false), 120000)
    return () => window.clearTimeout(stop)
  }, [names])
  const { stamp, people, visits, day } = today
  const layout = chairPlan(
    clinic.settings,
    visits,
    day,
    stamp.hour * 60 + stamp.minute,
    stamp.toMillis(),
  )
  useEffect(() => {
    function hide() {
      if (document.hidden) reveal(false)
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])
  useEffect(() => {
    reveal(false)
    setMore([])
  }, [day, clinic.id])
  const label = (v: Visit, withTime = false) => {
    const p = v.patientId && people.get(v.patientId)
    return names && p
      ? patientName(p)
      : v.ticket
        ? 'Ticket ' + ticketNumber(v.ticket)
        : withTime
          ? 'Passage de ' + hour(v)
          : 'Rendez-vous'
  }
  const elapsed = (date: string | null) => elapsedSince(stamp, date) + ' min'
  return (
    <section className="plan-chairs" aria-label="Suivi des fauteuils">
      <header>
        <div>
          <h2>Les fauteuils</h2>
          <p>
            {capitalize(stamp.toFormat('cccc d LLLL'))} · {stamp.toFormat('HH:mm')}
          </p>
        </div>
        <button
          className="btn light sm"
          title="Les noms sont remasqués après 2 minutes ou au changement d’onglet"
          aria-pressed={names}
          onClick={() => reveal(!names)}
        >
          {names ? <EyeOff size={16} /> : <Eye size={16} />}
          {names ? 'Masquer les noms' : 'Afficher les noms'}
        </button>
      </header>
      <div className="plan-grid">
        {layout.map(({ chair, active, blocked, open, waiting, expected }) => {
          const busy = active?.status === 'seated'
          const state = active ? (busy ? 'seated' : 'calling') : blocked ? 'closed' : 'ready'
          const patients = [...waiting, ...expected]
          const expanded = more.includes(chair)
          const pending = waiting.length + (active && !busy ? 1 : 0)
          const inService = chair <= clinic.settings.chairs
          const status = active
            ? busy
              ? 'En séance'
              : 'Appel en cours'
            : blocked
              ? 'Indisponible'
              : open
                ? 'Sans séance'
                : 'Hors horaires'
          return (
            <article className={'plan-chair panel ' + state} key={chair}>
              <div className="plan-chair-title">
                <span>
                  <Armchair size={20} />
                </span>
                <h3>Fauteuil {chair}</h3>
                <b>{status}</b>
              </div>
              {active ? (
                <button className="plan-focus" onClick={() => show(active)}>
                  <span>
                    <b>{label(active, true)}</b>
                    <small>
                      {busy ? 'Séance' : 'Arrivée'}
                      {(busy ? active.startedAt : active.arrivedAt)
                        ? ' depuis ' + elapsed(busy ? active.startedAt : active.arrivedAt)
                        : ''}
                    </small>
                  </span>
                  <ArrowUpRight size={19} />
                </button>
              ) : blocked ? (
                <button className="plan-focus" onClick={() => show(blocked)}>
                  <span>
                    <b>Plage réservée</b>
                    <small>
                      {hour(blocked)} – {timeText(blocked.minute + blocked.length)}
                    </small>
                  </span>
                  <FileClock size={19} />
                </button>
              ) : (
                <div className="plan-idle">
                  <Check size={17} />
                  Aucun patient installé
                </div>
              )}
              <div className="plan-passages">
                {patients.slice(0, expanded ? undefined : 3).map((v) => {
                  const waiting = v.status === 'waiting'
                  const late = waiting && elapsedSince(stamp, v.arrivedAt) >= threshold
                  return (
                    <button key={v.id} onClick={() => show(v)}>
                      <time>{hour(v)}</time> <b>{label(v)}</b>
                      <span className={waiting ? (late ? 'delayed' : 'arrived') : ''}>
                        {waiting
                          ? 'En attente' + (v.arrivedAt ? ' · ' + elapsed(v.arrivedAt) : '')
                          : v.status === 'confirmed'
                            ? 'Confirmé'
                            : 'Prévu'}
                      </span>
                      <ArrowUpRight size={14} />
                    </button>
                  )
                })}
                {!patients.length && <p>Aucun autre passage prévu.</p>}
              </div>
              {patients.length > 3 && (
                <button
                  className="plan-more"
                  aria-expanded={expanded}
                  onClick={() =>
                    setMore((x) => (expanded ? x.filter((n) => n !== chair) : x.concat(chair)))
                  }
                >
                  {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  {expanded
                    ? 'Réduire la liste'
                    : 'Voir ' + quantity(patients.length - 3, 'autre passage', 'autres passages')}
                </button>
              )}
              <div className="plan-jump">
                <Link to={'/app/accueil' + (inService ? '?fauteuil=' + chair : '')}>
                  {pending > 0 ? pending + ' en attente' : 'Salle d’attente'} <ArrowRight size={15} />
                </Link>
                {inService && (
                  <button
                    title={'Planifier un rendez-vous au fauteuil ' + chair}
                    aria-label={'Planifier un rendez-vous au fauteuil ' + chair}
                    onClick={() => book({ chair })}
                  >
                    <CalendarPlus size={16} />
                    Planifier
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>
      <p className="plan-notice">
        Le plan illustre les espaces du cabinet. Les passages suivent les fauteuils de votre planning.
        Ouvrir un rendez-vous révèle le nom du patient. Les noms affichés dans les files se masquent
        après deux minutes ou quand vous quittez l’onglet.
      </p>
    </section>
  )
}

export default function PracticeMap() {
  const { clinic, newPatient } = useWorkspace()
  const today = useToday()
  const { stamp, day, error, isPending, waiting, expected, seated, visits, list } = today
  const lab = useLab(),
    stock = useInventory()
  const [params, change] = useSearchParams()
  const [book, start] = useState<EventDraft>()
  const [patient, choose] = useState<Pick>()
  const [id, select] = useState<string>()
  const selected = id && visits.find((v) => v.id === id)
  const choice = arrival(params.toString())
  if (!params.has('heure')) choice.evening = stamp.hour >= 18 || stamp.hour < 7
  function update(v: Choice) {
    const next = new URLSearchParams()
    if (v.place !== 'plan') next.set('piece', v.place)
    next.set('heure', v.evening ? 'soir' : 'jour')
    change(next, { replace: true, preventScrollReset: true })
  }
  const show = (v: Visit) => select(v.id)
  const pro = clinic.role !== 'assistant'
  const cases = lab.orders.filter((o) => labInfo(o, visits, day).warning).length
  const lots = stock.data?.supplies.filter((s) => supplyWarnings(s, day).length).length ?? 0
  const attention = [cases && quantity(cases, 'commande'), lots && quantity(lots, 'lot')]
    .filter(Boolean)
    .join(' et ')
  const pending = lab.isPending || stock.isPending || isPending
  const fail = lab.error || stock.error || error
  const count = (value: string) => (error ? 'Indisponible' : isPending ? 'Chargement…' : value)
  const rooms: CabinetMap = {
    reception: {
      signal: count(quantity(list.length, 'rendez-vous', 'rendez-vous')),
      description: count(
        expected.length
          ? quantity(expected.length, 'passage reste à accueillir', 'passages restent à accueillir') +
              '. Le premier est prévu à ' +
              hour(expected[0]) +
              '.'
          : 'Aucune autre arrivée prévue aujourd’hui. Retrouvez le planning et les encaissements.',
      ),
      actions: [
        { label: 'Planifier un rendez-vous', icon: <CalendarPlus />, run: () => start({}) },
        { label: 'Créer un patient', icon: <UserPlus />, run: newPatient },
        { label: 'Agenda du jour', icon: <CalendarDays />, href: '/app/agenda?vue=jour&date=' + day },
        { label: 'Passages du jour', icon: <Route />, href: '/app/passages?date=' + day },
        { label: 'Accéder à la caisse', icon: <Wallet />, href: '/app/finances?vue=cash' },
      ],
    },
    attente: {
      signal: count(waiting.length + ' en attente'),
      description: count(
        waiting.length
          ? quantity(waiting.length, 'patient attend', 'patients attendent') +
              ' en salle. Ouvrez un passage pour vérifier le rendez-vous et installer le patient.'
          : 'Aucun patient en attente. Gérez les arrivées et les demandes des familles.',
      ),
      actions: [
        ...(waiting.length
          ? [{ label: 'Premier passage en attente', icon: <DoorOpen />, run: () => show(waiting[0]) }]
          : []),
        { label: 'Gérer les arrivées', icon: <Armchair />, href: '/app/accueil' },
        { label: 'Préparer un départ', icon: <CalendarCheck />, href: '/app/departs' },
        { label: 'Demandes des familles', icon: <MessagesSquare />, href: '/app/familles' },
        { label: 'Préparer les relances', icon: <FileClock />, href: '/app/taches?vue=reminders' },
      ],
    },
    soins: {
      signal: count(seated.length + ' en séance'),
      description: count(
        seated.length
          ? quantity(seated.length, 'séance en cours', 'séances en cours') +
              '. Retrouvez le détail par fauteuil sous la maquette.'
          : 'Aucune séance en cours. Consultez le programme de la journée ou préparez le prochain passage.',
      ),
      actions: [
        ...(pro
          ? [
              {
                label: 'Préparer une consultation',
                icon: <Presentation />,
                run: () => choose('consultation'),
              },
              { label: 'Consulter les images', icon: <Image />, run: () => choose('images') },
              { label: 'Palettes de séance', icon: <Palette />, href: '/app/familles?vue=couleurs' },
            ]
          : [{ label: 'Cahier de liaison', icon: <BookHeart />, href: '/app/liaison' }]),
        { label: 'Patients du jour', icon: <UsersRound />, href: '/app/patients?groupe=jour' },
        { label: 'Briefing d’équipe', icon: <ClipboardList />, href: '/app/briefing' },
      ],
    },
    laboratoire: {
      signal: fail ? 'À actualiser' : pending ? 'Chargement…' : cases + lots + ' à vérifier',
      description: fail
        ? 'Certaines données sont indisponibles.'
        : pending
          ? 'Chargement des commandes…'
          : cases + lots
            ? attention +
              ' à vérifier. Les délais de livraison et les seuils de stock sont pris en compte.'
            : 'Aucune commande ni aucun lot à vérifier. Retrouvez les envois et les achats.',
      actions: [
        { label: 'Commandes à vérifier', icon: <Truck />, href: '/app/laboratoire?vue=check' },
        { label: 'Stock à vérifier', icon: <Boxes />, href: '/app/stock?vue=low' },
        { label: 'Envois au laboratoire', icon: <Truck />, href: '/app/laboratoire?vue=send' },
        { label: 'Achats et livraisons', icon: <ShoppingCart />, href: '/app/stock?vue=orders' },
        ...(clinic.role === 'owner'
          ? [{ label: 'Reprendre des modèles', icon: <FolderSync />, href: '/app/reprise?vue=files' }]
          : []),
      ],
    },
  }
  return (
    <div className="practice-plan">
      <Link to="/app/aujourdhui" className="plan-back">
        <ArrowLeft size={16} />
        Aujourd’hui
      </Link>
      <ErrorBox error={fail} />
      <Pavilion choice={choice} onChange={update} cabinet={rooms} />
      {!error && (isPending ? <Working /> : <Chairs today={today} show={show} book={start} />)}
      {selected && <VisitDetails key={selected.id} item={selected} onClose={() => select(undefined)} />}
      {book && <VisitForm draft={book} onClose={() => start(undefined)} />}
      {patient && pro && <ChooseFile close={() => choose(undefined)} type={patient} />}
    </div>
  )
}
