import { useState } from 'react'
import { SlidersHorizontal, Sparkles } from 'lucide-react'
import { capitalize, formatDay, today } from '../../shared/dates'
import { suggestSlots, timeText, timeValue, type Slot } from '../../shared/planning'
import { useWorkspace } from './context'
import { useVisits } from './usePlanning'
import '../styles/slot-search.css'

const days = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
type Props = {
  value: Slot
  count: number
  interval: number
  skipId?: string
  onChange: (v: Slot) => void
}
export function SlotSearch({ value, count, interval, skipId, onChange }: Props) {
  const {
    clinic: { settings },
  } = useWorkspace()
  const { visits } = useVisits()
  const [filters, setFilters] = useState(false)
  const [weekdays, select] = useState(settings.workdays)
  const [earliest, from] = useState(timeText(settings.open * 60))
  const [latest, until] = useState(timeText(settings.close * 60))
  const [oneChair, only] = useState(false)
  const [adjacent, group] = useState(false)
  const [limit, more] = useState(8)
  const initial = today()
  const fromDate = value.day && value.day > initial ? value.day : initial
  const options = filters
    ? {
        weekdays,
        earliest: timeValue(earliest),
        latest: timeValue(latest),
        oneChair,
        adjacent,
        horizon: 120,
        limit,
        byDay: 4,
      }
    : {}
  const slots = suggestSlots(value, visits, settings, skipId, initial, undefined, {
    ...options,
    count,
    interval,
  })
  return (
    <div className="full suggestions">
      <span>
        <Sparkles size={16} />{' '}
        <span>
          {count > 1 ? count + ' dates libres dès le ' : 'Créneaux libres dès le '}
          {formatDay(fromDate, 'd LLL')}
        </span>
        <button
          type="button"
          className="slot-filters"
          aria-expanded={filters}
          onClick={() => setFilters(!filters)}
        >
          <SlidersHorizontal size={13} />
          Affiner
        </button>
      </span>
      {filters && (
        <section className="slot-options">
          <div>
            {days.map((day, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={weekdays.includes(i + 1)}
                disabled={!settings.workdays.includes(i + 1)}
                onClick={() =>
                  select(
                    weekdays.includes(i + 1)
                      ? weekdays.filter((d) => d !== i + 1)
                      : [...weekdays, i + 1],
                  )
                }
              >
                {day}
              </button>
            ))}
          </div>
          <div>
            {(
              [
                ['Matin', settings.open * 60, 720],
                ['Après-midi', 840, settings.close * 60],
                ['Après l’école', 960, settings.close * 60],
                ['Journée', settings.open * 60, settings.close * 60],
              ] as const
            ).map(([label, min, max]) => (
              <button
                key={label}
                type="button"
                disabled={min >= max}
                onClick={() => {
                  from(timeText(min))
                  until(timeText(max))
                }}
                aria-pressed={earliest === timeText(min) && latest === timeText(max)}
              >
                {label}
              </button>
            ))}
          </div>
          <div>
            <label className="field">
              Au plus tôt
              <input type="time" value={earliest} onChange={(e) => from(e.target.value)} />
            </label>
            <label className="field">
              Fin au plus tard
              <input type="time" value={latest} onChange={(e) => until(e.target.value)} />
            </label>
          </div>
          <label>
            <input type="checkbox" checked={oneChair} onChange={(e) => only(e.target.checked)} />{' '}
            Fauteuil {value.chair} uniquement
          </label>
          <label>
            <input type="checkbox" checked={adjacent} onChange={(e) => group(e.target.checked)} /> Juste
            avant ou après une autre consultation
          </label>
          <p>
            Sur les 120 jours à partir de la date choisie.{' '}
            {count > 1 ? 'Chaque proposition est libre pour toute la série au même fauteuil.' : ''}
          </p>
        </section>
      )}
      {slots.length ? (
        <div>
          {slots.map((v) => (
            <button
              type="button"
              key={v.day + v.minute}
              onClick={() => onChange(v)}
              aria-pressed={v.day === value.day && v.minute === value.minute && v.chair === value.chair}
            >
              {capitalize(formatDay(v.day, 'ccc d LLL'))}
              <b>{timeText(v.minute)}</b>
              <small>Fauteuil {v.chair}</small>
            </button>
          ))}
        </div>
      ) : (
        <p className="hint">
          Aucune proposition pour ces critères. Changez de jour, d’horaire ou de durée.
        </p>
      )}
      {filters && slots.length === limit && limit < 32 && (
        <button type="button" className="more-slots" onClick={() => more(limit + 8)}>
          Voir plus de créneaux
        </button>
      )}
    </div>
  )
}
