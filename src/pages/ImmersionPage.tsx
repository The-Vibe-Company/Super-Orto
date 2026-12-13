import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { backToGallery } from '../galerie/collection'
import {
  ArrowUpRight,
  Check,
  Download,
  Hand,
  Link2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react'
import { Brand } from '../components/Brand'
import { useThemeColor } from '../lib/useThemeColor'
import { still } from '../immersion/draw'
import { readSelection, linkFor } from '../immersion/link'
import { start, type Viewer } from '../immersion/motion'
import '../styles/immersion.css'

const subjects = ['La dent', 'L’arcade', 'Le sourire']
const posters = ['dent', 'arcade', 'sourire']
const tones = ['Boréal', 'Lagon', 'Ambre']

function description(p: number) {
  const step = Math.round(p * 100)
  if (step % 100 === 0) return subjects[step / 100]
  return (
    subjects[Math.floor(p)] +
    ' vers ' +
    subjects[Math.ceil(p)].toLowerCase() +
    ' · ' +
    (step % 100) +
    ' %'
  )
}

export default function ImmersionPage() {
  useThemeColor('#030612')
  const navigate = useNavigate()
  const gallery = backToGallery(useLocation().state)
  const exitLabel = gallery ? 'Retour à la galerie' : 'Retour au site'
  const [stamp] = useState(() => readSelection(window.location.search))
  const [index, select] = useState(() => Math.round(stamp?.progress ?? 0))
  const [tone, pickTone] = useState(stamp?.palette ?? 0)
  const [playing, play] = useState(
    () => !stamp && !matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [status, setStatus] = useState<'load' | 'live' | 'still'>('load')
  const [full, fill] = useState(false)
  const [saving, save] = useState(false)
  const [message, tell] = useState('')
  const [manual, provide] = useState('')
  const root = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const range = useRef<HTMLInputElement>(null)
  const engine = useRef<Viewer | null>(null)
  const current = useRef(stamp?.progress ?? 0)
  const interactive = status === 'live'
  function at(progress: number) {
    const step = Math.round(progress)
    if (step !== Math.round(current.current)) select(step)
    current.current = progress
    const input = range.current
    if (!input) return
    const value = String(Math.round(progress * 100))
    if (input.value !== value) input.value = value
    input.setAttribute('aria-valuetext', description(progress))
    input.style.setProperty('--along', progress * 50 + '%')
  }
  useEffect(() => {
    document.title = 'Super Orto · Immersion 3D'
    window.scrollTo({ top: 0, behavior: 'instant' })
    const host = root.current
    function resize() {
      fill(!!document.fullscreenElement)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        if (root.current?.querySelector('.imm-share')) provide('')
        else navigate(gallery ?? '/', { replace: !!gallery })
      }
    }
    document.addEventListener('fullscreenchange', resize)
    document.addEventListener('keydown', escape)
    try {
      engine.current = start(canvas.current!, stage.current!, { ...still, ...stamp }, playing, {
        status: setStatus,
        playing: play,
        at,
      })
    } catch {
      setStatus('still')
      play(false)
    }
    return () => {
      document.removeEventListener('fullscreenchange', resize)
      document.removeEventListener('keydown', escape)
      if (host && document.fullscreenElement === host) void document.exitFullscreen().catch(() => {})
      engine.current?.dispose()
      engine.current = null
    }
  }, [])
  useEffect(() => {
    if (interactive) at(current.current)
  }, [interactive])
  useEffect(() => {
    if (!message) return
    const timeout = setTimeout(() => tell(''), 3000)
    return () => clearTimeout(timeout)
  }, [message])
  function choose(i: number) {
    if (interactive) engine.current?.choose(i)
    else if (status === 'still') select(i)
  }
  async function share() {
    const path = interactive ? engine.current!.snapshot() : linkFor({ ...still, progress: index })
    const link = location.origin + path
    try {
      await navigator.clipboard.writeText(link)
      tell('Lien de cette vue copié')
    } catch {
      provide(link)
    }
  }
  async function snapshot() {
    save(true)
    try {
      await engine.current?.save()
    } catch {
      tell('La capture n’a pas pu être créée. Réessayez.')
    } finally {
      save(false)
    }
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await root.current?.requestFullscreen()
    } catch {
      tell('Plein écran indisponible sur cet appareil.')
    }
  }
  return (
    <main className="immersion" ref={root} data-state={status} data-tone={tone}>
      <header className="imm-head">
        <Brand />
        <h1>
          <i />
          Immersion 3D
        </h1>
        <div className="imm-options">
          {status !== 'load' && (
            <button
              type="button"
              onClick={() => void share()}
              aria-label="Copier le lien de cette vue"
              title="Copier le lien de cette vue"
            >
              {message === 'Lien de cette vue copié' ? <Check /> : <Link2 />}
            </button>
          )}
          {interactive && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void snapshot()}
              aria-label="Télécharger la vue en PNG"
              title="Télécharger la vue en PNG"
            >
              <Download />
            </button>
          )}
          {document.fullscreenEnabled && (
            <button
              type="button"
              aria-label={full ? 'Quitter le plein écran' : 'Plein écran'}
              title={full ? 'Quitter le plein écran' : 'Plein écran'}
              onClick={() => void fullscreen()}
            >
              {full ? <Minimize2 /> : <Maximize2 />}
            </button>
          )}
          <Link
            to={gallery ?? '/'}
            replace={!!gallery}
            className="imm-exit"
            aria-label={exitLabel}
            title={exitLabel}
          >
            <X />
          </Link>
        </div>
      </header>
      <div className="imm-space" ref={stage}></div>
      <canvas
        ref={canvas}
        aria-hidden={!interactive}
        role="img"
        aria-label="Sculpture de lumière en 3D. Faites glisser ou utilisez les flèches du clavier pour tourner. La touche Début recentre la sculpture."
        tabIndex={interactive ? 0 : -1}
      />
      {status === 'load' && (
        <div className="imm-loading" role="status">
          <i />
          <span>Préparation des sculptures…</span>
        </div>
      )}
      {status === 'still' && (
        <img
          className="imm-still"
          src={'/immersion/' + posters[index] + '.webp'}
          alt={subjects[index] + ' en points lumineux'}
          width="1120"
          height="1120"
        />
      )}
      <div className="imm-title">
        <div className="imm-number">
          <b>0{index + 1}</b>
          <i />
          03
        </div>
        <h2 key={index}>
          {subjects[index]}
          <span>.</span>
        </h2>
        {interactive && (
          <p>
            <Hand size={16} />
            Glissez pour tourner
          </p>
        )}
        {status === 'still' && <p>Images fixes sur cet appareil</p>}
      </div>
      <footer className="imm-foot">
        {interactive ? (
          <div className="imm-colors" role="group" aria-label="Couleur des particules">
            {tones.map((label, j) => (
              <button
                type="button"
                key={j}
                aria-label={label}
                aria-pressed={tone === j}
                title={label}
                onClick={() => {
                  pickTone(j)
                  engine.current?.palette(j)
                }}
              >
                <i />
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <section className="imm-player" aria-label="Transformation des sculptures">
          {interactive && (
            <button
              type="button"
              className="imm-play"
              aria-label={playing ? 'Suspendre la transformation' : 'Animer les sculptures'}
              onClick={() => engine.current?.setPlay(!playing)}
              title={playing ? 'Pause' : 'Lecture'}
            >
              {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
          )}
          <div className="imm-navigation">
            {interactive && (
              <input
                ref={range}
                type="range"
                min="0"
                max="200"
                step="1"
                defaultValue={Math.round(100 * (stamp?.progress ?? 0))}
                aria-label="Transformation 3D"
                onPointerDown={() => engine.current?.setPlay(false)}
                onInput={(e) => engine.current?.scrub(+e.currentTarget.value / 100)}
              />
            )}
            <div className="imm-steps">
              {subjects.map((s, i) => (
                <button
                  type="button"
                  disabled={status === 'load'}
                  key={s}
                  onClick={() => choose(i)}
                  aria-pressed={i === index}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          {interactive && (
            <button
              type="button"
              className="imm-orient"
              title="Recentrer"
              aria-label="Réinitialiser la rotation"
              onClick={() => engine.current?.reset()}
            >
              <RotateCcw />
            </button>
          )}
        </section>
        <Link to="/demo" className="imm-cta">
          Voir la démo <ArrowUpRight size={17} />
        </Link>
      </footer>
      <div className="imm-toast" role="status">
        {message}
      </div>
      {manual && (
        <div className="imm-share">
          <input readOnly aria-label="Lien de la vue à copier" value={manual} ref={(i) => i?.select()} />
          <button type="button" onClick={() => provide('')} aria-label="Fermer le lien">
            <X size={15} />
          </button>
        </div>
      )}
    </main>
  )
}
