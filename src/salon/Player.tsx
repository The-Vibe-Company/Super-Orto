import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Box,
  FileText,
  Presentation,
  Clapperboard,
  Download,
  Grid2X2,
  Infinity as Loop,
  Maximize2,
  Minimize2,
  Monitor,
  Orbit,
  Gem,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  Sparkles,
  Smartphone,
  X,
} from 'lucide-react'
import { Mark } from '../components/Mark'
import { useThemeColor } from '../lib/useThemeColor'
import type { Edition } from './edition'
import { findSlide, sequence, seconds, serial, turn, type Slide } from './sequence'
import { Cabinet, Opening } from './Stage'
import { Screen } from './Screen'
import { Collection } from './Collection'
import { Crystal } from './Crystal'
import { FamilyShow } from './Phone'
import type { Choice } from '../galerie/collection'
import './show.css'
import './finale.css'

function Sheet({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLElement>('.sh-catalog [aria-current=step]')?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="sh-sheet-title"
      className="sh-sheet"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <div className="sh-sheet-top">
          <h2 id="sh-sheet-title">{title}</h2>
          <button className="sh-quiet" onClick={close} aria-label="Fermer">
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}

function emblem(scene: Slide) {
  if (scene.kind === 'phone') return <Smartphone size={16} />
  if (scene.kind === 'gallery') return <Orbit size={16} />
  if (scene.kind === 'crystal') return <Gem size={16} />
  const Icon =
    scene.kind === 'intro'
      ? Sparkles
      : scene.kind === 'cabinet'
        ? Box
        : scene.kind === 'movie'
          ? Clapperboard
          : scene.kind === 'end'
            ? QrCode
            : Monitor
  return <Icon size={16} />
}
function Movie({
  edition,
  automatic,
  playNow,
  advance,
  stop,
  hidden,
}: {
  edition: Edition
  automatic: boolean
  playNow: boolean
  advance: () => void
  stop: () => void
  hidden: boolean
}) {
  const film = useRef<HTMLVideoElement>(null)
  const [failed, error] = useState(false)
  const [start, allow] = useState(playNow)
  const [started, receive] = useState(false)
  const [frame, setFrame] = useState(0)
  const auto = useRef(automatic)
  const closed = useRef(hidden)
  useEffect(() => {
    const video = film.current!
    const wasAuto = auto.current
    auto.current = automatic
    closed.current = hidden
    if (hidden || (!automatic && wasAuto)) {
      video.pause()
      return
    }
    if (!automatic && !start) return
    if (video.ended) video.currentTime = 0
    if (automatic) video.muted = true
    let alive = true
    video.play().catch(() => {
      if (!alive) return
      if (automatic) stop()
      allow(false)
    })
    return () => {
      alive = false
    }
  }, [start, automatic, hidden, stop])
  return (
    <div className="sh-film">
      <h1 className="sh-hidden">Le film de Super Orto</h1>
      <div>
        <video
          src={edition.asset('/super-orto.mp4')}
          poster={edition.asset('/super-orto.webp')}
          playsInline
          controls={started && !automatic}
          muted={automatic}
          ref={film}
          preload="none"
          aria-label="Super Orto, le film de 32 secondes"
          onPlay={() => {
            receive(true)
            allow(false)
          }}
          onTimeUpdate={(e) => setFrame(e.currentTarget.currentTime)}
          onEnded={() => {
            if (auto.current && !closed.current) advance()
          }}
          onError={() => {
            error(true)
            if (auto.current) advance()
          }}
        >
          <track kind="captions" label="Français" srcLang="fr" src={edition.asset('/super-orto.vtt')} />
        </video>
        {failed ? (
          <button className="sh-cta" onClick={advance}>
            Poursuivre la visite <ArrowRight size={17} />
          </button>
        ) : (
          !started && (
            <button className="sh-cta" onClick={() => allow(true)}>
              <Play size={16} fill="currentColor" />
              Lire le film
            </button>
          )
        )}
        {automatic && (
          <div className="sh-reel">
            <i style={{ transform: 'scaleX(' + Math.min(1, frame / 32) + ')' }} />
          </div>
        )}
      </div>
    </div>
  )
}

function Invitation({ edition, home }: { edition: Edition; home: () => void }) {
  return (
    <div className="sh-end">
      <div className="sh-copy">
        <div className="sh-over">
          <i /> Cabinet d’essai · 2 h
        </div>
        <h1>
          À vous <em>de jouer.</em>
        </h1>
        <p>Scannez ce code pour essayer Super Orto sur votre téléphone, sans inscription.</p>
        <div className="sh-actions">
          <a className="sh-cta" href={edition.demo} rel="noreferrer" target="_blank">
            Ouvrir la démo <ArrowUpRight size={18} />
          </a>
          <button className="sh-glass" onClick={home}>
            <RotateCcw size={16} />
            Revoir
          </button>
        </div>
        <small>La démo en ligne demande une connexion. Utilisez uniquement des patients fictifs.</small>
      </div>
      <div className="sh-ticket">
        <strong>
          <Mark />
          Super Orto
        </strong>
        {edition.qr ? (
          <img alt="Code QR vers la démo publique" src={edition.qr} />
        ) : (
          <QrCode aria-hidden="true" size={120} />
        )}
        <span>
          Essayer sur mobile <ArrowUpRight size={18} />
        </span>
      </div>
    </div>
  )
}

type Mode = 'index' | 'download' | null
const initialScreen = () => findSlide(location.hash.slice(1))
export default function Player({ edition }: { edition: Edition }) {
  useThemeColor('#050c21')
  const [index, show] = useState(initialScreen)
  const [back, setBack] = useState(false)
  const chosen = useRef<Choice>({ at: 0, other: false })
  const [evening, light] = useState(false)
  const [phone, choose] = useState(() => matchMedia('(max-width: 720px)').matches)
  const [sheet, open] = useState<Mode>(null)
  const [automatic, play] = useState(false)
  const [hidden, hide] = useState(document.hidden)
  const [full, expand] = useState(false)
  const [warning, warn] = useState('')
  const root = useRef<HTMLElement>(null)
  const start = useRef(false)
  const scene = sequence[index]
  const stop = useCallback(() => play(false), [])
  const advance = useCallback(() => {
    setBack(false)
    show((i) => turn(i, 1))
  }, [])
  const visit = useCallback(
    (target: number) => {
      stop()
      setBack(false)
      start.current = sequence[target]?.kind === 'movie'
      open(null)
      show(target)
    },
    [stop],
  )
  const menu = useCallback(
    (type: Mode) => {
      stop()
      open(type)
    },
    [stop],
  )
  const live = automatic && !hidden && !sheet
  const night =
    scene.kind === 'intro' ||
    scene.kind === 'gallery' ||
    scene.kind === 'crystal' ||
    scene.kind === 'movie' ||
    scene.kind === 'end' ||
    (scene.kind === 'cabinet' && evening)
  useLayoutEffect(() => {
    document.title = 'Super Orto · ' + scene.name
    try {
      history.replaceState(history.state, '', '#' + scene.id)
    } catch {
      /* A local file may not allow history updates. */
    }
    root.current?.scrollTo({ top: 0, behavior: 'instant' })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [scene])
  useEffect(() => {
    if (!live || scene.kind === 'movie') return
    const timer = window.setTimeout(advance, seconds(scene) * 1000)
    return () => window.clearTimeout(timer)
  }, [live, scene, advance])
  useEffect(() => {
    const changed = () => hide(document.hidden)
    const size = () => expand(document.fullscreenElement === root.current)
    const hash = () => visit(initialScreen())
    document.addEventListener('visibilitychange', changed)
    document.addEventListener('fullscreenchange', size)
    window.addEventListener('hashchange', hash)
    return () => {
      document.removeEventListener('visibilitychange', changed)
      document.removeEventListener('fullscreenchange', size)
      window.removeEventListener('hashchange', hash)
    }
  }, [visit])
  const fullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (root.current) await root.current.requestFullscreen()
    } catch {
      warn('Plein écran indisponible sur cet appareil.')
    }
  }, [])
  useEffect(() => {
    if (!warning) return
    const timer = setTimeout(() => warn(''), 4000)
    return () => clearTimeout(timer)
  }, [warning])
  useLayoutEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.defaultPrevented ||
        sheet ||
        (e.target instanceof HTMLInputElement &&
          ['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) ||
        e.target instanceof HTMLVideoElement
      )
        return
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') visit(turn(index, -1))
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') visit(turn(index, 1))
      else if (e.key === 'Home') visit(0)
      else if (e.key === 'End') visit(sequence.length - 1)
      else if (e.key.toLowerCase() === 'l') play((on) => !on)
      else if (e.key.toLowerCase() === 's') menu('index')
      else if (e.key.toLowerCase() === 'f' && document.fullscreenEnabled) void fullscreen()
      else if (e.key === 'Escape' && back && !automatic) visit(findSlide('galerie'))
      else if (e.key === 'Escape') stop()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [index, sheet, visit, stop, menu, fullscreen, back, automatic])
  const close = () => open(null)
  return (
    <main
      className="salon"
      data-night={night}
      data-scene={scene.kind}
      data-id={scene.id}
      data-loop={automatic}
      ref={root}
    >
      <header className="sh-head">
        <button
          className="sh-brand"
          aria-label="Super Orto, début de la présentation"
          onClick={() => visit(0)}
        >
          <Mark />
          Super Orto
        </button>
        <div className="sh-sub">{edition.online ? 'Présentation' : 'Édition hors ligne'}</div>
        <div className="sh-tools">
          {edition.online && (
            <button
              className="sh-ghost"
              onClick={() => menu('download')}
              aria-label="Emporter la présentation hors ligne"
              title="Emporter la présentation hors ligne"
            >
              <ArrowDownToLine size={17} />
              <span>Emporter</span>
            </button>
          )}
          <button
            className="sh-glass sh-loop"
            aria-pressed={automatic}
            aria-label={automatic ? 'Arrêter la boucle' : 'Lire en boucle sans son'}
            title={automatic ? 'Arrêter la boucle (L)' : 'Lire en boucle sans son (L)'}
            onClick={() => play((on) => !on)}
          >
            {automatic ? <Pause size={17} /> : <Loop size={19} />}
            <span>{automatic ? 'Arrêter la boucle' : 'Lire en boucle'}</span>
          </button>
          {document.fullscreenEnabled && (
            <button
              className="sh-quiet"
              aria-label={full ? 'Quitter le plein écran' : 'Plein écran'}
              title="Plein écran (F)"
              onClick={() => void fullscreen()}
            >
              {full ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
          )}
          {edition.online && (
            <a href="/" className="sh-quiet" aria-label="Revenir à l’accueil">
              <X size={19} />
            </a>
          )}
        </div>
      </header>
      <div
        className="sh-body"
        onPointerDownCapture={(e) => {
          if (e.target instanceof HTMLCanvasElement) stop()
        }}
      >
        {scene.kind === 'intro' && <Opening edition={edition} visit={visit} />}
        {scene.kind === 'phone' && <FamilyShow edition={edition} automatic={live} stop={stop} />}
        {scene.kind === 'gallery' && (
          <Collection
            edition={edition}
            automatic={live}
            stop={stop}
            first={chosen.current}
            jump={(from, target) => {
              chosen.current = from
              if (sequence[target].id === 'cabinet') light(from.other)
              visit(target)
              setBack(true)
            }}
          />
        )}
        {scene.kind === 'crystal' && <Crystal edition={edition} automatic={live} stop={stop} />}
        {scene.kind === 'movie' && (
          <Movie
            edition={edition}
            automatic={automatic}
            playNow={start.current}
            advance={advance}
            stop={stop}
            hidden={hidden || !!sheet}
          />
        )}
        {scene.kind === 'cabinet' && (
          <Cabinet
            choice={{ place: scene.room, evening }}
            edition={edition}
            visit={visit}
            light={() => {
              stop()
              light(!evening)
            }}
          />
        )}
        {scene.kind === 'software' && (
          <Screen
            key={scene.id}
            edition={edition}
            room={scene.room}
            topic={scene.topic}
            automatic={live}
            phone={phone}
            toggle={() => choose(!phone)}
            visit={visit}
            stop={stop}
          />
        )}
        {scene.kind === 'end' && <Invitation edition={edition} home={() => visit(0)} />}
      </div>
      <footer className="sh-foot">
        <button
          className="sh-glass"
          onClick={() => menu('index')}
          aria-label="Sommaire"
          title="Sommaire (S)"
        >
          <Grid2X2 size={16} />
          <span>Sommaire</span>
        </button>
        {back && (
          <button
            className="sh-back-gallery sh-glass"
            onClick={() => visit(findSlide('galerie'))}
            aria-label="Retour à la galerie"
          >
            <Orbit size={17} />
            <span>Galerie</span>
          </button>
        )}
        <div className="sh-status" aria-live={automatic ? 'off' : 'polite'} aria-atomic="true">
          <span>{scene.name}</span>
          <b>
            {serial(index)} <i>/ {sequence.length}</i>
          </b>
        </div>
        <div className="sh-line" aria-hidden="true">
          {sequence.map((s, i) => (
            <i key={s.id} data-reached={i <= index} />
          ))}
        </div>
        <div className="sh-step">
          <button
            className="sh-quiet"
            aria-label="Scène précédente"
            title="Scène précédente (←)"
            onClick={() => visit(turn(index, -1))}
          >
            <ArrowLeft size={18} />
          </button>
          <button
            className="sh-forward"
            aria-label="Scène suivante"
            title="Scène suivante (→)"
            onClick={() => visit(turn(index, 1))}
          >
            <ArrowRight size={19} />
          </button>
        </div>
      </footer>
      {live && scene.kind !== 'movie' && (
        <div key={index} className="sh-clock" aria-hidden="true">
          <i style={{ animationDuration: seconds(scene) + 's' }} />
        </div>
      )}
      {warning && (
        <div className="sh-warning" role="status">
          {warning}
        </div>
      )}
      {sheet === 'index' && (
        <Sheet title="Sommaire" close={close}>
          <p>
            Choisissez une scène ou avancez avec les flèches du clavier. Toutes les données présentées
            sont fictives.
          </p>
          <nav
            className="sh-catalog"
            aria-label="Scènes de la présentation"
            onKeyDown={(e) => {
              if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
              const buttons = Array.from(e.currentTarget.querySelectorAll('button'))
              const here = buttons.findIndex((b) => b === e.target)
              if (here === -1) return
              const columns = buttons.filter((b) => b.offsetTop === buttons[0].offsetTop).length
              const target = {
                ArrowRight: here + 1,
                ArrowLeft: here - 1,
                ArrowDown: here + columns,
                ArrowUp: here - columns,
                Home: 0,
                End: buttons.length - 1,
              }
              if (!Object.hasOwn(target, e.key)) return
              e.preventDefault()
              const next = target[e.key as keyof typeof target]
              buttons[Math.max(0, Math.min(buttons.length - 1, next))].focus()
            }}
          >
            {sequence.map((s, i) => (
              <button
                key={s.id}
                data-type={s.kind}
                aria-current={index === i ? 'step' : undefined}
                onClick={() => visit(i)}
              >
                <span>{serial(i)}</span>
                {emblem(s)}
                {s.name}
              </button>
            ))}
          </nav>
          <div className="sh-keytips">
            <span>
              <kbd>S</kbd> Sommaire
            </span>
            <span>
              <kbd>L</kbd> Boucle muette
            </span>
            {document.fullscreenEnabled && (
              <span>
                <kbd>F</kbd> Plein écran
              </span>
            )}
            <span>
              <kbd>Fin</kbd> Code QR
            </span>
          </div>
        </Sheet>
      )}
      {edition.online && sheet === 'download' && (
        <Sheet title="La visite à emporter" close={close}>
          <div className="sh-downloads">
            <a className="sh-complete" href="/super-orto-kit.zip" download="Super-Orto-kit.zip">
              <img src="/nebuleuse-mini.webp" alt="" />
              <span>
                <small>Dossier complet · ZIP · 42 Mo</small>
                <strong>
                  Tout télécharger <Download size={18} />
                </strong>
                Présentation, fiche, cartes à imprimer et bande-annonce en portrait et paysage.
              </span>
            </a>
            <a className="sh-piece" href="/super-orto-presentation.html" download="Super-Orto.html">
              <Presentation size={22} />
              <span>
                <strong>Télécharger la présentation</strong>
                {sequence.length} scènes · HTML hors ligne · 23 Mo
              </span>
              <Download size={18} />
            </a>
            <a className="sh-piece" href="/super-orto-visite.pdf" download="Super-Orto-visite.pdf">
              <FileText size={22} />
              <span>
                <strong>Télécharger la fiche de visite</strong>2 pages A4 · 4 codes QR · PDF · 918 ko
              </span>
              <Download size={18} />
            </a>
          </div>
          <p>
            Après décompression, ouvrez <b>Super-Orto.html</b> sur ordinateur. Les liens et codes QR
            nécessitent Internet. Aucun dossier de votre cabinet n’est inclus.
          </p>
        </Sheet>
      )}
    </main>
  )
}
