import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Rotate3D, Sparkle, X } from 'lucide-react'
import { marks, toothNumbers, type Marking } from '../../shared/clinical'
import type { Angle, TeethScene } from './scene'
import { Plan } from './Plan'
import './chart.css'

const views: [Angle, string, string][] = [
  ['perspective', '3/4', '3/4 · Vue en perspective'],
  ['front', 'Face', 'Vue de face'],
  ['spread', 'Ouvert', 'Ouvert · Vue des deux arcades'],
  ['upper', 'Haut', 'Haut · Isoler l’arcade supérieure'],
  ['lower', 'Bas', 'Bas · Isoler l’arcade inférieure'],
]
type Props = {
  temporary: boolean
  initialAngle?: Angle
  map: Map<number, { marking: Marking }>
  last?: number
  selected: number[]
  toggle: (n: number) => void
  clear: () => void
}
export function Chart3D({
  temporary,
  map,
  selected,
  toggle,
  clear,
  last,
  initialAngle = 'perspective',
}: Props) {
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<TeethScene>(null)
  const [view, setView] = useState<Angle | null>(initialAngle)
  const [point, setPoint] = useState<number | null>(null)
  const [phase, setPhase] = useState<'wait' | 'ready' | 'off'>('wait')
  const input = useRef(toggle)
  useEffect(() => {
    input.current = toggle
  }, [toggle])
  useEffect(() => {
    let active = true
    const lost = () => {
      if (active) {
        setPoint(null)
        setPhase('off')
        scene.current?.stop()
        scene.current = null
      }
    }
    void import('./scene')
      .then(({ startChart }) => {
        if (!active || !host.current) return
        scene.current = startChart(host.current, temporary, initialAngle, {
          hover: setPoint,
          toggle: (n) => input.current(n),
          manual: () => setView(null),
          lost,
        })
        setView(initialAngle)
        setPhase('ready')
      })
      .catch(lost)
    return () => {
      active = false
      scene.current?.stop()
      scene.current = null
    }
  }, [temporary, initialAngle])
  useEffect(() => {
    if (phase === 'ready')
      scene.current?.update({
        selected,
        map: new Map(Array.from(map, ([n, e]) => [n, e.marking])),
        highlight: point,
      })
  }, [selected, map, point, phase])
  function move(a: Angle) {
    setPoint(null)
    setView(a)
    scene.current?.show(a)
  }
  const recent = selected.at(-1) ?? last
  function reveal(n: number) {
    const hidden = scene.current?.hiddenArch(n)
    if (hidden) move(hidden)
  }
  useEffect(() => {
    if (!recent || phase !== 'ready') return
    reveal(recent)
  }, [recent, phase])
  const numbers = toothNumbers(temporary),
    perSide = numbers.length / 4
  const n = point ?? recent,
    entry = n ? map.get(n) : null
  const label = n ? 'Dent ' + n + (entry ? ' · ' + marks[entry.marking].label : '') : ''
  if (phase === 'off')
    return (
      <div className="oto" data-state="off">
        <p className="oto-off" role="status">
          La 3D est indisponible sur cet appareil. Vous pouvez continuer sur le plan.
        </p>
        <Plan selected={selected} map={map} temporary={temporary} toggle={toggle} clear={clear} />
      </div>
    )
  return (
    <div className="oto" data-state={phase}>
      <div className="oto-scene">
        <div className="oto-canvas" ref={host} />
        <div className="oto-badge">
          <Rotate3D size={16} /> {phase === 'wait' ? 'Préparation…' : label || 'Glissez pour tourner'}
        </div>
        {!!selected.length && (
          <button
            type="button"
            className="oto-clear"
            onClick={clear}
            aria-label={'Désélectionner les dents (' + selected.length + ')'}
          >
            <b>{selected.length}</b>
            <X size={15} />
          </button>
        )}
        <div className="oto-angles" role="group" aria-label="Angle du schéma">
          {views.map(([a, title, desc]) => (
            <button
              type="button"
              disabled={phase === 'wait'}
              key={a}
              aria-label={desc}
              title={desc}
              aria-pressed={a === view}
              onClick={() => move(a)}
            >
              {title}
            </button>
          ))}
        </div>
      </div>
      <div className="oto-controls" data-compact={temporary}>
        <div className="oto-side">
          <span>Droite</span>
          <span>Gauche</span>
        </div>
        <div className="oto-rail" role="group" aria-label="Dents du patient">
          {['Haut · D', 'Haut · G', 'Bas · D', 'Bas · G'].map((zone, i) => (
            <div
              className="oto-zone"
              key={zone}
              role="group"
              aria-label={
                (i < 2 ? 'En haut' : 'En bas') + (i % 2 ? ' à gauche' : ' à droite') + ' du patient'
              }
            >
              <span aria-hidden="true">{zone}</span>
              {numbers.slice(i * perSide, (i + 1) * perSide).map((tooth) => {
                const item = map.get(tooth)
                const tag = item && marks[item.marking]
                const caption = 'Dent ' + tooth + (tag ? ' · ' + tag.label : '')
                return (
                  <button
                    key={tooth}
                    type="button"
                    aria-label={caption}
                    title={caption}
                    aria-pressed={selected.includes(tooth)}
                    onClick={() => {
                      // Re-selecting the same number still has to bring its arch back.
                      reveal(tooth)
                      toggle(tooth)
                    }}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setPoint(tooth)
                    }}
                    onPointerLeave={() => setPoint(null)}
                    onFocus={() => setPoint(tooth)}
                    onBlur={() => setPoint(null)}
                    style={{ '--oto-bg': tag?.fill, '--oto-fg': tag?.color } as CSSProperties}
                    className={point === tooth ? 'over' : ''}
                  >
                    {tooth}
                    {tag && <i />}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <p className="oto-note">
        <Sparkle size={13} /> Schéma illustratif · Numérotation FDI
      </p>
    </div>
  )
}
