import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  Link2,
  Maximize2,
  Moon,
  Rotate3D,
  RotateCcw,
  Scan,
  Sun,
  X,
} from 'lucide-react'
import {
  rooms,
  arrival,
  address,
  frame,
  lookup,
  poster,
  type Choice,
  type Place,
  type RoomName,
} from './places'
import { position, start, type Controller, type Phase } from './stage'
import { miniatureAddress } from './miniature'
import '../styles/pavilion.css'

export type Entry = { label: string; icon?: ReactNode } & ({ href: string } | { run: () => void })
export type CabinetMap = Record<RoomName, { signal: string; actions: Entry[]; description: string }>
type Props = { choice?: Choice; onChange?: (choice: Choice) => void; cabinet?: CabinetMap }
const numerals = ['01', '02', '03', '04']
function saveData() {
  const info = navigator as Navigator & { connection?: { saveData?: boolean } }
  return !!info.connection?.saveData || matchMedia('(prefers-reduced-data: reduce)').matches
}
export default function Pavilion({ choice, onChange, cabinet }: Props) {
  const standalone = !!choice && !cabinet
  const [own, remember] = useState(() => arrival(''))
  const value = choice ?? own
  const current = useRef(value)
  const { place, evening } = value
  const root = useRef<HTMLElement>(null)
  const model = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const controller = useRef<Controller | null>(null)
  const back = useRef<HTMLButtonElement>(null)
  const opening = useRef<HTMLButtonElement>(null)
  const [enabled, enable] = useState(() => !saveData())
  const [phase, setPhase] = useState<Phase>(enabled ? 'loading' : 'economy')
  const [copy, setCopy] = useState('')
  const [highlight, point] = useState<RoomName | null>(null)
  const room = lookup(place)
  const index = rooms.findIndex((r) => r.slug === place)
  const Heading = standalone || cabinet ? 'h1' : 'h2'
  const live = phase === 'live'
  const [still, hold] = useState(() => poster(value))
  const source = !live ? poster(value) : still
  const [focus, setFocus] = useState<'back' | 'room' | null>(null)
  const last = useRef<RoomName>(room?.slug ?? 'reception')
  const cabinetRoom = room && cabinet?.[room.slug]
  const actions: Entry[] =
    cabinetRoom?.actions ??
    room?.actions.map(([slug, label]) => ({ label, href: '/demo?module=' + slug })) ??
    []
  useLayoutEffect(() => {
    current.current = { place, evening }
    controller.current?.select(current.current)
    if (!live && model.current) {
      hold(poster(current.current))
      position(model.current, frame(current.current))
    }
  }, [place, evening, live])
  useEffect(() => {
    if (!canvas.current || !model.current || !enabled) return
    const element = model.current
    const scene = start(canvas.current, current.current, setPhase, (view) => position(element, view))
    controller.current = scene
    return () => {
      scene.dispose()
      controller.current = null
    }
  }, [enabled])
  useEffect(() => {
    if (copy !== 'ok') return
    const t = setTimeout(() => setCopy(''), 2600)
    return () => clearTimeout(t)
  }, [copy])
  useLayoutEffect(() => {
    if (!focus) return
    const target = focus === 'back' ? back.current : opening.current
    if (!target) return
    target.focus({ preventScroll: true })
    setFocus(null)
  }, [focus, place])
  function update(next: Choice) {
    setCopy('')
    point(null)
    if (onChange) onChange(next)
    else remember(next)
  }
  function visit(destination: Place, keyboard = false) {
    if (destination !== 'plan') last.current = destination
    if (keyboard || destination === 'plan' || place === 'plan')
      setFocus(destination === 'plan' ? 'room' : 'back')
    update({ place: destination, evening })
    const element = root.current
    if (!element || keyboard) return
    const box = element.getBoundingClientRect()
    if (box.y < -38 || box.y > window.innerHeight * 0.26) {
      element.scrollIntoView({
        block: 'start',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    }
  }
  function advance(step: number) {
    visit(rooms[(index + step + rooms.length) % rooms.length].slug)
  }
  async function share() {
    const link = location.origin + address(value)
    try {
      await navigator.clipboard.writeText(link)
      setCopy('ok')
    } catch {
      setCopy(link)
    }
  }
  const title = room?.title ?? (cabinet ? ['Le cabinet', 'aujourd’hui.'] : ['Poussez', 'la porte.'])
  return (
    <section
      ref={root}
      aria-label={cabinet ? 'Plan du cabinet' : 'Visite du cabinet en 3D'}
      className={'pavilion ' + (standalone ? 'pv-page' : cabinet ? 'pv-work' : 'pv-landing')}
      data-state={phase}
      data-place={place}
      data-mode={evening ? 'soir' : 'jour'}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        if (copy) {
          setCopy('')
          e.stopPropagation()
        } else if (room) {
          visit('plan', true)
          e.stopPropagation()
        } else controller.current?.reset()
      }}
    >
      <div className="pv-orbit" aria-hidden="true" />
      <div className="pv-shell">
        <div className="pv-intro">
          {room ? (
            <div className="pv-switch">
              <button ref={back} className="pv-return" onClick={(e) => visit('plan', e.detail === 0)}>
                <Grid2X2 size={16} />
                Vue d’ensemble
              </button>
              <span>{numerals[index]} / 04</span>
              <button className="pv-icon" aria-label="Pièce précédente" onClick={() => advance(-1)}>
                <ChevronLeft size={17} />
              </button>
              <button className="pv-icon" aria-label="Pièce suivante" onClick={() => advance(1)}>
                <ChevronRight size={17} />
              </button>
            </div>
          ) : (
            <div className="pv-eyebrow">
              <Box size={18} />
              {cabinet ? 'Mon cabinet en 3D' : 'Le cabinet en 3D'}
            </div>
          )}
          <div className="pv-caption" key={place} aria-live="polite" aria-atomic="true">
            <Heading className="pv-title">
              {title[0]} <em>{title[1]}</em>
            </Heading>
            <p>
              {cabinetRoom?.description ??
                room?.description ??
                (cabinet
                  ? 'Choisissez une pièce pour retrouver les outils et les priorités de votre équipe.'
                  : 'Choisissez une pièce pour essayer Super Orto, de l’accueil à la consultation.')}
            </p>
          </div>
        </div>
        <div className="pv-view">
          <div className="pv-toolbar">
            <div role="group" aria-label="Éclairage du cabinet" className="pv-light">
              <button aria-pressed={!evening} onClick={() => update({ place, evening: false })}>
                <Sun size={16} />
                Jour
              </button>
              <button aria-pressed={evening} onClick={() => update({ place, evening: true })}>
                <Moon size={16} />
                Soir
              </button>
            </div>
            <div className="pv-shortcuts">
              {!cabinet && (
                <button
                  className="pv-icon"
                  aria-label={copy === 'ok' ? 'Lien de la visite copié' : 'Copier le lien de la visite'}
                  title="Copier le lien de la visite"
                  onClick={() => void share()}
                >
                  {copy === 'ok' ? <Check size={18} /> : <Link2 size={19} />}
                </button>
              )}
              {!standalone && !cabinet && (
                <Link
                  className="pv-icon"
                  to={address(value)}
                  aria-label="Agrandir la visite 3D"
                  title="Agrandir la visite"
                >
                  <Maximize2 size={17} />
                </Link>
              )}
            </div>
            {copy && (
              <div className="pv-copy" role="status">
                {copy === 'ok' ? (
                  'Lien de la visite copié'
                ) : (
                  <>
                    <input
                      aria-label="Adresse de la visite"
                      readOnly
                      value={copy}
                      ref={(i) => i?.select()}
                    />
                    <button onClick={() => setCopy('')} aria-label="Fermer le lien">
                      <X size={18} />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="pv-art" ref={model}>
            <div className="pv-shadow" />
            <img
              src={source}
              alt={live ? '' : (room?.label ?? 'Maquette du cabinet et de ses quatre pièces')}
              width={1280}
              height={950}
              draggable={false}
              decoding="async"
            />
            <canvas
              aria-hidden={!live}
              tabIndex={live ? 0 : -1}
              width={600}
              height={445}
              ref={canvas}
              role="slider"
              aria-label="Rotation du cabinet en 3D"
              aria-valuenow={28}
              aria-valuemin={1}
              aria-valuemax={89}
            />
            <div className="pv-pins" hidden={!!room}>
              {rooms.map((r, i) => (
                <button
                  type="button"
                  className={'pv-pin' + (highlight === r.slug ? ' pv-highlight' : '')}
                  key={r.slug}
                  data-pv-pin={r.slug}
                  aria-label={'Explorer la pièce ' + numerals[i] + ' ' + r.label}
                  onClick={(e) => visit(r.slug, e.detail === 0)}
                  onPointerEnter={() => point(r.slug)}
                  onPointerLeave={() => point(null)}
                  onFocus={() => point(r.slug)}
                  onBlur={() => point(null)}
                >
                  <span>{numerals[i]}</span>
                  <b aria-hidden="true">{r.label}</b>
                </button>
              ))}
            </div>
          </div>
          <div className="pv-assist">
            {live ? (
              <>
                <span>
                  <Rotate3D size={18} />
                  Glissez pour tourner
                </span>
                <button onClick={() => controller.current?.reset()} aria-label="Recentrer la maquette">
                  <RotateCcw size={15} />
                  Recentrer
                </button>
              </>
            ) : phase === 'economy' ? (
              <button
                onClick={() => {
                  setPhase('loading')
                  enable(true)
                }}
              >
                <Rotate3D size={19} />
                Activer la 3D (730 Ko)
              </button>
            ) : phase === 'still' ? (
              <span>Visite en images</span>
            ) : (
              <span>Préparation de la maquette…</span>
            )}
            {!cabinet && (
              <Link
                className="pv-model"
                to={miniatureAddress(evening)}
                state={{ landing: !standalone, room: place }}
                aria-label="Poser la maquette sur mon bureau"
              >
                <Scan size={17} />
                Sur mon bureau
              </Link>
            )}
          </div>
        </div>
        <div className="pv-links" key={'actions-' + place}>
          {room ? (
            <div
              className="pv-options"
              role="group"
              aria-label={cabinet ? 'Ouvrir un outil' : 'Essayer dans la démo'}
            >
              <div className="pv-sub">{cabinet ? cabinetRoom?.signal : 'Essayer dans la démo'}</div>
              {actions.map((a) => {
                const label = (
                  <>
                    {a.icon}
                    <span>{a.label}</span>
                    <ArrowUpRight size={18} />
                  </>
                )
                return 'href' in a ? (
                  <Link className="pv-row" key={a.href} to={a.href}>
                    {label}
                  </Link>
                ) : (
                  <button type="button" className="pv-row" key={a.label} onClick={a.run}>
                    {label}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="pv-directory" role="group" aria-label="Choisir une pièce">
              {rooms.map((r, i) => (
                <button
                  key={r.slug}
                  className={'pv-row' + (highlight === r.slug ? ' pv-highlight' : '')}
                  onMouseEnter={() => point(r.slug)}
                  onMouseLeave={() => point(null)}
                  onFocus={() => point(r.slug)}
                  onBlur={() => point(null)}
                  ref={last.current === r.slug ? opening : undefined}
                  onClick={(e) => visit(r.slug, e.detail === 0)}
                >
                  <span className="pv-num" aria-hidden="true">
                    {numerals[i]}
                  </span>
                  <span className="pv-name">
                    {r.label}
                    {cabinet && <small>{cabinet[r.slug].signal}</small>}
                  </span>
                  <ArrowRight size={18} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
