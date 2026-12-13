import { passageText } from '../lib/passageText'
import { useId, useState } from 'react'
import { ChevronDown, Timer, RotateCcw, Check } from 'lucide-react'
import {
  combineSteps,
  doctorMinutes,
  sameTiming,
  splitTime,
  timedParts,
  type Passages,
  type Timing,
} from '../../shared/passages'
import { timeText } from '../../shared/planning'
import '../styles/passage-picker.css'

function Bar({ value }: { value: Timing }) {
  return (
    <span aria-hidden="true" className="passage-bar">
      {timedParts(value).map(({ start, end }) => (
        <i
          key={start}
          style={{
            left: (start / value.length) * 100 + '%',
            width: ((end - start) / value.length) * 100 + '%',
          }}
        />
      ))}
    </span>
  )
}
export function PassageInfo({ value, minute }: { value: Timing; minute?: number }) {
  if (!splitTime(value)) return null
  return (
    <div className="passage-info">
      <div>
        <Timer size={16} /> <b>Praticien · {doctorMinutes(value)} min</b>
        <Bar value={value} />
      </div>
      <span>{passageText(value, minute)}</span>
    </div>
  )
}
type Props = {
  value: Timing
  minute?: number
  change: (parts: Passages | null) => void
  template?: Passages | null
  catalogue?: boolean
}
export function PassagePicker({ value, minute, change, template, catalogue = false }: Props) {
  const [open, expand] = useState(false)
  const id = useId()
  const { length } = value
  if (!(length >= 10 && length <= 960 && length % 5 === 0)) return null
  const chosen = splitTime(value)
  const duration = doctorMinutes(value)
  const real = minute !== undefined && Number.isFinite(minute)
  const parts = timedParts(value)
  const n = length / 5
  const match = !!template && sameTiming(value, { length, passages: template })
  const active = Array.from({ length: n }, (_, i) =>
    parts.some((p) => i * 5 >= p.start && i * 5 < p.end),
  )
  function update(steps: boolean[]) {
    const next = combineSteps(steps)
    if (next.length) change(splitTime({ length, passages: next }) ? next : null)
  }
  function toggle(i: number) {
    const next = active.slice()
    next[i] = !next[i]
    update(next)
  }
  return (
    <div className={'full passage-choice' + (open ? ' is-open' : '') + (chosen ? ' is-split' : '')}>
      <button
        className="passage-title"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        type="button"
        onClick={() => expand(!open)}
      >
        <span className="passage-clock">
          <Timer size={19} />
        </span>
        <span className="passage-overview">
          <span>
            Temps praticien <strong>{duration} min</strong>
            {chosen && <span> sur {length} min</span>}
          </span>
          <span>{chosen ? passageText(value, minute) : 'Toute la séance'}</span>
        </span>
        <Bar value={value} />
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div id={id} className="passage-panel">
          <p>
            En bleu, les moments réservés au praticien. Le fauteuil et le patient restent réservés
            pendant les {length} minutes.
          </p>
          <div className="passage-presets">
            <button type="button" aria-pressed={!chosen} onClick={() => change(null)}>
              Toute la séance
            </button>
            <button type="button" onClick={() => update(active.map((_, i) => i === 0))}>
              5 min au début
            </button>
            {n >= 4 && (
              <button type="button" onClick={() => update(active.map((_, i) => i === 0 || i === n - 1))}>
                5 min au début et à la fin
              </button>
            )}
            <button type="button" onClick={() => update(active.map((_, i) => i === n - 1))}>
              5 min à la fin
            </button>
          </div>
          <div className="passage-selection">
            <b>Par tranches de 5 min</b>
            <span aria-live="polite">{duration} min retenues</span>
          </div>
          <div
            className="passage-steps"
            role="group"
            aria-label="Présence du praticien par tranches de 5 minutes"
          >
            {active.map((on, i) => {
              const start = i * 5
              const label = real ? timeText(minute + start) : '+' + start
              const end = real ? timeText(minute + start + 5) : '+' + (start + 5) + ' min'
              return (
                <button
                  type="button"
                  key={i}
                  aria-pressed={on}
                  disabled={duration === 5 && on}
                  aria-label={label + ' à ' + end}
                  title={
                    on && duration === 5
                      ? 'Gardez au moins un passage de 5 minutes'
                      : label + ' à ' + end
                  }
                  onClick={() => toggle(i)}
                >
                  <i>{on && <Check size={12} strokeWidth={3} />}</i>
                  {label}
                </button>
              )
            })}
          </div>
          <div className="passage-help">
            <span>
              {!real && 'Les minutes sont comptées depuis le début de la séance. '}
              {catalogue
                ? 'Ce modèle sera proposé pour les nouveaux rendez-vous de même durée avec un praticien.'
                : 'Les horaires du cabinet et les absences restent pris en compte sur toute la séance.'}
            </span>
            {!!template && !match && (
              <button type="button" className="link" onClick={() => change(template)}>
                <RotateCcw size={14} />
                Reprendre le motif
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
