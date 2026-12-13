import {
  memo,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { CircleDashed, Focus, PencilLine, Redo2, Trash2, Undo2, Check } from 'lucide-react'
import '../styles/explain.css'

const tools = [
  ['light', 'Pointeur', Focus],
  ['pencil', 'Crayon', PencilLine],
  ['circle', 'Cercle', CircleDashed],
] as const
const colors = [
  ['Corail', '#ff405a'],
  ['Bleu', '#0f6cff'],
  ['Menthe', '#00e6b5'],
  ['Soleil', '#ffca29'],
] as const
type Point = { x: number; y: number }
type Tool = (typeof tools)[number][0]
type Line = { tool: Exclude<Tool, 'light'>; points: Point[]; color: string; radius: number }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
function path(points: Point[]) {
  const [a, ...rest] = points
  if (!rest.length) return 'M' + a.x + ' ' + a.y + 'l0.01 0'
  let d = 'M' + a.x + ' ' + a.y
  for (let i = 1; i < rest.length; i++) {
    const p = rest[i - 1],
      q = rest[i]
    d += 'Q' + p.x + ' ' + p.y + ' ' + (p.x + q.x) / 2 + ' ' + (p.y + q.y) / 2
  }
  const last = rest.at(-1)!
  return d + 'L' + last.x + ' ' + last.y
}
const Mark = memo(function Mark({ line }: { line: Line }) {
  const first = line.points[0]
  if (line.tool === 'circle') {
    const r = distance(first, line.points.at(-1)!)
    return <circle cx={first.x} cy={first.y} r={r < 5 ? line.radius : r} stroke={line.color} />
  }
  return <path d={path(line.points)} stroke={line.color} />
})

// A separate SVG layer is mounted only on the current, stationary frame. It
// never receives patient data, a source image, a URL or a persistence callback.
export function Explain({ dock }: { dock: HTMLDivElement }) {
  const layer = useRef<SVGSVGElement>(null)
  const [tool, choose] = useState<Tool>('light')
  const [color, tint] = useState<string>(colors[0][1])
  const [history, save] = useState<Line[]>([])
  const [count, display] = useState(0)
  const [draft, draw] = useState<Line>()
  const [point, pointAt] = useState<Point>()
  const [radius, size] = useState(42)
  const [resized, resize] = useState(false)
  const finger = useRef<number | null>(null)
  const keyboard = useRef(false)
  const id = useId()
  const hints = useId()
  const current = useRef<Line | undefined>(undefined)
  function discard() {
    current.current = undefined
    finger.current = null
    keyboard.current = false
    draw(undefined)
  }
  function clear() {
    discard()
    save([])
    display(0)
    pointAt(undefined)
  }
  useLayoutEffect(() => {
    const target = layer.current!
    target.focus({ preventScroll: true })
    let width = target.clientWidth,
      height = target.clientHeight
    const observer = new ResizeObserver(() => {
      if (Math.abs(width - target.clientWidth) < 2 && Math.abs(height - target.clientHeight) < 2) return
      // The WebGL camera or photo layout may have changed. Never keep a mark
      // over a different tooth when turning the tablet or entering full screen.
      width = target.clientWidth
      height = target.clientHeight
      clear()
      resize(true)
    })
    observer.observe(target)
    return () => observer.disconnect()
  }, [])
  function commit() {
    const line = current.current
    if (line) {
      const next = [...history.slice(0, count), line].slice(-60)
      save(next)
      display(next.length)
    }
    discard()
  }
  function location(x: number, y: number) {
    const node = layer.current!
    return {
      x: Math.max(0, Math.min(node.clientWidth, Math.round(x))),
      y: Math.max(0, Math.min(node.clientHeight, Math.round(y))),
    }
  }
  function fromEvent(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    return location(event.clientX - box.x, event.clientY - box.y)
  }
  function begin(p: Point) {
    resize(false)
    pointAt(p)
    if (tool === 'light') return
    const line = { tool, points: [p], color, radius }
    current.current = line
    draw(line)
  }
  function move(p: Point) {
    pointAt(p)
    const line = current.current
    if (!line || distance(line.points.at(-1)!, p) < 1.4) return
    if (line.tool === 'pencil' && line.points.length >= 2500) return
    const next = { ...line, points: line.tool === 'circle' ? [line.points[0], p] : [...line.points, p] }
    current.current = next
    draw(next)
  }
  function navigate(e: KeyboardEvent<SVGSVGElement>) {
    const { key } = e
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const center = point ?? location(e.currentTarget.clientWidth / 2, e.currentTarget.clientHeight / 2)
    if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(key)) {
      e.preventDefault()
      e.stopPropagation()
      const unit = e.shiftKey ? 2 : 10
      move(
        location(
          center.x + (key === 'ArrowLeft' ? -unit : key === 'ArrowRight' ? unit : 0),
          center.y + (key === 'ArrowUp' ? -unit : key === 'ArrowDown' ? unit : 0),
        ),
      )
    } else if (key === 'Enter' || key === ' ') {
      e.preventDefault()
      if (e.repeat) return
      if (keyboard.current) {
        commit()
        return
      }
      if (tool === 'light') {
        pointAt(point ? undefined : center)
        return
      }
      begin(center)
      if (tool === 'circle') commit()
      else keyboard.current = true
    } else if (['-', '+', '='].includes(key)) {
      e.preventDefault()
      size(Math.max(12, Math.min(150, radius + (key === '-' ? -6 : 6))))
    }
  }
  function step(n: number) {
    discard()
    display((c) => Math.min(history.length, Math.max(0, c + n)))
  }
  useLayoutEffect(() => {
    function key(e: globalThis.KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || !(e.ctrlKey || e.metaKey)) return
      const k = e.key.toLowerCase()
      if (k === 'z' || k === 'y') {
        e.preventDefault()
        step(k === 'y' || e.shiftKey ? 1 : -1)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [history.length])
  function onTool(next: Tool) {
    discard()
    choose(next)
    pointAt(undefined)
    layer.current?.focus({ preventScroll: true })
  }
  const cue =
    tool === 'light'
      ? 'Déplacez le pointeur sur un détail.'
      : tool === 'pencil'
        ? 'Dessinez sur la vue.'
        : 'Touchez pour entourer ou glissez pour agrandir.'
  return (
    <>
      <svg
        ref={layer}
        className={'explain-layer ' + tool}
        tabIndex={0}
        role="img"
        aria-label="Calque de présentation temporaire"
        aria-describedby={hints}
        onKeyDown={navigate}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary || finger.current !== null) return
          e.stopPropagation()
          e.currentTarget.setPointerCapture(e.pointerId)
          if (keyboard.current) commit()
          finger.current = e.pointerId
          begin(fromEvent(e))
        }}
        onPointerMove={(e) => {
          if (!e.isPrimary || keyboard.current) return
          if (e.pointerId === finger.current) move(fromEvent(e))
          else if (finger.current === null && e.pointerType !== 'touch') pointAt(fromEvent(e))
        }}
        onPointerUp={(e) => {
          if (e.pointerId !== finger.current) return
          move(fromEvent(e))
          commit()
          if (e.pointerType === 'touch' && tool !== 'light') pointAt(undefined)
        }}
        onPointerCancel={(e) => {
          if (finger.current === e.pointerId) {
            discard()
            pointAt(undefined)
          }
        }}
        onLostPointerCapture={(e) => {
          if (finger.current === e.pointerId) discard()
        }}
        onPointerLeave={(e) => {
          if (!keyboard.current && finger.current === null && e.pointerType !== 'touch')
            pointAt(undefined)
        }}
        onBlur={() => {
          if (keyboard.current) commit()
        }}
      >
        <defs>
          <mask id={id}>
            <rect width="100%" height="100%" fill="white" />
            {point && <circle cx={point.x} cy={point.y} r={radius} fill="black" />}
          </mask>
        </defs>
        <g className="explain-lines">
          {history.slice(0, count).map((line, i) => (
            <Mark key={i} line={line} />
          ))}
          {draft && <Mark line={draft} />}
        </g>
        {point && tool === 'light' && (
          <rect width="100%" height="100%" fill="#020927" fillOpacity=".42" mask={'url(#' + id + ')'} />
        )}
        {point && (
          <g className="explain-spot" transform={'translate(' + point.x + ' ' + point.y + ')'}>
            {tool === 'light' && (
              <>
                <circle r={radius + 3} fill="none" stroke="#fff" strokeWidth="2" />
                <circle r={radius} fill="none" stroke={color} strokeWidth="4" />
              </>
            )}
            {tool === 'circle' && !draft && (
              <circle r={radius} stroke={color} strokeDasharray="5 6" strokeWidth="2.5" fill="none" />
            )}
            <circle r={tool === 'light' ? 6 : 4.5} fill={color} stroke="white" strokeWidth={2} />
          </g>
        )}
      </svg>
      {createPortal(
        <>
          <div className="explain-tools" role="group" aria-label="Outils temporaires">
            {tools.map(([key, name, Icon]) => (
              <button
                type="button"
                aria-pressed={tool === key}
                aria-label={name}
                title={name}
                onClick={() => onTool(key)}
                key={key}
              >
                <Icon size={17} />
                <span>{name}</span>
              </button>
            ))}
            <i />
            {colors.map(([name, ink]) => (
              <button
                className="explain-color"
                type="button"
                key={ink}
                aria-label={'Couleur ' + name}
                title={name}
                aria-pressed={color === ink}
                onClick={() => {
                  tint(ink)
                  layer.current?.focus({ preventScroll: true })
                }}
              >
                <b style={{ background: ink }}>{ink === color && <Check size={13} />}</b>
              </button>
            ))}
            <i />
            <button
              type="button"
              aria-label="Annuler le tracé"
              title="Annuler le tracé"
              disabled={!count}
              onClick={() => step(-1)}
            >
              <Undo2 size={17} />
            </button>
            <button
              type="button"
              aria-label="Rétablir le tracé"
              title="Rétablir le tracé"
              disabled={count === history.length}
              onClick={() => step(1)}
            >
              <Redo2 size={17} />
            </button>
            <button
              type="button"
              aria-label="Effacer les tracés temporaires"
              title="Effacer les tracés temporaires"
              disabled={!count}
              onClick={clear}
            >
              <Trash2 size={17} />
            </button>
          </div>
          <span className="sr-only" id={hints}>
            Déplacez le pointeur avec les flèches. Entrée pose un cercle ou commence et termine un trait.
            Plus et moins règlent le rayon. Les tracés restent sur cet écran jusqu’à sa fermeture.
          </span>
          <span className="sr-only" role="status">
            {resized ? 'Cadrage modifié, calque effacé. ' : ''}
            {cue} {count} tracé{count > 1 ? 's' : ''}.
          </span>
        </>,
        dock,
      )}
    </>
  )
}
