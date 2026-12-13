import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Armchair, ScanLine } from 'lucide-react'
import { doctorTimes } from '../../shared/passages'
import { timeText } from '../../shared/planning'
import { viewingWindow, type Rounds } from './rounds'
import { passageText } from '../lib/passageText'

type Props = {
  board: Rounds
  minute: number
  jump: (minute: number) => void
  name?: (id: string) => string
  heading?: 'h2' | 'h4'
}

export default function Tracks({ board, minute, jump, name, heading: Heading = 'h2' }: Props) {
  const [detail, zoom] = useState(false)
  const plot = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(390)
  useEffect(() => {
    const resize = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    resize.observe(plot.current!)
    return () => resize.disconnect()
  }, [])
  const zoomSpan = board.end - board.start > 180 ? 180 : 60
  const { start, end } = viewingWindow(board, minute, detail ? zoomSpan : 0)
  const span = end - start
  const rel = (t: number) => (100 * (t - start)) / span
  const project = (t: number) => rel(Math.max(start, Math.min(end, t))) + '%'
  const box = (from: number, to: number) => ({
    left: project(from),
    right: 100 - rel(Math.min(end, to)) + '%',
  })
  const cursor = project(minute)
  const spacing = (span * 47) / Math.max(1, width)
  const step = [10, 15, 30, 60, 90, 120, 180, 240, 360].find((m) => m >= spacing) ?? 480
  const times = [start]
  for (let t = Math.ceil(start / step) * step; t < end; t += step)
    if (t - start >= spacing && end - t >= spacing) times.push(t)
  times.push(end)
  function seek(e: MouseEvent<HTMLButtonElement>, chair: number) {
    const steps = board.sequence.filter((p) => p.chair === chair)
    if (!e.detail) {
      const next = steps.find((p) => p.start > minute) ?? steps[0]
      if (next) jump(next.start)
      return
    }
    const bounds = e.currentTarget.getBoundingClientRect()
    const hit = Math.max(
      start,
      Math.min(
        end - 1,
        start + Math.floor((span * (e.clientX - bounds.left)) / Math.max(1, bounds.width)),
      ),
    )
    const selected = steps.filter((p) => p.visit.minute <= hit && hit < p.visit.minute + p.visit.length)
    const passage = selected.find((p) => hit < p.end) ?? selected.at(-1)
    jump(passage?.start ?? hit)
  }
  const transitions = board.sequence.flatMap((p, i) => {
    const last = board.sequence[i - 1]
    if (
      !last ||
      p.start <= start ||
      last.end >= end ||
      !last.visit.patientId ||
      !p.visit.patientId ||
      p.chair === last.chair ||
      p.start - last.end > 30
    )
      return []
    return [{ from: last, to: p }]
  })
  const gapLines = board.periods.filter((p) => p.start < end && p.end > start)
  const space = board.chairs.length * 100
  return (
    <section className="round-chart">
      <div className="round-chart-title">
        <Heading className="round-subtitle">
          <ScanLine size={17} />
          Au fil de la journée
        </Heading>
        <div>
          <button type="button" aria-pressed={!detail} onClick={() => zoom(false)}>
            Journée
          </button>
          <button type="button" aria-pressed={detail} onClick={() => zoom(true)}>
            Zoom {zoomSpan / 60} h
          </button>
        </div>
      </div>
      <div className="round-axes">
        <div className="round-left">
          {board.chairs.map((chair) => (
            <span key={chair} data-station={chair} title={'Fauteuil ' + chair}>
              <Armchair size={16} />F{chair}
            </span>
          ))}
        </div>
        <div ref={plot} className="round-plot">
          <div className="round-scale" aria-hidden="true">
            {times.map((t) => (
              <time key={t} style={{ left: project(t) }}>
                {timeText(t)}
              </time>
            ))}
          </div>
          <div className="round-area">
            {gapLines.map((p) => (
              <i className="round-open" key={p.start} style={box(p.start, p.end)} />
            ))}
            {times.map((t) => (
              <i className="round-hour" key={t} style={{ left: project(t) }} />
            ))}
            {board.chairs.map((chair) => (
              <button
                type="button"
                className="round-strip"
                key={chair}
                data-station={chair}
                aria-label={'Parcourir les passages au fauteuil ' + chair}
                aria-description="Cliquez sur une heure ou utilisez Entrée pour aller au passage suivant sur ce fauteuil."
                disabled={!board.sequence.some((p) => p.chair === chair)}
                onClick={(e) => seek(e, chair)}
              >
                {board.visits
                  .filter((v) => v.chair === chair && v.minute < end && v.minute + v.length > start)
                  .map((v) => {
                    const mine = v.practitionerId === board.practitionerId
                    const title = v.patientId ? name?.(v.patientId) || 'Rendez-vous' : 'Plage bloquée'
                    const when = timeText(v.minute) + ' – ' + timeText(v.minute + v.length)
                    const event = box(v.minute, v.minute + v.length)
                    if (!mine)
                      return (
                        <span
                          key={v.id}
                          className="round-busy"
                          title={
                            'Fauteuil ' +
                            chair +
                            ' · ' +
                            when +
                            ' · ' +
                            (v.patientId ? 'Autre rendez-vous' : 'Plage bloquée')
                          }
                          style={event}
                        />
                      )
                    const copy =
                      'Fauteuil ' +
                      chair +
                      ' · ' +
                      when +
                      ' · ' +
                      title +
                      ' · Praticien ' +
                      passageText(v, v.minute)
                    const parts = doctorTimes(v)
                    return (
                      <span
                        key={v.id}
                        style={event}
                        className={'round-event' + (!v.patientId ? ' closure' : '')}
                        title={copy}
                        data-at={v.minute <= minute && minute < v.minute + v.length ? 'yes' : undefined}
                      >
                        <span
                          style={{
                            left:
                              (100 * (v.minute - Math.max(start, v.minute))) /
                                (Math.min(end, v.minute + v.length) - Math.max(start, v.minute)) +
                              '%',
                            width:
                              (100 * v.length) /
                                (Math.min(end, v.minute + v.length) - Math.max(start, v.minute)) +
                              '%',
                          }}
                        >
                          {parts.map(({ start: a, end: b }) => (
                            <i
                              key={a}
                              style={{
                                left: (100 * (a - v.minute)) / v.length + '%',
                                width: (100 * (b - a)) / v.length + '%',
                              }}
                            />
                          ))}
                        </span>
                      </span>
                    )
                  })}
              </button>
            ))}
            <svg
              className="round-path"
              viewBox={'0 0 1000 ' + space}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {transitions.map(({ from, to }) => {
                const x1 = rel(from.end) * 10,
                  x2 = rel(to.start) * 10,
                  y1 = from.chair * 100 - 50,
                  y2 = to.chair * 100 - 50
                const bend = Math.max(14, (x2 - x1) * 0.52)
                return (
                  <path
                    key={to.visit.id + '-' + to.start}
                    d={
                      'M ' +
                      (x1 - 1) +
                      ' ' +
                      y1 +
                      ' C ' +
                      (x1 + bend) +
                      ' ' +
                      y1 +
                      ' ' +
                      (x2 - bend) +
                      ' ' +
                      y2 +
                      ' ' +
                      (x2 + 1) +
                      ' ' +
                      y2
                    }
                    fill="none"
                    vectorEffect="non-scaling-stroke"
                  />
                )
              })}
            </svg>
            <div className="round-cursor" style={{ left: cursor }} aria-hidden="true">
              <i />
            </div>
          </div>
        </div>
      </div>
      <div className="round-key">
        <span>
          <i />
          Passage
        </span>
        <span>
          <i />
          Séance
        </span>
        {board.visits.some((v) => v.practitionerId !== board.practitionerId) && (
          <span>
            <i />
            Autre réservation
          </span>
        )}
        <span className="round-off-key">
          <i />
          Hors présence
        </span>
      </div>
    </section>
  )
}
