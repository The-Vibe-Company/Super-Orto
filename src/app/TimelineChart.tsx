import { useId } from 'react'
import { X } from 'lucide-react'
import { formatDay } from '../../shared/dates'
import { sections, type EventItem, type Period, type Section } from '../../shared/timeline'

export const categories = Object.keys(sections) as Section[]
export const multiplicity = (n: number) => n + ' événement' + (n > 1 ? 's' : '')
export function TimelineChart({
  periods,
  items,
  period,
  onPeriod,
}: {
  periods: Period[]
  items: EventItem[]
  period?: Period
  onPeriod: (period?: Period) => void
}) {
  const id = useId().replaceAll(':', '')
  const maximum = Math.max(1, ...periods.map((p) => p.count))
  const range = items.length ? [items[0].day, items.at(-1)!.day].sort() : []
  const fragment = periods.length > 8
  return (
    <div className="trace-chart">
      <svg className="trace-light" aria-hidden="true" viewBox="0 0 1000 200" preserveAspectRatio="none">
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="0" y2=".3">
            <stop stopColor="#6093ff" stopOpacity=".05" />
            <stop offset=".27" stopColor="#96ffff" stopOpacity=".8" />
            <stop offset=".57" stopColor="#6785fe" stopOpacity=".3" />
            <stop offset="1" stopColor="#9b7eff" stopOpacity=".11" />
          </linearGradient>
        </defs>
        {Array.from({ length: 22 }, (_, i) => (
          <path
            key={i}
            d={`M-50 ${49 + i * 4} C 117 ${187 + i * 3}, 204 ${208 - i * 2}, 305 ${109 + i * 3} S496 ${-54 + i * 4},719 ${119 - i * 3} Q905 ${254 - i} 1040 ${42 + i * 5}`}
            fill="none"
            stroke={'url(#' + id + ')'}
            strokeWidth={i % 9 === 0 ? 1.7 : 0.6}
            opacity={0.07 + i / 65}
          />
        ))}
      </svg>
      <div className="trace-total" aria-live="polite">
        <strong>{items.length}</strong>
        <span>événement{items.length > 1 ? 's' : ''}</span>
        <small>
          {range[0]
            ? range[0] === range[1]
              ? formatDay(range[0], 'd LLL yyyy')
              : range.map((d) => formatDay(d, 'd LLL yyyy')).join(' – ')
            : 'Aucun événement à cette période'}
        </small>
        {period && (
          <button type="button" onClick={() => onPeriod()}>
            <X size={14} />
            {period.caption}
          </button>
        )}
      </div>
      <div
        className={'trace-bars' + (fragment ? ' tight' : '')}
        role="group"
        aria-label="Filtrer la chronologie par période"
      >
        {periods.map((p, i) => {
          const selected = period?.id === p.id
          const year = p.start.slice(0, 4)
          const label = p.label === year ? p.label : p.label.replace('.', '')
          const show = p.label !== year && (!i || !periods[i - 1].start.startsWith(year))
          const title = p.caption + ' · ' + multiplicity(p.count)
          return (
            <button
              type="button"
              key={p.id}
              data-exercise={p.count ? 'period' : undefined}
              disabled={!p.count && !selected}
              title={title}
              aria-description={title}
              aria-pressed={selected}
              className={period && !selected ? 'muted' : ''}
              onClick={() => onPeriod(selected ? undefined : p)}
            >
              <span className="trace-column">
                {!!p.count && <b>{p.count}</b>}
                <span
                  className="trace-parts"
                  style={{ height: p.count ? Math.max(7, (p.count / maximum) * 68) + '%' : 2 }}
                >
                  {categories.map((key) => {
                    const value = p.totals.get(key)
                    return value ? (
                      <i
                        className={'trace-' + key}
                        style={{ flex: value }}
                        key={key}
                        aria-hidden="true"
                      />
                    ) : null
                  })}
                </span>
              </span>
              <span className="trace-month">
                {label}
                <small>{show ? year : ''}</small>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
