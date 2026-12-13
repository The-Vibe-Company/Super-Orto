import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Rotate3D, RotateCcw, Orbit } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Scene } from './Signature'
import type { SculptureView } from './experience'
import { useNear } from '../lib/useNear'

const materials = [
  ['Cristal', 'cristal'],
  ['Nacre', 'nacre'],
  ['Empreinte', 'empreinte'],
] as const
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)')

export function Sculpture({ report }: { report: (scene: Scene) => void }) {
  const [ref, near] = useNear<HTMLDivElement>(40)
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<SculptureView | null>(null)
  const [phase, setPhase] = useState<'poster' | 'interactive' | 'fallback'>('poster')
  const [material, setMaterial] = useState(0)
  const [auto, play] = useState(() => !reduce().matches)
  const supported = phase === 'interactive'
  const animate = auto && phase !== 'fallback'
  useEffect(() => report({ finish: material, playing: animate }), [animate, material, report])

  useEffect(() => {
    if (!near) return
    let active = true
    const mq = reduce()
    function motion() {
      play(!mq.matches)
    }
    mq.addEventListener('change', motion)
    void import('./experience')
      .then(({ mountSculpture }) => {
        if (!active || !canvas.current) return
        view.current = mountSculpture(canvas.current, setPhase, () => play(false))
      })
      .catch(() => {
        if (active) setPhase('fallback')
      })
    return () => {
      active = false
      mq.removeEventListener('change', motion)
      view.current?.stop()
      view.current = null
    }
  }, [near])
  useEffect(() => {
    view.current?.play(animate)
    view.current?.finish(material)
  }, [material, animate, phase])

  return (
    <div
      ref={ref}
      className={'sculpture finish-' + material + (animate ? '' : ' still')}
      data-state={phase}
    >
      <div className="sculpture-art">
        <div className="prism-halo" />
        <div className="prism-dust" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="prism-shape">
          <picture>
            {(supported || material === 0) && (
              <source media="(max-width: 580px)" srcSet="/cristal-mini.webp" />
            )}
            <img
              src={'/' + materials[supported ? 0 : material][1] + '.webp'}
              alt={supported ? '' : 'Sculpture d’une molaire en trois dimensions'}
              width="1280"
              height="1280"
              fetchPriority="high"
              draggable="false"
            />
          </picture>
          <canvas
            aria-hidden={!supported}
            role="slider"
            aria-label="Rotation de la dent en 3D"
            aria-valuenow={0}
            aria-valuemin={0}
            aria-valuemax={359}
            tabIndex={supported ? 0 : -1}
            width={600}
            height={600}
            ref={canvas}
          />
        </div>
      </div>
      <div className="prism-tools">
        <div className="prism-finishes" role="group" aria-label="Matière de la sculpture">
          {materials.map(([title], i) => (
            <button
              key={title}
              aria-label={title}
              aria-pressed={material === i}
              onClick={() => setMaterial(i)}
            >
              <i /> <span>{title}</span>
            </button>
          ))}
        </div>
        {supported && (
          <>
            <button
              className="prism-play"
              onClick={() => play(!auto)}
              aria-label={auto ? 'Mettre l’animation en pause' : 'Animer la dent'}
            >
              {auto ? <Pause size={15} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
            </button>
            <button
              className="prism-reset"
              onClick={() => view.current?.reset()}
              aria-label="Réinitialiser la rotation"
            >
              <RotateCcw size={16} />
            </button>
          </>
        )}
        <Link className="prism-immersion" to="/immersion" aria-label="Immersion 3D" title="Immersion 3D">
          <Orbit size={19} />
          <span>Immersion</span>
        </Link>
      </div>
      {supported && (
        <span className="prism-hint">
          <Rotate3D size={17} /> Glissez pour tourner
        </span>
      )}
    </div>
  )
}
