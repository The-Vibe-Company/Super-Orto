import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Box, Moon, Pause, Play, RotateCcw, Sun } from 'lucide-react'
import { start as light, type Viewer } from '../immersion/motion'
import { still } from '../immersion/draw'
import { frame, lookup, poster, rooms, type Choice } from '../maquette/places'
import { position, start, type Controller, type Phase } from '../maquette/stage'
import type { Edition } from './edition'
import { findSlide, roomSlide, serial } from './sequence'

type Visit = { edition: Edition; visit: (index: number) => void }
export function Opening({ edition, visit }: { edition: Edition; visit: (index: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null),
    area = useRef<HTMLDivElement>(null)
  const engine = useRef<Viewer | null>(null)
  const [live, set] = useState(false)
  const [play, playing] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (!ref.current || !area.current) return
    try {
      engine.current = light(ref.current, area.current, { ...still, time: 0.2 }, play, {
        status: (phase) => set(phase === 'live'),
        playing,
        at: () => {},
      })
    } catch {
      set(false)
    }
    return () => {
      engine.current?.dispose()
      engine.current = null
    }
  }, [])
  return (
    <div className="sh-opening">
      <div className="sh-light" data-state={live ? 'live' : 'still'} ref={area}>
        <img alt="" src={edition.asset('/immersion/dent.webp')} />
        <canvas
          ref={ref}
          aria-hidden={!live}
          role="img"
          aria-label="Une dent de lumière se transforme en arcade puis en sourire."
          tabIndex={live ? 0 : -1}
        />
        {live && (
          <button
            className="sh-quiet"
            onClick={() => engine.current?.setPlay(!play)}
            aria-label={play ? 'Mettre la sculpture en pause' : 'Animer la sculpture'}
          >
            {play ? <Pause size={15} /> : <Play size={15} />}
          </button>
        )}
      </div>
      <div className="sh-copy">
        <div className="sh-over">
          <i /> Visite du cabinet Azur
        </div>
        <h1>
          Une journée
          <br />
          <em>chez Super Orto.</em>
        </h1>
        <p>
          De la réception au fauteuil, suivez le parcours d’une famille et de l’équipe qui l’accueille.
        </p>
        <div className="sh-actions">
          <button className="sh-cta" onClick={() => visit(roomSlide('plan'))}>
            <Box size={19} />
            Visiter en 3D
          </button>
          <button className="sh-glass" onClick={() => visit(findSlide('film'))}>
            <Play size={15} fill="currentColor" />
            Le film <span>32 s</span>
          </button>
        </div>
      </div>
    </div>
  )
}

function Model({ choice, edition, visit, light }: { choice: Choice; light: () => void } & Visit) {
  const canvas = useRef<HTMLCanvasElement>(null),
    host = useRef<HTMLDivElement>(null)
  const control = useRef<Controller | null>(null)
  const [phase, set] = useState<Phase>('loading')
  const current = useRef(choice)
  const visible = phase === 'live'
  const [stillPicture, showPoster] = useState(() => poster(choice))
  useLayoutEffect(() => {
    current.current = choice
    control.current?.select(choice)
    if (!visible && host.current) {
      showPoster(poster(choice))
      position(host.current, frame(choice))
    }
  }, [choice.place, choice.evening, visible])
  useEffect(() => {
    if (!canvas.current || !host.current) return
    const root = host.current
    const scene = start(canvas.current, current.current, set, (view) => position(root, view))
    control.current = scene
    return () => {
      scene.dispose()
      control.current = null
    }
  }, [])
  return (
    <div className="sh-model" data-state={phase}>
      <div ref={host} className="sh-azur" data-overview={choice.place === 'plan'}>
        <div className="pv-shadow" />
        <img alt={visible ? '' : 'Maquette du cabinet Azur'} src={edition.asset(stillPicture)} />
        <canvas
          ref={canvas}
          role="slider"
          aria-label="Rotation de la maquette"
          aria-valuenow={28}
          aria-valuemin={1}
          aria-valuemax={89}
          aria-hidden={!visible}
          tabIndex={visible ? 0 : -1}
        />
        <div hidden={choice.place !== 'plan'}>
          {rooms.map((room, i) => (
            <button
              key={room.slug}
              data-pv-pin={room.slug}
              aria-label={'Visiter ' + room.label}
              onClick={() => visit(roomSlide(room.slug))}
            >
              {serial(i)}
            </button>
          ))}
        </div>
      </div>
      <div className="sh-lights">
        <button className="sh-glass" onClick={light}>
          {choice.evening ? <Sun size={16} /> : <Moon size={16} />}
          {choice.evening ? 'Passer au jour' : 'Passer au soir'}
        </button>
        {visible && (
          <button
            className="sh-quiet"
            aria-label="Recentrer la maquette"
            onClick={() => control.current?.reset()}
          >
            <RotateCcw size={16} />
          </button>
        )}
      </div>
    </div>
  )
}
export function Cabinet({
  choice,
  light,
  edition,
  visit,
}: Visit & { choice: Choice; light: () => void }) {
  const room = lookup(choice.place)
  const index = rooms.findIndex((r) => r.slug === choice.place)
  return (
    <div className="sh-cabinet">
      <div key={choice.place} className="sh-copy">
        {room ? (
          <button className="sh-over sh-return" onClick={() => visit(roomSlide('plan'))}>
            <Box size={17} />
            Plan du cabinet <span>/ {serial(index)}</span>
          </button>
        ) : (
          <div className="sh-over">
            <i /> Les quatre espaces
          </div>
        )}
        <h1>
          {room?.title[0] ?? 'Le cabinet'} <em>{room?.title[1] ?? 'en 3D.'}</em>
        </h1>
        <p>
          {room?.description ??
            'Tournez la maquette et entrez dans une pièce pour découvrir les outils de l’équipe.'}
        </p>
        <div className="sh-choices">
          {room
            ? room.actions.map(([slug, label]) => (
                <button key={slug} onClick={() => visit(findSlide(slug))}>
                  {label}
                  <ArrowUpRight size={17} />
                </button>
              ))
            : rooms.map((item, i) => (
                <button key={item.slug} onClick={() => visit(roomSlide(item.slug))}>
                  <b>{serial(i)}</b>
                  {item.label}
                  <ArrowRight size={17} />
                </button>
              ))}
        </div>
      </div>
      <Model choice={choice} light={light} visit={visit} edition={edition} />
    </div>
  )
}
