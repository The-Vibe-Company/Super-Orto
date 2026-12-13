import { camera, type Point, type View } from './camera'

// The base in azur.pack spans 11.83 × 8.90 architectural metres. It measures
// 36 × 27.1 cm in the two mobile assets. Work in the renderer's 1 : .742 frame.
type ScreenPoint = { x: number; y: number }
const radius = 5.915,
  depth = 4.45,
  floor = -0.51
function corners(w: number, d: number): Point[] {
  return [
    [-w, floor, d],
    [w, floor, d],
    [w, floor, -d],
    [-w, floor, -d],
  ]
}
function line(group: SVGGElement, a: ScreenPoint, b: ScreenPoint, centimetres: number, k: number) {
  const u = b.x - a.x,
    v = b.y - a.y,
    n = Math.hypot(u, v)
  const dx = -v / n,
    dy = u / n
  const p = (s: number, offset: number) => [a.x + u * s + dx * offset, a.y + v * s + dy * offset]
  // The label stays horizontal. Project its capsule onto the outward normal.
  const inset = (21 + Math.abs(dx) * 33) * k + 11
  let d = 'M' + p(0, inset) + 'L' + p(1, inset)
  for (let i = 0; i < Math.floor(centimetres); i++) {
    const s = i / centimetres
    const length = i === 0 ? 19 : i % 5 === 0 ? 9 : 4
    d += 'M' + p(s, inset - length) + 'L' + p(s, inset + (i === 0 ? 9 : 0))
  }
  d += 'M' + p(1, inset - 19) + 'L' + p(1, inset + 9)
  group.querySelector('path')!.setAttribute('d', d)
  const center = p(0.5, inset)
  group.querySelector('g')!.setAttribute('transform', 'translate(' + center + ') scale(' + k + ')')
}
export function placeFootprint(plane: SVGSVGElement, view: View) {
  const { project } = camera(view, 1000, 742)
  const footprint = corners(radius, depth).map(project)
  const contact = corners(radius - 0.13, depth - 0.115).map(project)
  const points = contact.map(({ x, y }) => x + ',' + y).join(' ')
  for (const node of plane.querySelectorAll('polygon')) node.setAttribute('points', points)
  const scale = Math.min(1.85, Math.max(0.82, 488 / Math.max(1, plane.clientWidth)))
  const ticks = plane.querySelectorAll<SVGGElement>('.mn-dim')
  line(ticks[0], footprint[0], footprint[1], 36, scale)
  line(ticks[1], footprint[1], footprint[2], 27.1, scale)
}

export function Footprint({ plane }: { plane: React.RefObject<SVGSVGElement | null> }) {
  return (
    <svg viewBox="0 0 1000 742" aria-hidden="true" className="mn-plane" ref={plane}>
      <polygon className="mn-cast" />
      <polygon className="mn-shadow" />
      <polygon className="mn-contact" />
      {['36 cm', '27,1 cm'].map((text) => (
        <g className="mn-dim" key={text}>
          <path />
          <g>
            <rect x={-54} y={-21} rx={21} width={108} height={42} />
            <text y={1} dominantBaseline="middle" textAnchor="middle">
              {text}
            </text>
          </g>
        </g>
      ))}
    </svg>
  )
}
