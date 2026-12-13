import { useRef, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight, CalendarDays, Clock3 } from 'lucide-react'
import { at, formatDay } from '../../shared/dates'
import { timeText } from '../../shared/planning'
import { finalDay, type DayChoices, type Picked, type Start } from '../../shared/vacancies'

const hourOf = (s: { minute: number }) => Math.floor(s.minute / 60)

export function VacancyGrid({
  week,
  hours,
  selection,
  pick,
  go,
  today,
}: {
  week: DayChoices[]
  hours: number[]
  selection?: Picked
  pick: (value: Start, focus: boolean) => void
  go: (date: string) => void
  today: string
}) {
  const first = at(week[0].day)
  const last = at(week.at(-1)!.day)
  const prev = first.minus({ days: 7 }).toISODate()!,
    next = first.plus({ days: 7 }).toISODate()!
  const range =
    first.toFormat(
      first.year !== last.year ? 'd LLL yyyy' : first.month !== last.month ? 'd LLL' : 'd',
    ) +
    ' – ' +
    last.toFormat('d LLLL yyyy')
  const grid = useRef<HTMLTableElement>(null)
  const beginning = week.find((d) => d.starts.length)?.starts[0]
  const current = selection || beginning

  function move(e: KeyboardEvent<HTMLButtonElement>, col: number, row: number) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
    const vertical = e.key === 'ArrowDown' || e.key === 'ArrowUp'
    const horizontal = e.key === 'ArrowRight' || e.key === 'ArrowLeft'
    const jump = e.key === 'Home' || e.key === 'End'
    if (!vertical && !horizontal && !jump) return
    e.preventDefault()
    const forward = e.key === 'ArrowDown' || e.key === 'ArrowRight'
    let target: Start | undefined,
      x = col
    if (horizontal) {
      // Prefer the same hour. If it is full, stay as close as possible.
      for (x += forward ? 1 : -1; week[x]; x += forward ? 1 : -1) {
        const times = week[x].starts
        if (times.length) {
          const nearest = times.reduce((a, b) =>
            Math.abs(hourOf(a) - row) <= Math.abs(hourOf(b) - row) ? a : b,
          )
          target = times.find((t) => hourOf(t) === hourOf(nearest))
          break
        }
      }
    } else if (vertical) {
      const times = week[x].starts
      const nearby = forward
        ? times.find((t) => hourOf(t) > row)
        : times.findLast((t) => hourOf(t) < row)
      if (nearby) target = times.find((t) => hourOf(t) === hourOf(nearby))
    } else {
      x =
        e.key === 'Home'
          ? week.findIndex((d) => d.starts.length)
          : week.findLastIndex((d) => d.starts.length)
      target = e.key === 'Home' ? beginning : week[x]?.starts.at(-1)
    }
    if (!target) return
    pick(target, false)
    grid.current
      ?.querySelector<HTMLButtonElement>('[data-cell="' + x + '-' + hourOf(target) + '"]')
      ?.focus()
  }

  return (
    <section className="panel vacancy-grid" aria-label="Semaine">
      <div className="vacancy-range">
        <button
          className="icon-btn"
          disabled={week[0].day <= today}
          aria-label="Sept jours précédents"
          onClick={() => go(prev < today ? today : prev)}
        >
          <ChevronLeft size={17} />
        </button>
        <button
          className="icon-btn"
          disabled={next > finalDay}
          aria-label="Sept jours suivants"
          onClick={() => go(next)}
        >
          <ChevronRight size={17} />
        </button>
        <label className="vacancy-date">
          <CalendarDays size={17} />
          <span>{range}</span>
          <input
            aria-label="Premier jour"
            type="date"
            min={today}
            max={finalDay}
            value={week[0].day}
            onClick={(e) => {
              if ('showPicker' in e.currentTarget) {
                try {
                  e.currentTarget.showPicker()
                } catch {
                  /* native controls remain accessible */
                }
              }
            }}
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid) go(e.target.value)
            }}
          />
        </label>
        <button type="button" className="link" onClick={() => go(today)}>
          Aujourd’hui
        </button>
      </div>
      <table ref={grid} aria-label="Premières heures disponibles" aria-describedby="vacancy-key">
        <thead>
          <tr>
            <th scope="col" aria-label="Heure">
              <Clock3 size={15} />
            </th>
            {week.map((d) => (
              <th
                key={d.day}
                scope="col"
                title={formatDay(d.day, 'cccc d LLLL yyyy')}
                data-today={today === d.day}
                data-day={selection?.day === d.day}
              >
                {formatDay(d.day, 'ccc').replace('.', '')}
                <b>{formatDay(d.day, 'd')}</b>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {hours.map((hour) => (
            <tr key={hour}>
              <th scope="row">
                {hour}
                <span> h</span>
              </th>
              {week.map(({ day, starts }, i) => {
                const choices = starts.filter((t) => hourOf(t) === hour)
                const hot = selection?.day === day && hourOf(selection) === hour
                const focus = current?.day === day && hourOf(current) === hour
                const first = choices[0]
                return (
                  <td key={day}>
                    {first ? (
                      <button
                        data-cell={i + '-' + hour}
                        data-tone={Math.ceil(choices.length / 3)}
                        tabIndex={focus ? 0 : -1}
                        aria-label={
                          formatDay(day, 'cccc d LLLL') +
                          ' à ' +
                          timeText(first.minute) +
                          ' · ' +
                          choices.length +
                          ' horaire' +
                          (choices.length === 1 ? '' : 's')
                        }
                        aria-pressed={hot}
                        onClick={() => pick(first, true)}
                        onKeyDown={(e) => move(e, i, hour)}
                      >
                        {timeText(first.minute)}
                      </button>
                    ) : (
                      <span aria-label="Aucun départ" role="img">
                        –
                      </span>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="vacancy-key" id="vacancy-key">
        <span aria-hidden="true">
          <i data-tone="1" />
          <i data-tone="2" />
          <i data-tone="3" />
          <i data-tone="4" />
        </span>
        <p>
          Chaque case indique le premier départ de l’heure. Plus le bleu est soutenu, plus il y a de
          choix.
        </p>
      </div>
    </section>
  )
}

export function Dial({ minute }: { minute: number }) {
  return (
    <svg className="vacancy-dial" aria-hidden="true" viewBox="0 0 124 124">
      <defs>
        <linearGradient id="dial-rim" x1="0" x2=".95" y1="0" y2="1">
          <stop stopColor="#f4ffff" />
          <stop offset=".24" stopColor="#92dcff" />
          <stop offset=".52" stopColor="#5589fc" />
          <stop offset=".72" stopColor="#1c47ca" />
          <stop offset="1" stopColor="#c8c0ff" />
        </linearGradient>
        <radialGradient id="dial-face" cx=".35" cy=".2" r=".84">
          <stop stopColor="#6195ff" />
          <stop offset=".47" stopColor="#1659ff" />
          <stop offset=".9" stopColor="#0d3bd8" />
          <stop offset="1" stopColor="#112bac" />
        </radialGradient>
        <linearGradient id="dial-reflection" x1="0" x2=".35" y1="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".74" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="62" cy="65" r="55" fill="#162ab3" />
      <circle cx="62" cy="61" r="55" fill="url(#dial-rim)" stroke="#baf8ff" strokeWidth=".8" />
      <circle cx="62" cy="61" r="49.5" fill="url(#dial-face)" stroke="#efffff" strokeWidth="1.5" />
      <g transform="translate(62 61)" strokeLinecap="round">
        {Array.from({ length: 60 }, (_, i) => (
          <line
            key={i}
            x1={0}
            x2={0}
            y1="-44"
            y2={i % 5 ? -42 : -39}
            transform={'rotate(' + i * 6 + ')'}
            stroke={i % 5 ? '#b9d1ff' : 'white'}
            strokeWidth={i % 5 ? 0.7 : 2}
          />
        ))}
        <path d="M-7 22Q0 30 7 22M-10 18Q0 31 10 18" fill="none" stroke="#b5ecff" strokeWidth="1.6" />
        <g transform={'rotate(' + minute * 0.5 + ')'}>
          <path d="M0 5V-21" stroke="#071e87" strokeWidth="6" />
          <path d="M0 3V-22" stroke="white" strokeWidth="5" />
        </g>
        <g transform={'rotate(' + minute * 6 + ')'}>
          <path d="M0 7V-34" stroke="#05229c" strokeWidth="5" />
          <path d="M0 6V-35" stroke="#b0ffff" strokeWidth="3.3" />
        </g>
        <circle r="4.3" fill="white" />
        <circle r="2" fill="#0c3dc9" />
      </g>
      <path
        d="M17 51 A46 46 0 0 1 98 32 Q54 19 23 84 Q14 66 17 51"
        fill="url(#dial-reflection)"
        opacity=".42"
      />
    </svg>
  )
}
