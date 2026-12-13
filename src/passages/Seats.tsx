import { useEffect, useRef, useState } from 'react'
import { timeText } from '../../shared/planning'
import { contains, focusPart, type Rounds } from './rounds'

type Props = { board: Rounds; minute: number; jump: (minute: number) => void; pair?: boolean }
function Chairs({ board, minute, jump, pair }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [still, fallback] = useState(false)
  const { chairs, visits } = board
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || still) return
    const light =
      matchMedia('(prefers-reduced-data: reduce)').matches ||
      (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (light || !window.WebGL2RenderingContext) {
      fallback(true)
      return
    }
    const nodes = Array.from(canvas.parentElement!.querySelectorAll<HTMLElement>('[data-lamp]'))
    const controller = new AbortController()
    let stop: (() => void) | undefined
    const delay = window.setTimeout(() => fallback(true), 8000)
    void import('./seats')
      .then(async ({ animateSeats, readSeats }) => {
        if (controller.signal.aborted) return
        const mesh = await readSeats(controller.signal)
        if (!controller.signal.aborted) {
          stop = animateSeats(canvas, mesh, nodes, () => fallback(true))
          clearTimeout(delay)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) fallback(true)
      })
    return () => {
      clearTimeout(delay)
      controller.abort()
      stop?.()
    }
  }, [still])
  return (
    <div className="station-line" data-count={chairs.length} data-render={still ? 'still' : 'studio'}>
      {!still && <canvas ref={ref} aria-hidden="true" />}
      {(pair ? [1, 2] : chairs).map((chair) => {
        const target = focusPart(board, chair, minute)
        const busy = visits.find(
          (v) => v.chair === chair && v.minute <= minute && minute < v.minute + v.length,
        )
        const lit = target && contains(target, minute) && !!target.visit.patientId
        const title =
          busy && !busy.patientId
            ? 'Bloqué'
            : lit
              ? 'Passage'
              : busy
                ? 'Réservé'
                : board.office.some((p) => contains(p, minute))
                  ? 'Libre'
                  : 'Fermé'
        const text = target
          ? 'Voir le passage de ' + timeText(target.start)
          : 'Aucun passage de ce praticien'
        return (
          <button
            className="station"
            key={chair}
            hidden={chair > chairs.length}
            type="button"
            disabled={!target}
            onClick={() => target && jump(target.start)}
            data-station={chair}
            data-current={lit ? 'yes' : 'no'}
            title={'Fauteuil ' + chair + ' · ' + text}
          >
            <span
              className="station-model"
              data-lamp={lit ? 'active' : busy ? 'busy' : 'idle'}
              aria-hidden="true"
            />
            <span className="station-label">
              <b>
                <span>Fauteuil </span>
                {chair}
              </b>
              <span>{title}</span>
            </span>
            <span className="sr-only"> · {text}</span>
          </button>
        )
      })}
    </div>
  )
}
export default function Seats(props: Props) {
  return <Chairs key={props.pair ? 'pair' : props.board.chairs.length} {...props} />
}
