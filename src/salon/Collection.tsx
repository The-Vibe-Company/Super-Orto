import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import {
  ArrowUpRight,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  Play,
  Pause,
  Orbit,
  Sparkles,
  Layers,
  Box,
  ChevronsDownUp,
  ChevronsUpDown,
} from 'lucide-react'
import { carousel, type Phase } from '../galerie/carousel'
import { collection, wrap, type Choice, type Kind } from '../galerie/collection'
import { findSlide, seconds, sequence, serial } from './sequence'
import type { Edition } from './edition'

const jumps = {
  cabinet: ['Plan du cabinet', 'cabinet'],
  couleurs: ['En consultation', 'consultation'],
  aligneur: ['Suivi des aligneurs', 'parcours'],
  schema: ['Schéma du dossier', 'schema'],
  particules: ['Voir le cristal', 'cristal'],
} as const satisfies Record<Kind, [string, string]>
const marks = {
  cabinet: [Moon, Sun],
  couleurs: [Layers, Box],
  aligneur: [ChevronsDownUp, ChevronsUpDown],
  schema: [ChevronsUpDown, ChevronsDownUp],
  particules: [Sparkles, Sparkles],
}
const length = (seconds(sequence[findSlide('galerie')]) * 1000) / collection.length
const preferMotion = () =>
  !matchMedia('(prefers-reduced-motion: reduce)').matches &&
  !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData

export function Collection({
  edition,
  automatic,
  stop,
  first,
  jump,
}: {
  edition: Edition
  automatic: boolean
  stop: () => void
  first: Choice
  jump: (from: Choice, target: number) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const engine = useRef<ReturnType<typeof carousel> | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [playing, play] = useState(preferMotion)
  const current = useRef(first)
  const preferences = useRef(collection.map((_, i) => i === first.at && first.other))
  const [choice, select] = useState(first)
  const { at, other } = choice
  const exhibit = collection[at]
  const Icon = marks[exhibit.key][Number(other)]
  const [label, slug] = jumps[exhibit.key]
  const tint = exhibit.tints[Number(other)].map((x) => Math.round(x * 255)).join(' ')
  function show(next: Choice) {
    current.current = next
    select(next)
    engine.current?.show(next)
  }
  function choose(index: number, toggle = false) {
    stop()
    const old = current.current
    const n = wrap(index)
    const other = toggle && n === old.at ? !old.other : preferences.current[n]
    preferences.current[n] = other
    show({ at: n, other })
  }
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => play(preferMotion())
    mq.addEventListener('change', update)
    engine.current = carousel(host.current!, current.current, choose, setPhase, edition.asset)
    return () => {
      engine.current?.stop()
      engine.current = null
      mq.removeEventListener('change', update)
    }
  }, [edition.asset])
  useEffect(() => {
    engine.current?.play(playing)
  }, [playing, edition.asset])
  useEffect(() => {
    if (!automatic) return
    const timers: number[] = []
    for (let i = 0; i < collection.length; i++) {
      const home = { at: i, other: false }
      if (i === 0) show(home)
      else timers.push(window.setTimeout(() => show(home), i * length))
      timers.push(window.setTimeout(() => show({ ...home, other: true }), (i + 0.418) * length))
    }
    return () => timers.forEach((id) => clearTimeout(id))
  }, [automatic])
  function move(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return
    const n = current.current.at
    if (e.key === 'ArrowRight') choose(n + 1)
    else if (e.key === 'ArrowLeft') choose(n - 1)
    else if (e.key === 'Home') choose(0)
    else if (e.key === 'End') choose(collection.length - 1)
    else if ((e.key === ' ' || e.key === 'Enter') && e.target === host.current) choose(n, true)
    else return
    e.preventDefault()
  }
  const manual = phase === 'economy'
  return (
    <div
      className="sh-collection"
      onPointerDownCapture={stop}
      style={{ '--sphere': tint } as CSSProperties}
      data-state={phase}
      data-active={exhibit.key}
      data-other={other}
    >
      <div className="sh-stars" aria-hidden="true">
        {Array.from({ length: 43 }, (_, i) => (
          <i key={i} style={{ left: ((i * 17.248) % 100) + '%', top: ((i * 31.734) % 84) + 6 + '%' }} />
        ))}
      </div>
      <div className="sh-jewels">
        <div className="sh-over">
          <Orbit size={17} /> Galerie 3D{' '}
          <span>
            {serial(at)} / {serial(collection.length - 1)}
          </span>
        </div>
        <h1 aria-live={automatic ? 'off' : 'polite'} aria-atomic="true">
          {exhibit.title[0]} <em>{exhibit.title[1]}</em>
        </h1>
      </div>
      <div
        className="sh-sky"
        ref={host}
        role="group"
        aria-label="Explorer les objets 3D"
        tabIndex={0}
        onKeyDown={move}
      >
        <i aria-hidden="true" />
        {collection.map((o) => (
          <img key={o.key} data-orb={o.key} width="896" height="896" hidden alt="" draggable="false" />
        ))}
        <canvas width={1} height={1} aria-hidden="true" />
        <button className="sh-quiet" onClick={() => choose(at - 1)} aria-label="Objet précédent">
          <ChevronLeft size={23} />
        </button>
        <button className="sh-quiet" onClick={() => choose(at + 1)} aria-label="Objet suivant">
          <ChevronRight size={23} />
        </button>
      </div>
      <div className="sh-collection-base">
        <div className="sh-planets" role="group" aria-label="Choisir un objet" onKeyDown={move}>
          {collection.map((item, i) => (
            <button
              key={item.key}
              aria-label={item.label}
              aria-pressed={i === at}
              onClick={() => choose(i)}
            >
              <i />
            </button>
          ))}
        </div>
        <div className="sh-actions">
          {phase !== 'still' && (
            <button
              className="sh-quiet"
              aria-label={
                manual ? 'Activer la 3D' : playing ? 'Mettre la galerie en pause' : 'Animer la galerie'
              }
              disabled={phase === 'loading'}
              onClick={() => {
                stop()
                play(!playing)
              }}
            >
              {manual ? <Boxes size={16} /> : playing ? <Pause size={15} /> : <Play size={15} />}
            </button>
          )}
          <button className="sh-glass" onClick={() => choose(at, true)} aria-pressed={other}>
            <Icon size={16} />
            {exhibit.action[Number(other)]}
          </button>
          <button className="sh-cta" onClick={() => jump(choice, findSlide(slug))}>
            {label}
            <ArrowUpRight size={17} />
          </button>
        </div>
      </div>
    </div>
  )
}
