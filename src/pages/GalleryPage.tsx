import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  Layers,
  Link2,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import { Brand } from '../components/Brand'
import { useThemeColor } from '../lib/useThemeColor'
import { carousel, type Phase } from '../galerie/carousel'
import { collection, pathFor, selection, wrap } from '../galerie/collection'
import '../styles/galerie.css'

const marks = [
  [Moon, Sun],
  [Layers, Box],
  [ChevronsDownUp, ChevronsUpDown],
  [ChevronsUpDown, ChevronsDownUp],
  [Sparkles, Sparkles],
]
const number = (n: number) => String(n).padStart(2, '0')
const auto = () =>
  !matchMedia('(prefers-reduced-motion: reduce)').matches &&
  !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData

export default function GalleryPage() {
  useThemeColor('#030819')
  const root = useRef<HTMLElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { search } = useLocation()
  const choice = selection(search)
  const { at, other } = choice
  const exhibit = collection[at]
  const shot = Number(other)
  const action = exhibit.action[shot]
  const Icon = marks[at][shot]
  const current = useRef(choice)
  const saved = useRef(collection.map((_, i) => at === i && other))
  const [phase, setPhase] = useState<Phase>('loading')
  const [playing, play] = useState(auto)
  const [expanded, expand] = useState(false)
  const [message, tell] = useState('')
  const [copy, setCopy] = useState('')
  const engine = useRef<ReturnType<typeof carousel> | null>(null)
  const actionRef = useRef(move)
  const colour = exhibit.tints[shot].map((v) => Math.round(v * 255)).join(' ')
  function move(i: number, toggle = false) {
    const c = current.current
    const n = wrap(i)
    const next = { at: n, other: c.at === n && toggle ? !c.other : saved.current[n] }
    if (c.at === next.at && c.other === next.other) return
    saved.current[n] = next.other
    current.current = next
    navigate(pathFor(next), { replace: true, preventScrollReset: true })
    tell('')
    setCopy('')
  }
  useLayoutEffect(() => {
    actionRef.current = move
    // A burst of arrow keys can enqueue several router transitions. Only
    // reconcile the animation with the latest URL, never an older render.
    if (location.search !== search) return
    current.current = choice
    saved.current[at] = other
    engine.current?.show(choice)
    document.title = 'Super Orto · Galerie 3D · ' + exhibit.label
  }, [search])
  useEffect(() => {
    const node = root.current!
    const area = host.current!
    window.scrollTo({ top: 0, behavior: 'instant' })
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const preference = () => play(auto())
    const resize = () => expand(!!document.fullscreenElement)
    mq.addEventListener('change', preference)
    document.addEventListener('fullscreenchange', resize)
    engine.current = carousel(area, choice, (i, toggle) => actionRef.current(i, toggle), setPhase)
    return () => {
      mq.removeEventListener('change', preference)
      document.removeEventListener('fullscreenchange', resize)
      if (document.fullscreenElement === node) void document.exitFullscreen().catch(() => {})
      engine.current?.stop()
      engine.current = null
    }
  }, [])
  useEffect(() => {
    engine.current?.play(playing)
  }, [playing])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return
      if (e.key === 'Escape') {
        if (copy) setCopy('')
        else if (!document.fullscreenElement) navigate('/')
        return
      }
      if ((e.target as HTMLElement).closest('input,textarea')) return
      const active = current.current.at
      if (e.key === 'ArrowRight') move(active + 1)
      else if (e.key === 'ArrowLeft') move(active - 1)
      else if (e.key === 'Home') move(0)
      else if (e.key === 'End') move(collection.length - 1)
      else if (e.key === ' ' && !(e.target as HTMLElement).closest('button,a')) move(active, true)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [copy, navigate])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => tell(''), 3100)
    return () => clearTimeout(timer)
  }, [message])
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await root.current?.requestFullscreen()
    } catch {
      tell('Plein écran indisponible sur cet appareil.')
    }
  }
  async function share() {
    const link = location.origin + pathFor(choice)
    try {
      await navigator.clipboard.writeText(link)
      tell('Lien de cette vue copié')
    } catch {
      setCopy(link)
    }
  }
  const manual = phase === 'economy'
  return (
    <main
      className="galerie"
      ref={root}
      data-state={phase}
      data-active={exhibit.key}
      data-other={other}
      data-flow={playing && phase === 'live'}
      style={{ '--flavour': colour } as CSSProperties}
    >
      <header className="gal-head">
        <Brand />
        <nav aria-label="Les cinq objets de la galerie">
          {collection.map((item, index) => (
            <button
              type="button"
              key={item.key}
              aria-current={at === index ? 'step' : undefined}
              onClick={() => move(index)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div>
          {phase !== 'still' && (
            <button
              type="button"
              disabled={phase === 'loading'}
              onClick={() => play(!playing)}
              className={'gal-circle' + (manual ? ' gal-load' : '')}
              aria-label={
                manual ? 'Charger la 3D' : playing ? 'Mettre la galerie en pause' : 'Animer la galerie'
              }
              title={manual ? 'Charger la 3D' : playing ? 'Mettre en pause' : 'Animer la galerie'}
            >
              {playing && !manual ? (
                <Pause size={15} fill="currentColor" />
              ) : (
                <Play size={15} fill="currentColor" />
              )}
              {manual && <span>3D</span>}
            </button>
          )}
          <button
            type="button"
            className="gal-circle"
            aria-label="Copier le lien de la galerie"
            title="Copier le lien"
            onClick={share}
          >
            {message.startsWith('Lien') ? <Check size={18} /> : <Link2 size={19} />}
          </button>
          {document.fullscreenEnabled && (
            <button
              type="button"
              className="gal-circle gal-max"
              aria-label={expanded ? 'Quitter le plein écran' : 'Plein écran'}
              title="Plein écran"
              onClick={fullscreen}
            >
              {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
          )}
          <Link
            className="gal-circle gal-x"
            to="/"
            aria-label="Fermer la galerie"
            title="Fermer la galerie"
          >
            <X size={20} />
          </Link>
        </div>
      </header>
      <div
        className="gal-window"
        role="group"
        aria-label="Galerie 3D interactive"
        aria-roledescription="carrousel"
        aria-description="Utilisez les flèches gauche et droite pour changer d’objet et la barre d’espace pour transformer la vue."
        tabIndex={0}
        ref={host}
      >
        <div className="gal-night" aria-hidden="true">
          <div className="gal-track">
            <i />
            <i />
            <i />
          </div>
          <div className="gal-floor" />
          <div className="gal-stars">
            {Array.from({ length: 41 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: ((i * 17.248) % 100) + '%',
                  top: ((i * 31.734) % 81) + 6 + '%',
                  animationDelay: -i * 0.732 + 's',
                }}
              />
            ))}
          </div>
        </div>
        {collection.map((item) => (
          <img
            key={item.key}
            data-orb={item.key}
            width="896"
            height="896"
            hidden
            alt=""
            draggable="false"
          />
        ))}
        <canvas width={1} height={1} aria-hidden="true" />
        <button
          type="button"
          className="gal-circle gal-prev"
          aria-label="Objet précédent"
          onClick={() => move(current.current.at - 1)}
        >
          <ArrowLeft />
        </button>
        <button
          type="button"
          className="gal-circle gal-next"
          aria-label="Objet suivant"
          onClick={() => move(current.current.at + 1)}
        >
          <ArrowRight />
        </button>
      </div>
      <section className="gal-story" aria-label="Objet sélectionné">
        <div className="gal-index">
          <span>Galerie 3D</span>
          <b>{number(at + 1)}</b>
          <span className="gal-ticks" aria-hidden="true">
            {collection.map((item, i) => (
              <i key={item.key} data-selected={at === i} />
            ))}
          </span>
          <span>{number(collection.length)}</span>
        </div>
        <div key={at} className="gal-description" aria-live="polite" aria-atomic="true">
          <h1>
            {exhibit.title[0]} <em>{exhibit.title[1]}</em>
          </h1>
          <p>{exhibit.caption}</p>
        </div>
        <div className="gal-actions">
          <Link to={exhibit.paths[shot]} state={{ gallery: pathFor(choice) }}>
            {exhibit.visit}
            <ArrowUpRight size={18} />
          </Link>
          <button type="button" aria-pressed={other} onClick={() => move(at, true)}>
            <Icon size={17} />
            {action}
          </button>
        </div>
        {phase === 'still' && (
          <span className="gal-note">Vues fixes · Choisissez une bulle pour l’explorer.</span>
        )}
      </section>
      {message && (
        <div className="gal-message" role="status">
          {message}
        </div>
      )}
      {copy && (
        <div className="gal-copy">
          <input
            ref={(input) => {
              if (input) {
                input.focus()
                input.select()
              }
            }}
            readOnly
            aria-label="Lien de la galerie"
            value={copy}
          />
          <button type="button" onClick={() => setCopy('')} aria-label="Masquer le lien">
            <X size={17} />
          </button>
        </div>
      )}
    </main>
  )
}
