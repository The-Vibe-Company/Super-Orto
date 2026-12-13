import { useState, useRef, useLayoutEffect, type PointerEvent, type RefObject } from 'react'
import { ZoomIn, ZoomOut, Hand, X, Ruler, ScanLine, TriangleRight, Pencil } from 'lucide-react'
import { canvasScale, markLimit, pointLimit, type Mark, type Point } from '../../shared/annotations'
import { isMetric, readings } from '../../shared/geometry'
import '../styles/measurements.css'

type MeasuresProps = {
  image?: HTMLImageElement
  marks: Mark[]
  kind: Mark['kind']
  pick: (tool: Mark['kind']) => void
  color: Mark['color']
  width: Mark['width']
  count: number
  off: boolean
  archived: boolean
  commit: (marks: Mark[]) => void
  error: (value: string) => void
}

export function useMeasures({
  image,
  marks,
  kind,
  pick,
  color,
  width,
  count,
  off,
  archived,
  commit,
  error,
}: MeasuresProps) {
  const [points, stage] = useState<Point[]>([])
  const [adjust, position] = useState<{ index: number; point: number }>()
  const calibration = marks.find((m) => m.kind === 'scale')
  const [length, input] = useState(() => calibration?.millimeters?.toString() ?? '')
  const mm = Number(length.replace(',', '.'))
  const results = image ? readings(marks, image.naturalWidth, image.naturalHeight) : []
  const working = isMetric(kind)
  const inProgress = !!points.length || !!adjust
  const skip = kind === 'angle' ? 3 : 2
  function reset() {
    stage([])
    position(undefined)
  }
  function tool(next: Mark['kind']) {
    reset()
    error('')
    pick(next)
    if (next === 'scale') input(calibration?.millimeters?.toString() ?? '')
  }
  function take(point: Point) {
    if (off || !isMetric(kind)) return
    if (adjust) {
      const original = marks[adjust.index]
      const next = original.points.map((p, i) => (i === adjust.point ? point : p))
      if (!validPoints(next)) return
      commit(marks.map((m, i) => (i === adjust.index ? { ...m, points: next } : m)))
      reset()
      return
    }
    if ((!calibration || kind !== 'scale') && (marks.length >= markLimit || count + skip > pointLimit)) {
      error('Limite de tracés atteinte. Retirez un élément pour continuer.')
      return
    }
    if (kind === 'scale' && (!/^\d{1,5}([.,]\d{1,2})?$/.test(length) || mm < 0.01 || mm > 10000)) {
      error('Indiquez une référence entre 0,01 mm et 10 000 mm avec deux décimales au maximum.')
      return
    }
    const next = [...points, point]
    if (!validPoints(next)) return
    error('')
    if (next.length < skip) {
      stage(next)
      return
    }
    const mark: Mark = {
      kind,
      color,
      width,
      caption: '',
      points: next,
      ...(kind === 'scale' ? { millimeters: mm } : {}),
    }
    commit([...(kind === 'scale' ? marks.filter((m) => m.kind !== 'scale') : marks), mark])
    reset()
    if (kind === 'scale') pick('distance')
  }
  function validPoints(list: Point[]) {
    const ok = list.every(([x, y], i) => !i || Math.hypot(list[i - 1][0] - x, list[i - 1][1] - y) >= 15)
    if (!ok) error('Placez les deux points à des endroits distincts.')
    return ok
  }
  const preview = adjust ? [marks[adjust.index]?.points[adjust.point]].filter(Boolean) : points
  const tools = [
    ['distance', 'Distance', Ruler],
    ['angle', 'Angle', TriangleRight],
    ['scale', 'Échelle', ScanLine],
  ] as const
  const overlay = preview.length > 0 && (
    <div className="measure-draft" aria-hidden="true">
      {preview.length > 1 && (
        <svg preserveAspectRatio="none" viewBox={'0 0 ' + canvasScale + ' ' + canvasScale}>
          <line
            x1={preview[0][0]}
            x2={preview[1][0]}
            y1={preview[0][1]}
            y2={preview[1][1]}
            vectorEffect="non-scaling-stroke"
            stroke="white"
            strokeWidth={2}
            strokeDasharray="5 6"
          />
        </svg>
      )}
      {preview.map(([x, y], i) => (
        <i key={i} style={{ left: x / 100 + '%', top: y / 100 + '%' }}>
          {String.fromCharCode(65 + (adjust?.point ?? i))}
        </i>
      ))}
    </div>
  )
  const instruction = adjust
    ? 'Replacez le point ' + String.fromCharCode(65 + adjust.point) + ' sur l’image.'
    : kind === 'angle'
      ? ['Placez le premier point A.', 'Placez le sommet B de l’angle.', 'Placez le dernier point C.'][
          points.length
        ]
      : points.length
        ? 'Placez la seconde extrémité B.'
        : 'Placez la première extrémité A.'
  const help = working && !archived && (
    <div className="measure-instructions">
      {kind === 'scale' && !adjust && (
        <label>
          Longueur de référence
          <span>
            <input
              aria-label="Longueur de référence en millimètres"
              type="text"
              inputMode="decimal"
              maxLength={8}
              placeholder="Ex. 10"
              value={length}
              onChange={(e) => {
                error('')
                input(e.target.value)
              }}
            />
            mm
          </span>
        </label>
      )}
      <div>
        <span aria-live="polite">{instruction}</span>
        {inProgress && (
          <button
            type="button"
            className="link"
            onClick={() => {
              reset()
              error('')
            }}
          >
            Annuler
          </button>
        )}
      </div>
      {kind === 'scale' && calibration && (
        <p>
          Le nouveau segment remplacera la référence de {calibration.millimeters} mm et recalculera les
          distances.
        </p>
      )}
    </div>
  )
  const list = (working || results.length > 0) && (
    <div className="measure-readings">
      <h3>
        <Ruler size={16} /> Mesures sur l’image{' '}
      </h3>
      {!!results.length && !archived && (
        <p className="measure-note">
          Les points A, B ou C se replacent en cliquant sur leur lettre puis sur la photo.
        </p>
      )}
      <div>
        {results.map((r) => (
          <div key={r.index} className="reading">
            <div>
              <b>{r.title}</b>
              <strong>{r.label}</strong>
            </div>
            {!archived && (
              <div>
                {marks[r.index].points.map((_, i) => (
                  <button
                    type="button"
                    key={i}
                    aria-label={'Replacer ' + String.fromCharCode(65 + i) + ' · ' + r.title}
                    title={'Replacer le point ' + String.fromCharCode(65 + i)}
                    disabled={off}
                    aria-pressed={adjust?.index === r.index && adjust.point === i}
                    onClick={() => {
                      tool(r.kind)
                      position({ index: r.index, point: i })
                    }}
                  >
                    <Pencil size={11} />
                    {String.fromCharCode(65 + i)}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={off}
                  aria-label={'Retirer ' + r.title}
                  onClick={() => {
                    reset()
                    commit(marks.filter((_, i) => i !== r.index))
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="measure-note">
        {calibration
          ? 'Distances estimées à partir de votre référence.'
          : 'Distances en pixels de l’aperçu. Utilisez Échelle pour indiquer une référence en mm.'}{' '}
        Démonstration uniquement, sans usage diagnostique.
      </p>
    </div>
  )
  return {
    tools,
    tool,
    working,
    overlay,
    help,
    list,
    take,
    reset,
    inProgress,
    results,
    back: () => {
      if (adjust) reset()
      else stage(points.slice(0, -1))
    },
  }
}

type Frame = { level: number; width: number; height: number; x: number; y: number }
export function usePhotoZoom(canvas: RefObject<HTMLCanvasElement | null>) {
  const holder = useRef<HTMLDivElement>(null)
  const [frame, setFrame] = useState<Frame>()
  const [hand, setHand] = useState(false)
  const pan = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null)
  const level = frame?.level ?? 1
  function zoom(next: number) {
    const el = holder.current
    const box = canvas.current?.getBoundingClientRect()
    if (!el || !box) return
    if (next <= 1) {
      setFrame(undefined)
      setHand(false)
      return
    }
    const x = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth
    const y = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight
    setFrame({
      level: Math.min(5, next),
      width: frame?.width ?? box.width,
      height: frame?.height ?? el.clientHeight,
      x,
      y,
    })
  }
  useLayoutEffect(() => {
    const el = holder.current
    if (!el) return
    el.scrollLeft = frame ? frame.x * el.scrollWidth - el.clientWidth / 2 : 0
    el.scrollTop = frame ? frame.y * el.scrollHeight - el.clientHeight / 2 : 0
  }, [frame])
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (!hand || !holder.current || !e.isPrimary || e.button !== 0) return false
    e.currentTarget.setPointerCapture(e.pointerId)
    pan.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: holder.current.scrollLeft,
      top: holder.current.scrollTop,
    }
    return true
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const p = pan.current
    if (!p || p.id !== e.pointerId || !holder.current) return false
    holder.current.scrollLeft = p.left + p.x - e.clientX
    holder.current.scrollTop = p.top + p.y - e.clientY
    return true
  }
  function finish(e: PointerEvent<HTMLCanvasElement>) {
    if (pan.current?.id === e.pointerId) pan.current = null
  }
  const controls = (
    <div className="photo-zoom">
      <button
        type="button"
        title="Déplacer la photo"
        aria-label="Déplacer la photo"
        disabled={!frame}
        aria-pressed={hand}
        onClick={() => setHand(!hand)}
      >
        <Hand size={16} />
      </button>
      <button
        type="button"
        aria-label="Réduire la photo"
        disabled={!frame}
        onClick={() => zoom(level - 1)}
      >
        <ZoomOut size={16} />
      </button>
      <button
        type="button"
        aria-label="Ajuster à la fenêtre"
        title="Ajuster à la fenêtre"
        disabled={!frame}
        onClick={() => zoom(1)}
      >
        {level}×
      </button>
      <button
        type="button"
        aria-label="Agrandir la photo"
        disabled={level >= 5}
        onClick={() => zoom(level + 1)}
      >
        <ZoomIn size={16} />
      </button>
    </div>
  )
  return {
    holder,
    controls,
    start,
    move,
    finish,
    hand,
    draw: () => setHand(false),
    active: !!frame,
    style: frame ? { height: frame.height } : undefined,
    photo: frame ? { width: frame.width * frame.level } : undefined,
  }
}
