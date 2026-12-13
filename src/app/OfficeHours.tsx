import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ArrowUpRight,
  CalendarDays,
  CalendarRange,
  Check,
  Clock3,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react'
import { clinicSettingsSchema, patientName, reference } from '../../shared/models'
import { formatDay, today } from '../../shared/dates'
import { displacedBy, regularWeek, type Week } from '../../shared/hours'
import { inOpeningHours, timeText, type Visit } from '../../shared/planning'
import { ErrorBox, Working } from '../components/Controls'
import { useWorkspace, useAction, useWrite } from './context'
import { useVisits } from './usePlanning'
import { Workweek, weekError } from './Workweek'
import '../styles/hours.css'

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
  const { visits, isPending, error } = useVisits()
  const write = useWrite()
  const action = useAction()
  const owner = clinic.role === 'owner'
  const { settings } = clinic
  const current = settings.week ?? regularWeek(settings)
  const [version, capture] = useState(clinic.version)
  const [week, edit] = useState<Week>(current)
  const [accepted, approve] = useState('')
  const [revision, reset] = useState(0)
  const dirty = JSON.stringify(current) !== JSON.stringify(week)
  const stale = owner && version !== clinic.version && !action.busy
  const warning = weekError(week)
  const next = clinicSettingsSchema.safeParse({ ...settings, week })
  const day = today()
  const affected = dirty && next.success ? displacedBy(visits, settings, next.data, day) : []
  const previous = visits.filter(
    (v) =>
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
    !next.success ||
    (!!affected.length && accepted !== signature)
  function change(value: Week) {
    edit(value)
    approve('')
    action.setError('')
  }
  function revert() {
    change(current)
    capture(clinic.version)
    reset(revision + 1)
  }
  function save() {
    if (disabled || !next.success) return
    void action.run(async () => {
      await write('', 'PATCH', { name: clinic.name, version, settings: next.data, preserve })
      capture(version + 1)
      approve('')
      toast.success('Horaires du cabinet enregistrés')
    })
  }
  return (
    <>
      <div className="page-title">
        <div>
          <h1>Horaires du cabinet</h1>
          <p>Semaine type · Heure de Paris</p>
        </div>
        <div className="button-row">
          <Link to="/app/parametres?onglet=cabinet" className="btn light">
            <CalendarRange size={16} />
            Mon cabinet
          </Link>
          <Link to="/app/agenda" className="btn light">
            <CalendarDays size={16} />
            Agenda
          </Link>
        </div>
      </div>
      <div className="hours-page">
        <Workweek key={revision} week={owner ? week : current} change={change} canEdit={owner} />
        <div className="panel hours-save">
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
                  ? 'Jusqu’à trois plages par jour, entre 6 h et 22 h. Les propositions de créneaux et les premières visites en ligne suivent ces horaires.'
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
          {owner && (
            <div className="button-row">
              <button
                className="btn light"
                onClick={revert}
                disabled={action.busy || (!dirty && !stale)}
              >
                <RotateCcw size={15} />
                {stale ? 'Recharger les horaires' : 'Annuler les changements'}
              </button>
              <button className="btn" onClick={save} disabled={disabled}>
                <Check size={16} />
                Enregistrer les horaires
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
