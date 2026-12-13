import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Pause, Play, RotateCcw, Gem, ChevronsDownUp, ChevronsUpDown } from 'lucide-react'
import { finishes } from '../../shared/crystal'
import type { LayerState, SculptureView } from '../prism/experience'
import type { Edition } from './edition'

const materials = ['Cristal', 'Nacre', 'Empreinte']
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)')

export function Crystal({
  edition,
  automatic,
  stop,
}: {
  edition: Edition
  automatic: boolean
  stop: () => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const engine = useRef<SculptureView | null>(null)
  const [phase, set] = useState<'loading' | 'live' | 'still'>('loading')
  const [layers, cut] = useState<LayerState>('idle')
  const [playing, play] = useState(() => !reduce().matches)
  const [finish, apply] = useState(0)
  const [gap, open] = useState(automatic ? 0 : 100)
  const active = phase === 'live'
  const value = phase === 'still' ? Math.round(gap / 10) * 10 : gap
  const path = (value ? '/lamelles/' : '/') + finishes[finish] + (value ? '-' + value : '') + '.webp'
  function separate(percent: number, direct = false) {
    open(percent)
    if (engine.current) engine.current.lift(percent / 100, direct)
  }
  useEffect(() => {
    let mounted = true
    const media = reduce()
    const preference = () => play(!media.matches)
    media.addEventListener('change', preference)
    const fallback = () => {
      if (!mounted) return
      engine.current?.stop()
      engine.current = null
      set('still')
    }
    void import('../prism/experience')
      .then(({ mountSculpture }) => {
        if (!mounted || !ref.current) return
        engine.current = mountSculpture(
          ref.current,
          (status) => (status === 'interactive' ? set('live') : fallback()),
          () => play(false),
          (state) => {
            cut(state)
            if (state === 'error') fallback()
          },
        )
      })
      .catch(fallback)
    return () => {
      mounted = false
      media.removeEventListener('change', preference)
      engine.current?.stop()
      engine.current = null
    }
  }, [])
  useEffect(() => {
    if (active) engine.current?.lift(gap / 100)
  }, [active])
  useEffect(() => {
    if (!active) return
    engine.current?.play(playing)
    engine.current?.finish(finish)
  }, [active, playing, finish])
  useEffect(() => {
    if (!automatic) return
    apply(0)
    engine.current?.reset()
    separate(0)
    const timers = [
      window.setTimeout(() => separate(100), 1200),
      window.setTimeout(() => apply(1), 3100),
      window.setTimeout(() => separate(24), 4680),
      window.setTimeout(() => apply(2), 6200),
      window.setTimeout(() => separate(100), 7700),
      window.setTimeout(() => apply(0), 9500),
      window.setTimeout(() => separate(0), 11200),
    ]
    return () => timers.forEach((timer) => clearTimeout(timer))
  }, [automatic])

  return (
    <div
      className="sh-crystal"
      data-state={phase}
      data-finish={finish}
      data-layers={layers}
      onKeyDownCapture={(e) => {
        if (
          !e.altKey &&
          !e.ctrlKey &&
          !e.metaKey &&
          [
            'ArrowLeft',
            'ArrowUp',
            'ArrowDown',
            'ArrowRight',
            'PageUp',
            'PageDown',
            'Enter',
            ' ',
            'Home',
            'End',
          ].includes(e.key)
        )
          stop()
      }}
      onPointerDownCapture={stop}
    >
      <div className="sh-copy">
        <div className="sh-over">
          <Gem size={18} /> La signature Super Orto
        </div>
        <h1>
          Tout se met <em>en place.</em>
        </h1>
        <p>
          {phase === 'still'
            ? 'Découvrez les onze lamelles du cristal en images et jouez avec leur écartement.'
            : 'Faites tourner le cristal. Réunissez ses onze lamelles et changez de matière.'}
        </p>
      </div>
      <div className="sh-gem">
        <div className="sh-prism">
          <img alt="" className="sh-tail" src={edition.asset('/sillage.webp')} />
          <div className="sh-coil" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          {!active && (
            <img
              className="sh-still"
              alt="Molaire sculptée en onze lamelles"
              src={edition.asset(phase === 'still' ? path : '/cristal.webp')}
              draggable="false"
            />
          )}
          <canvas
            aria-label="Rotation de la dent en 3D"
            role="slider"
            aria-valuenow={0}
            aria-valuemin={0}
            aria-valuemax={359}
            aria-hidden={!active}
            tabIndex={active ? 0 : -1}
            width={600}
            height={600}
            ref={ref}
          />
        </div>
      </div>
      <div className="sh-lab">
        <div className="sh-finishes" role="group" aria-label="Matière de la sculpture">
          {materials.map((mat, index) => (
            <button
              key={mat}
              aria-pressed={index === finish}
              onClick={() => {
                stop()
                apply(index)
              }}
            >
              <i />
              {mat}
            </button>
          ))}
        </div>
        <div className="sh-openness">
          <input
            aria-label="Écartement des lamelles"
            aria-valuetext={value + ' %'}
            type="range"
            min="0"
            max="100"
            step={phase === 'still' ? 10 : 1}
            value={value}
            onChange={(event) => {
              stop()
              separate(event.target.valueAsNumber, true)
            }}
            style={{ '--open': value + '%' } as CSSProperties}
          />
          <span aria-hidden="true">{value} %</span>
        </div>
        <div className="sh-actions">
          <button
            className="sh-cta"
            onClick={() => {
              stop()
              separate(value ? 0 : 100)
            }}
          >
            {value ? (
              <>
                <ChevronsDownUp size={19} /> Réunir les lamelles
              </>
            ) : (
              <>
                <ChevronsUpDown size={19} />
                Déployer le cristal
              </>
            )}
          </button>
          {active && (
            <>
              <button
                className="sh-quiet"
                onClick={() => {
                  stop()
                  play(!playing)
                }}
                aria-label={playing ? 'Mettre le cristal en pause' : 'Animer le cristal'}
              >
                {playing ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button
                className="sh-quiet"
                onClick={() => {
                  stop()
                  engine.current?.reset()
                }}
                aria-label="Réinitialiser la rotation"
              >
                <RotateCcw size={16} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
