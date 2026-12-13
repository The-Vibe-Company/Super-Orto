import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LocateFixed,
  Pause,
  Play,
  RotateCcw,
  Timer,
} from 'lucide-react'
import { timeText } from '../../shared/planning'
import { contains, stepAt, type Rounds } from './rounds'
import Seats from './Seats'
import Tracks from './Tracks'
import './board.css'

type Props = {
  board: Rounds
  minute: number
  jump: (minute: number) => void
  now?: number | null
  follow?: () => void
  live?: boolean
  name?: (id: string) => string
  heading?: 'h2' | 'h4'
  pair?: boolean
}
export function duration(minutes: number) {
  const h = Math.floor(minutes / 60),
    m = minutes % 60
  return h ? h + ' h' + (m ? ' ' + String(m).padStart(2, '0') : '') : m + ' min'
}
export function RouteBoard({ board, minute, jump, now, follow, live, name, heading, pair }: Props) {
  const { sequence, start, end } = board
  const { current, previous, next, index } = stepAt(board, minute)
  const [playing, play] = useState(false)
  const owner = useRef<HTMLElement>(null)
  const person = current?.visit.patientId
  const surname = person && name?.(person)
  const canPlay = sequence.length > 1
  const nextTime = next?.start
  const hasMoment = typeof now === 'number' && now >= start && now < end
  const progress = ((minute - start) / (end - start)) * 100
  function move(t: number) {
    play(false)
    jump(t)
  }
  function toggle() {
    if (!playing && canPlay) {
      if (!current || !next) jump((!next ? sequence[0] : next).start)
      else jump(current.start)
    }
    play(!playing)
  }
  useEffect(() => {
    if (!playing) return
    const stop = () => play(false)
    const external = (e: Event) => {
      if (e.target instanceof Node && !owner.current?.contains(e.target)) stop()
    }
    const timer = window.setTimeout(() => {
      if (nextTime === undefined || document.hidden || document.querySelector('dialog[open]')) stop()
      else jump(nextTime)
    }, 2350)
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop()
    })
    observer.observe(owner.current!)
    document.addEventListener('visibilitychange', stop)
    document.addEventListener('pointerdown', external)
    document.addEventListener('focusin', external)
    return () => {
      clearTimeout(timer)
      observer.disconnect()
      document.removeEventListener('visibilitychange', stop)
      document.removeEventListener('pointerdown', external)
      document.removeEventListener('focusin', external)
    }
  }, [playing, minute, nextTime, jump])
  return (
    <section className="round-board" aria-label="Passages entre les fauteuils">
      <article ref={owner} className="round-theatre">
        <div className="round-stage">
          <div className="round-clock">
            <div className="round-overline">
              <span>
                {live && hasMoment ? (
                  <>
                    <i />
                    Maintenant
                  </>
                ) : playing ? (
                  <>
                    <Play size={11} fill="currentColor" />
                    Lecture
                  </>
                ) : (
                  <>
                    <Clock3 size={14} />
                    Heure du planning
                  </>
                )}
              </span>
              {hasMoment && !live && follow && (
                <button
                  type="button"
                  onClick={() => {
                    play(false)
                    follow()
                  }}
                >
                  <LocateFixed size={14} />
                  Maintenant
                </button>
              )}
            </div>
            <div className="round-clock-face">
              <time>{timeText(minute)}</time>
              <div className="round-playback">
                <button
                  type="button"
                  title="Passage précédent"
                  aria-label="Passage précédent"
                  disabled={!previous}
                  onClick={() => previous && move(previous.start)}
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  type="button"
                  disabled={!canPlay}
                  title={playing ? 'Pause' : 'Lire les passages'}
                  aria-label={playing ? 'Suspendre la lecture' : 'Lire les passages'}
                  onClick={toggle}
                >
                  {playing ? (
                    <Pause size={15} fill="currentColor" />
                  ) : !next && current && canPlay ? (
                    <RotateCcw size={17} />
                  ) : (
                    <Play size={15} fill="currentColor" />
                  )}
                </button>
                <button
                  type="button"
                  title="Passage suivant"
                  aria-label="Passage suivant"
                  disabled={!next}
                  onClick={() => next && move(next.start)}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
            <div className="round-where">
              {current ? (
                <>
                  <strong>
                    {person ? 'Fauteuil ' + current.chair : 'Indisponibilité'}
                    {surname && ' · ' + surname}
                  </strong>
                  <span>
                    {timeText(current.start)} – {timeText(current.end)}
                    {current.total > 1 ? ' · Passage ' + current.part + ' sur ' + current.total : ''}
                  </span>
                </>
              ) : (
                <>
                  <strong>
                    {sequence.length && !next
                      ? 'Fin des passages'
                      : !sequence.length
                        ? 'Aucun passage'
                        : board.periods.some((p) => contains(p, minute))
                          ? previous
                            ? 'Entre deux passages'
                            : 'Avant le premier passage'
                          : 'Hors présence prévue'}
                  </strong>
                  <span>
                    {sequence.length
                      ? sequence.length +
                        ' passage' +
                        (sequence.length > 1 ? 's' : '') +
                        ' dans la journée'
                      : 'Vérifiez la date et les affectations.'}
                  </span>
                </>
              )}
            </div>
            <div className="round-next">
              {next ? (
                <button type="button" onClick={() => move(next.start)}>
                  <ArrowRight size={15} />
                  <span>
                    À {timeText(next.start)} ·{' '}
                    {next.visit.patientId ? 'Fauteuil ' + next.chair : 'Indisponibilité'}
                  </span>
                </button>
              ) : sequence.length > 1 ? (
                <button type="button" onClick={() => move(sequence[0].start)}>
                  <RotateCcw size={14} />
                  Premier passage
                </button>
              ) : null}
              {current && (
                <small>
                  {index + 1} / {sequence.length}
                </small>
              )}
            </div>
          </div>
          <Seats board={board} minute={minute} jump={move} pair={pair} />
        </div>
        <div className="round-range" style={{ '--progress': progress + '%' } as CSSProperties}>
          <span>{timeText(start)}</span>
          <input
            type="range"
            min={start}
            max={end}
            step={1}
            value={minute}
            onChange={(e) => move(Number(e.currentTarget.value))}
            aria-label="Heure du planning"
            aria-valuetext={timeText(minute) + (current ? ' · Fauteuil ' + current.chair : '')}
          />
          <span>{timeText(end)}</span>
        </div>
      </article>
      <div className="round-totals">
        <strong>
          <Timer size={15} />
          {duration(board.practitionerMinutes)} <span>praticien</span>
        </strong>
        <strong>
          {duration(board.chairMinutes)} <span>au fauteuil</span>
        </strong>
        <strong>
          {board.assigned.length} <span>rendez-vous</span>
        </strong>
        {!!board.block && (
          <strong>
            {duration(board.block)} <span>d’indisponibilité</span>
          </strong>
        )}
      </div>
      <Tracks board={board} minute={minute} jump={move} name={name} heading={heading} />
    </section>
  )
}
