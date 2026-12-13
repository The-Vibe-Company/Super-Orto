import { useState, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ArrowUpRight,
  CalendarDays,
  CalendarRange,
  UsersRound,
  ArrowLeft,
  Check,
  Clock3,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react'
import { clinicSettingsSchema, patientName, reference, roles, type Member } from '../../shared/models'
import { formatDay, today } from '../../shared/dates'
import {
  displacedBy,
  regularWeek,
  type Week,
  staffHoursSchema,
  findSchedule,
  replaceSchedule,
  type Absence,
  intersection,
  openMinutes,
} from '../../shared/hours'
import { inOpeningHours, timeText, type Visit } from '../../shared/planning'
import { Avatar, ErrorBox, Working } from '../components/Controls'
import { useWorkspace, useAction, useWrite } from './context'
import { useVisits } from './usePlanning'
import { Workweek, weekError } from './Workweek'
import { AbsenceList, Roster, teamUrl } from './Presence'
import { hours } from '../../shared/insights'
import '../styles/hours.css'
import '../styles/presence.css'

export function OutsideHours({ items, changed = false }: { items: Visit[]; changed?: boolean }) {
  const { patients } = useWorkspace()
  const byId = new Map(patients.map((p) => [p.id, p]))
  const [limit, more] = useState(6)
  if (!items.length) return null
  return (
    <div className="hours-outside">
      <h3>
        <TriangleAlert size={18} />
        {items.length} rendez-vous {changed && (items.length === 1 ? 'passerait ' : 'passeraient ')}hors
        horaires
      </h3>
      <p>
        {changed
          ? 'Les horaires proposés ne couvrent plus les rendez-vous ci-dessous. Ils resteront dans l’agenda sans modification.'
          : 'Les rendez-vous ci-dessous ont été conservés à une heure exceptionnelle. Vous pouvez les revoir depuis l’agenda.'}
      </p>
      <div>
        {items.slice(0, limit).map((v) => {
          const p = v.patientId && byId.get(v.patientId)
          return (
            <Link
              key={v.id}
              to={'/app/agenda?date=' + v.day + '&vue=jour'}
              target="_blank"
              rel="noopener"
            >
              <b>
                {formatDay(v.day)} · {timeText(v.minute)}
              </b>
              <span>{p ? patientName(p) + ' · ' + reference(p.number) : v.kind}</span>
              <ArrowUpRight size={15} />
            </Link>
          )
        })}
      </div>
      {items.length > limit && (
        <button className="link" onClick={() => more(limit + 20)}>
          Afficher la suite
        </button>
      )}
    </div>
  )
}

export default function OfficeHours() {
  const { clinic } = useWorkspace()
  const [params] = useSearchParams()
  const team = params.get('vue') === 'equipe'
  const member = team ? clinic.members.find((m) => m.id === params.get('membre')) : undefined
  return (
    <>
      <div className="page-title">
        <div>
          {member && (
            <Link className="link inline-icon presence-back" to={teamUrl}>
              <ArrowLeft size={15} />
              Toute l’équipe
            </Link>
          )}
          <h1>
            {member ? 'Horaires individuels' : team ? 'Présences de l’équipe' : 'Horaires du cabinet'}
          </h1>
          <p>{team ? 'Présences et absences' : 'Semaine type'} · Heure de Paris</p>
        </div>
        <div className="button-row">
          {team ? (
            <Link to="/app/horaires" className="btn light">
              <CalendarRange size={16} />
              Horaires du cabinet
            </Link>
          ) : (
            <>
              <Link to="/app/parametres?onglet=cabinet" className="btn light">
                <CalendarRange size={16} />
                Mon cabinet
              </Link>
              <Link to={teamUrl} className="btn light">
                <UsersRound size={16} />
                Présences de l’équipe
              </Link>
            </>
          )}
          <Link to="/app/agenda" className="btn light">
            <CalendarDays size={16} />
            Agenda
          </Link>
        </div>
      </div>
      {team && !member ? <Roster /> : <HoursEditor key={member?.id ?? 'office'} member={member} />}
    </>
  )
}

function HoursEditor({ member }: { member?: Member }) {
  const { clinic } = useWorkspace()
  const { visits, isPending, error } = useVisits()
  const write = useWrite()
  const action = useAction()
  const owner = clinic.role === 'owner'
  const { settings } = clinic
  const personal = findSchedule(settings, member?.id)
  const office = settings.week ?? regularWeek(settings)
  const current = personal?.week ?? office
  const [version, capture] = useState(clinic.version)
  const [week, edit] = useState<Week>(current)
  const [custom, personalize] = useState(!!personal?.week)
  const [absences, record] = useState<Absence[]>(personal?.absences ?? [])
  const [accepted, approve] = useState('')
  const [revision, reset] = useState(0)
  const own = !!member
  const edited = !owner ? current : own && !custom ? office : week
  const dirty =
    owner &&
    (JSON.stringify(current) !== JSON.stringify(edited) ||
      !!personal?.week !== custom ||
      JSON.stringify(personal?.absences ?? []) !== JSON.stringify(absences))
  const stale = owner && version !== clinic.version && !action.busy
  const schedule = { week: custom ? edited : null, absences }
  const parsed = staffHoursSchema.safeParse(schedule)
  const warning = weekError(edited) || (member && !parsed.success ? parsed.error.issues[0]?.message : '')
  const core = clinicSettingsSchema.safeParse({ ...settings, week: edited })
  const next = member
    ? replaceSchedule(settings, { userId: member.id, ...schedule })
    : core.success
      ? { ...core.data, staff: settings.staff }
      : null
  const effective = edited.reduce((sum, d, i) => sum + openMinutes(intersection(d, office[i])), 0)
  const clipped = custom && !warning && effective !== edited.reduce((sum, d) => sum + openMinutes(d), 0)
  const info = useRef<HTMLDivElement>(null)
  const day = today()
  const affected = dirty && next && !warning ? displacedBy(visits, settings, next, day) : []
  const previous = visits.filter(
    (v) =>
      (!member || v.practitionerId === member.id) &&
      v.patientId &&
      v.day >= day &&
      ['scheduled', 'confirmed', 'waiting', 'seated'].includes(v.status) &&
      !inOpeningHours(v, settings),
  )
  const preserve = affected.map(({ id, version }) => ({ id, version }))
  const signature = JSON.stringify(preserve)
  const disabled =
    action.busy ||
    !!error ||
    isPending ||
    !!warning ||
    stale ||
    !dirty ||
    !next ||
    (!!affected.length && accepted !== signature)
  function change(value: Week) {
    edit(value)
    approve('')
    action.setError('')
  }
  function revert() {
    record(personal?.absences ?? [])
    personalize(!!personal?.week)
    change(current)
    capture(clinic.version)
    reset(revision + 1)
  }
  function save() {
    if (disabled || !next) return
    void action.run(async () => {
      if (member)
        await write('/work-schedules', 'PUT', { version, userId: member.id, schedule, preserve })
      else if (core.success)
        await write('', 'PATCH', { name: clinic.name, version, settings: core.data, preserve })
      capture(version + 1)
      approve('')
      toast.success(member ? 'Présences enregistrées' : 'Horaires du cabinet enregistrés')
    })
  }
  return (
    <div className="hours-page">
      {member && (
        <>
          <section className="panel personal-hours">
            <div className="person">
              <Avatar size={44} name={member.name} />
              <div>
                <b>{member.name}</b>
                <small>
                  {roles[member.role]} · {custom ? 'Semaine personnalisée' : 'Horaires du cabinet'}
                </small>
              </div>
            </div>
            {owner && (
              <div className="switch-view">
                <button
                  aria-pressed={!custom}
                  onClick={() => {
                    personalize(false)
                    change(week)
                  }}
                >
                  Suivre le cabinet
                </button>
                <button
                  aria-pressed={custom}
                  onClick={() => {
                    personalize(true)
                    change(week)
                  }}
                >
                  Personnaliser
                </button>
              </div>
            )}
          </section>
          <AbsenceList
            absences={owner ? absences : (personal?.absences ?? [])}
            owner={owner}
            change={(list) => {
              record(list)
              change(week)
            }}
          />
          <div className="presence-hint">
            <h2>Semaine type</h2>
            <p>
              {custom
                ? 'Les présences sont limitées aux horaires d’ouverture du cabinet.'
                : 'Les horaires du cabinet s’appliquent automatiquement à ce membre.'}
            </p>
            {clipped && (
              <b>
                {hours(effective)} de présence pendant les heures d’ouverture, avant déduction des
                absences.
              </b>
            )}
          </div>
        </>
      )}
      <Workweek
        key={revision + '-' + custom}
        week={edited}
        change={change}
        canEdit={owner && (!member || custom)}
        suggestions={member ? office : undefined}
        subject={member ? 'Présent' : 'Ouvert'}
      />
      <div className="panel hours-save" ref={info} tabIndex={-1}>
        <div>
          <Clock3 size={19} />
          <div>
            <b>
              {owner
                ? dirty
                  ? 'Modifications à enregistrer'
                  : 'Horaires en vigueur'
                : 'Horaires de l’équipe'}
            </b>
            <p>
              {owner
                ? member
                  ? 'Les créneaux suggérés tiennent compte de la semaine type et des absences du membre. Les réservations déjà inscrites restent dans l’agenda.'
                  : 'Jusqu’à trois plages par jour, entre 6 h et 22 h. Les propositions de créneaux et les premières visites en ligne suivent ces horaires.'
                : 'Seul le responsable peut modifier les horaires du cabinet.'}
            </p>
          </div>
        </div>
        {isPending ? (
          <Working />
        ) : error ? (
          <ErrorBox error={error} />
        ) : dirty ? (
          <OutsideHours changed items={affected} />
        ) : (
          <OutsideHours items={previous} />
        )}
        {owner && !!affected.length && (
          <label className="hours-check">
            <input
              type="checkbox"
              checked={accepted === signature}
              onChange={(e) => approve(e.target.checked ? signature : '')}
            />
            Je conserve{' '}
            {affected.length === 1
              ? 'ce rendez-vous'
              : 'les ' + affected.length + ' rendez-vous concernés'}{' '}
            dans l’agenda.
          </label>
        )}
        {owner && (
          <ErrorBox
            error={
              warning ||
              action.error ||
              (stale
                ? 'Les paramètres ont été modifiés ailleurs. Rechargez les horaires pour reprendre les dernières données.'
                : '')
            }
          />
        )}
      </div>
      {owner && (
        <div className={'button-row hours-actions' + (dirty || stale ? ' active' : '')}>
          {(dirty || stale) && (
            <button
              className="link"
              onClick={() => {
                info.current?.focus({ preventScroll: true })
                info.current?.scrollIntoView({ block: 'center' })
              }}
            >
              {stale || warning || action.error
                ? 'Vérifier les horaires'
                : affected.length && accepted !== signature
                  ? 'Vérifier ' + affected.length + ' rendez-vous'
                  : 'Modifications à enregistrer'}
            </button>
          )}
          <button className="btn light" onClick={revert} disabled={action.busy || (!dirty && !stale)}>
            <RotateCcw size={15} />
            {stale ? 'Recharger les horaires' : 'Annuler les changements'}
          </button>
          <button className="btn" onClick={save} disabled={disabled}>
            <Check size={16} />
            {member ? 'Enregistrer les présences' : 'Enregistrer les horaires'}
          </button>
        </div>
      )}
    </div>
  )
}
