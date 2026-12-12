import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Boxes,
  CalendarCheck,
  Check,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  History,
  ListChecks,
  Plus,
  Settings2,
  Sunrise,
  Sunset,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatDay, now, today } from '../../shared/dates'
import {
  type Moment,
  type RoutineDay,
  type RoutineItem,
  routineLinks,
  steps,
  targets,
} from '../../shared/routine'
import { reminder, type Coverage } from '../../shared/coverage'
import { labInfo, supplyWarnings } from '../../shared/operations'
import { summarize } from '../../shared/finance'
import { ErrorBox, Modal, Working } from '../components/Controls'
import { api, queries } from '../lib/api'
import { useAction, useLiveResource, useWorkspace } from './context'
import { useVisits, useTasks } from './usePlanning'
import { useLab } from './Lab'
import { useInventory } from './Inventory'
import { useFinance } from './Finance'
import '../styles/routine.css'

const moments = ['open', 'close'] as const
const path = (day: string) => '/routine?day=' + day
function useRoutineAction(onSave?: () => void) {
  const { url } = useWorkspace()
  const action = useAction()
  async function submit(method: string, data: unknown) {
    await action.run(async () => {
      try {
        const result = await api<RoutineDay>(url + '/routine', method, data)
        const key = [url, path(result.day)]
        await queries.cancelQueries({ queryKey: key })
        queries.setQueryData(key, result)
        void queries.invalidateQueries({ queryKey: [url, '/activity'] })
        onSave?.()
      } catch (e) {
        void queries.invalidateQueries({ queryKey: [url, path(today())] })
        throw e
      }
    })
  }
  return { ...action, submit }
}
function EditRoutine({ list, onClose }: { list: RoutineDay; onClose: () => void }) {
  const [items, setItems] = useState(list.items)
  const { submit, error, busy } = useRoutineAction(() => {
    toast.success('Liste d’équipe mise à jour')
    onClose()
  })
  function patch(key: string, data: Partial<RoutineItem>) {
    setItems(items.map((i) => (i.key === key ? { ...i, ...data } : i)))
  }
  function move(a: RoutineItem, b: RoutineItem) {
    setItems(items.map((i) => (i.key === a.key ? b : i.key === b.key ? a : i)))
  }
  function save(e: FormEvent) {
    e.preventDefault()
    void submit('PUT', { items, version: list.version })
  }
  return (
    <Modal
      title="Personnaliser les listes"
      icon={Settings2}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Annuler
          </button>
          <button className="btn" form="routine-edit" disabled={busy || !items.length}>
            Enregistrer les listes
          </button>
        </>
      }
    >
      <form className="stack" id="routine-edit" onSubmit={save}>
        <p className="hint">
          Les changements s’appliquent dès aujourd’hui. Les étapes modifiées seront à revérifier. Les
          jours précédents resteront inchangés.
        </p>
        {moments.map((key) => {
          const entries = items.filter((i) => i.moment === key)
          return (
            <section key={key} className="routine-edit">
              <h3>{steps[key]}</h3>
              {entries.map((item, n) => (
                <div className="routine-edit-row" key={item.key}>
                  <label className="field">
                    <input
                      required
                      aria-label={steps[key] + ' · Étape ' + (n + 1)}
                      maxLength={130}
                      placeholder="Décrire la vérification"
                      value={item.label}
                      onChange={(e) => patch(item.key, { label: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <select
                      aria-label={'Raccourci ' + item.label}
                      value={item.target}
                      onChange={(e) =>
                        patch(item.key, { target: e.target.value as RoutineItem['target'] })
                      }
                    >
                      {targets.map((t) => (
                        <option key={t} value={t}>
                          {routineLinks[t][0]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="button-row">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Monter"
                      disabled={!n}
                      onClick={() => move(item, entries[n - 1])}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Descendre"
                      disabled={n === entries.length - 1}
                      onClick={() => move(item, entries[n + 1])}
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={'Retirer ' + item.label}
                      onClick={() => setItems(items.filter((i) => i.key !== item.key))}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="link inline-icon"
                disabled={items.length >= 36}
                onClick={() =>
                  setItems([
                    ...items,
                    { key: crypto.randomUUID(), label: '', target: 'none', moment: key },
                  ])
                }
              >
                <Plus size={15} />
                Ajouter une étape
              </button>
            </section>
          )
        })}
        <ErrorBox error={error} />
      </form>
    </Modal>
  )
}

function Priorities({ onClose }: { onClose: () => void }) {
  const day = today()
  const lab = useLab(),
    stock = useInventory(),
    coverage = useLiveResource<Coverage[]>('/coverage'),
    finance = useFinance()
  const { visits } = useVisits(),
    { tasks } = useTasks()
  const info = summarize(finance.ledger)
  const rows = [
    {
      label: 'Commandes à vérifier',
      value: lab.orders.filter((o) => labInfo(o, visits).warning).length,
      icon: Truck,
      target: 'lab',
    },
    {
      label: 'Rendez-vous à confirmer ce jour',
      value: visits.filter((v) => v.patientId && v.day === day && v.status === 'scheduled').length,
      icon: CalendarCheck,
      target: 'agenda',
    },
    {
      label: 'Accords à revoir',
      value: coverage.data?.filter((c) => reminder(c) && reminder(c) <= day).length || 0,
      icon: FileCheck2,
      target: 'coverage',
    },
    {
      label: 'Lots à surveiller',
      value: stock.data?.supplies.filter((s) => supplyWarnings(s).length).length || 0,
      icon: Boxes,
      target: 'stock',
    },
    {
      label: 'Tâches arrivées à échéance',
      value: tasks.filter((t) => !t.doneAt && t.dueOn <= day).length,
      icon: ClipboardCheck,
      target: 'tasks',
    },
    {
      label: 'Devis avec échéance impayée',
      value: info.lines.filter((l) => l.late > 0).length,
      icon: Wallet,
      target: 'finance',
    },
  ] as const
  const error = lab.error || stock.error || coverage.error || finance.error
  if (error) return <ErrorBox error={error} />
  if (lab.isPending || stock.isPending || coverage.isPending || finance.isPending) return <Working />
  return (
    <aside className="routine-priority">
      <h3>Points à suivre</h3>
      {rows.map(({ label, value, icon: Icon, target }) => (
        <Link
          key={target}
          to={target === 'finance' ? '/app/finances?vue=late' : routineLinks[target][1]}
          onClick={onClose}
        >
          <Icon size={16} />
          <span>{label}</span>
          <b data-pending={value > 0}>{value}</b>
        </Link>
      ))}
      <p>Les compteurs suivent les dossiers du cabinet. Cocher une étape n’en modifie pas le contenu.</p>
    </aside>
  )
}
function TeamDay({ list, onClose }: { list: RoutineDay; onClose: () => void }) {
  const { clinic } = useWorkspace()
  const { submit, error, busy } = useRoutineAction()
  const [edit, setEdit] = useState<RoutineDay>()
  const historical = list.day !== today()
  return (
    <div className={'routine-grid' + (historical ? ' past' : '')}>
      <div>
        {!list.items.length && <p className="hint">Aucune vérification enregistrée ce jour-là.</p>}
        {moments.map((key) => {
          const items = list.items.filter((i) => i.moment === key)
          const done = items.filter((i) => list.checks[i.key]).length
          const Icon = key === 'open' ? Sunrise : Sunset
          return items.length ? (
            <section className="routine-phase" key={key}>
              <div className="routine-heading">
                <Icon size={20} />
                <h3>{steps[key]}</h3>
                <span>
                  {done} / {items.length}
                </span>
              </div>
              {items.map((i) => {
                const check = list.checks[i.key]
                const [label, to] = routineLinks[i.target]
                const name = check && clinic.members.find((m) => m.id === check.user)?.name
                return (
                  <div className="routine-item" key={i.key}>
                    <button
                      onClick={() =>
                        submit('PATCH', {
                          key: i.key,
                          version: list.version,
                          day: list.day,
                          previous: check?.time || null,
                          done: !check,
                        })
                      }
                      role="checkbox"
                      aria-checked={!!check}
                      disabled={historical || busy}
                    >
                      <span>{check && <Check size={14} />}</span>
                      <span>
                        {i.label}
                        {check && (
                          <small>
                            {name || 'Ancien membre'} · {formatDay(check.time, 'HH:mm')}
                          </small>
                        )}
                      </span>
                    </button>
                    {to && !historical && (
                      <Link
                        className="icon-btn"
                        to={to}
                        onClick={onClose}
                        title={label}
                        aria-label={'Ouvrir · ' + label}
                      >
                        <ArrowUpRight size={17} />
                      </Link>
                    )}
                  </div>
                )
              })}
            </section>
          ) : null
        })}
        <ErrorBox error={error} />
        {!historical && clinic.role === 'owner' && (
          <button className="link inline-icon" onClick={() => setEdit(list)}>
            <Settings2 size={16} />
            Personnaliser les listes
          </button>
        )}
      </div>
      {!historical && <Priorities onClose={onClose} />}
      {edit && <EditRoutine list={edit} onClose={() => setEdit(undefined)} />}
    </div>
  )
}
function PastDay({ day, onClose }: { day: string; onClose: () => void }) {
  const { data, error } = useLiveResource<RoutineDay>(path(day), 60000)
  return error ? (
    <ErrorBox error={error} />
  ) : data ? (
    <TeamDay list={data} onClose={onClose} />
  ) : (
    <Working />
  )
}
export function DailyCheck({ day }: { day: string }) {
  const { data, error } = useLiveResource<RoutineDay>(path(day))
  const [opened, open] = useState(false),
    [history, setDay] = useState('')
  if (error) return <ErrorBox error={error} />
  if (!data) return null
  const close = () => {
    open(false)
    setDay('')
  }
  const pending = (moment: Moment) =>
    data.items.filter((i) => i.moment === moment && !data.checks[i.key])
  const phase: Moment =
    (now().hour >= 16 && pending('close').length) || !pending('open').length ? 'close' : 'open'
  const first = pending(phase)[0]
  const Icon = first ? (phase === 'open' ? Sunrise : Sunset) : ListChecks
  const done = Object.keys(data.checks).length
  return (
    <>
      <button className="panel routine-entry" onClick={() => open(true)}>
        <span className="routine-symbol">
          <Icon size={19} />
        </span>
        <b>{first ? steps[phase] + ' du cabinet' : 'Vérifications terminées'}</b>
        <span>{first?.label || 'Toutes les étapes du jour ont été cochées.'}</span>
        <span className="routine-progress">
          <i>
            <em style={{ width: (100 * done) / data.items.length + '%' }} />
          </i>
          {done} / {data.items.length}
        </span>
        <ChevronRight size={17} />
      </button>
      {opened && (
        <Modal title="La journée de l’équipe" icon={ListChecks} onClose={close} wide="large">
          <div className="routine-history">
            <label className="inline-icon">
              <History size={16} />
              Date
              <input
                aria-label="Date des vérifications"
                type="date"
                min="1900-01-01"
                max={day}
                value={history || day}
                onChange={(e) => {
                  if (e.target.validity.valid) setDay(e.target.value)
                }}
              />
            </label>
            {history && history !== day && (
              <button className="link" onClick={() => setDay('')}>
                Aujourd’hui
              </button>
            )}
          </div>
          {history && history !== day ? (
            <PastDay day={history} onClose={close} />
          ) : (
            <TeamDay list={data} onClose={close} />
          )}
        </Modal>
      )}
    </>
  )
}
