import {
  useState,
  useLayoutEffect,
  useRef,
  type TouchEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  ArrowRight,
  Box,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Images,
  Maximize,
  Minimize,
  Pause,
  Play,
  PencilLine,
  Route,
  X,
} from 'lucide-react'
import { formatDay, capitalize } from '../../shared/dates'
import { timeText } from '../../shared/planning'
import { stages } from '../../shared/models'
import {
  unitFor,
  type Meeting as Deck,
  type ProgressCard,
  type Slide as Page,
  type Snapshot,
} from '../lib/consultation'
import { ComparePhotos, type Picture } from '../components/ComparePhotos'
import { Mark } from '../components/Brand'
import { Explain } from './Explain'
import { ColourButton } from '../components/ColourButton'
import { ModelView } from '../components/ModelView'
import '../styles/presentation.css'

type DisplayPhoto = Snapshot | Picture
type Meeting = Deck<DisplayPhoto>
type Slide = Page<DisplayPhoto>
const sections = {
  progress: { name: 'Parcours', icon: Route },
  pictures: { name: 'Images', icon: Images },
  model: { name: 'Modèle 3D', icon: Box },
  next: { name: 'La suite', icon: CalendarDays },
}
const two = (n: number) => String(n).padStart(2, '0')

function ProgressView({ profile: p }: { profile: ProgressCard }) {
  const aligners = p.appliance === 'Aligneurs'
  const percent = p.total ? (100 * p.step) / p.total : 0
  return (
    <section className={'screen-progress ' + (aligners ? 'crystal' : 'orbit')}>
      <div className="screen-copy">
        <span className="screen-status">
          <span />
          {stages[p.stage]}
        </span>
        <h2>
          {aligners ? (
            <>
              Vos <em>aligneurs.</em>
            </>
          ) : (
            <>
              Votre <em>parcours.</em>
            </>
          )}
        </h2>
        {!aligners && p.appliance !== 'À définir' && <p className="screen-appliance">{p.appliance}</p>}
        {p.total > 0 && (
          <div className="screen-steps">
            <div>
              <span>
                {unitFor(p)} {p.step} <i>sur {p.total}</i>
              </span>
              <b>{Math.round(percent)} %</b>
            </div>
            <div
              className="screen-strip"
              role="progressbar"
              aria-label="Progression des étapes"
              aria-valuenow={p.step}
              aria-valuemax={p.total}
              aria-valuemin={0}
            >
              {p.total <= 40 ? (
                Array.from({ length: p.total }, (_, i) => (
                  <i key={i} className={i < p.step ? 'done' : ''} />
                ))
              ) : (
                <i style={{ width: percent + '%' }} className="done" />
              )}
            </div>
          </div>
        )}
        {(p.startDate || p.endDate) && (
          <div className="screen-period">
            {p.startDate && (
              <div>
                <span>Début du suivi</span>
                <strong>{formatDay(p.startDate, 'd LLL yyyy')}</strong>
              </div>
            )}
            {p.endDate && p.startDate && <ArrowRight size={17} />}
            {p.endDate && (
              <div>
                <span>Fin envisagée</span>
                <strong>{formatDay(p.endDate, 'd LLL yyyy')}</strong>
              </div>
            )}
          </div>
        )}
      </div>
      {!aligners && (
        <div className="orbit-symbol" aria-hidden="true">
          <Mark />
        </div>
      )}
      {aligners && <span className="screen-disclaimer">Illustration</span>}
    </section>
  )
}

function PhotoView({ photos, overlay }: { photos: DisplayPhoto[]; overlay?: ReactNode }) {
  const [pictures, show] = useState<Picture[]>([])
  useLayoutEffect(() => {
    const blobs: string[] = []
    const next = photos.map((photo) => {
      if ('src' in photo) return photo
      const src = URL.createObjectURL(new Blob([photo.jpeg], { type: 'image/jpeg' }))
      blobs.push(src)
      return { src, caption: photo.caption }
    })
    show(next)
    return () => {
      for (const src of blobs) URL.revokeObjectURL(src)
    }
  }, [photos])
  return (
    <section className="screen-pictures">
      <h2>
        {photos.length === 1 ? (
          <>
            Votre <em>image.</em>
          </>
        ) : (
          <>
            Vos <em>images.</em>
          </>
        )}
      </h2>
      {pictures.length === 2 ? (
        <ComparePhotos a={pictures[0]} b={pictures[1]} initial="slider" overlay={overlay} />
      ) : pictures.length === 1 ? (
        <figure>
          <div className="explain-single">
            <img alt={pictures[0].caption} src={pictures[0].src} />
            {overlay}
          </div>
          <figcaption>{pictures[0].caption}</figcaption>
        </figure>
      ) : null}
    </section>
  )
}
function Content({
  slide,
  overlay,
  modelReady,
}: {
  slide: Slide
  overlay?: ReactNode
  modelReady: (ready: boolean) => void
}) {
  switch (slide.kind) {
    case 'progress':
      return <ProgressView profile={slide.profile} />
    case 'pictures':
      return <PhotoView photos={slide.photos} overlay={overlay} />
    case 'model':
      return (
        <section className="screen-model">
          <h2>
            {slide.src ? (
              <>
                Votre <em>modèle 3D.</em>
              </>
            ) : (
              <>
                Explorer <em>en 3D.</em>
              </>
            )}
          </h2>
          {slide.src ? (
            <p>Modèle du dossier</p>
          ) : (
            <div className="screen-example-tools">
              <p>Exemple pédagogique · Arcade générique</p>
              {!overlay && <ColourButton />}
            </div>
          )}
          <ModelView embedded url={slide.src} overlay={overlay} onReady={modelReady} />
        </section>
      )
    case 'next':
      return (
        <section className="screen-next">
          <div>
            <span className="screen-status">
              <Check size={16} /> En consultation
            </span>
            <h2>
              Et <em>maintenant ?</em>
            </h2>
            {slide.memo && (
              <div className="screen-memo">
                <span>À retenir</span>
                <p>{slide.memo}</p>
              </div>
            )}
          </div>
          {slide.entries.length > 0 && (
            <section className="screen-entries">
              <h3>
                {slide.entries.length === 1 ? 'Votre prochain rendez-vous' : 'Vos prochains rendez-vous'}
              </h3>
              {slide.entries.map((v) => (
                <article key={v.day + v.minute}>
                  <span>{formatDay(v.day, 'dd')}</span>
                  <div>
                    <b>{capitalize(formatDay(v.day, 'cccc'))}</b>
                    <small>{formatDay(v.day, 'LLLL yyyy')}</small>
                  </div>
                  <time>{timeText(v.minute)}</time>
                </article>
              ))}
              <small>Heure de Paris</small>
            </section>
          )}
        </section>
      )
  }
}

// A native top-layer dialog isolates this view from the patient record. Only
// the prepared display values cross the boundary. The cabinet stays in control.
export function PresentationDeck({
  meeting,
  outdated,
  back,
  publicDemo = false,
}: {
  meeting: Meeting
  outdated: boolean
  back: () => void
  publicDemo?: boolean
}) {
  const { slides, greeting } = meeting
  const [index, show] = useState(0)
  const [dock, attach] = useState<HTMLDivElement | null>(null)
  const [explaining, explain] = useState(false)
  const [ready, modelReady] = useState(false)
  const [pause, hide] = useState(false)
  const [full, expand] = useState(!!document.fullscreenElement)
  const [error, warn] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const started = useRef(false)
  const origin = useRef<{ x: number; y: number } | null>(null)
  const hidden = pause || outdated
  const current = slides[index]
  const canExplain = current.kind === 'pictures' || (current.kind === 'model' && ready)
  const marking = canExplain && explaining && !hidden
  useLayoutEffect(() => {
    if (!canExplain || hidden) explain(false)
    if (hidden) modelReady(false)
  }, [hidden, canExplain])
  const last = index === slides.length - 1
  const photos = slides.filter((s) => s.kind === 'pictures')
  function name(s: Slide) {
    const base = sections[s.kind].name
    return s.kind === 'pictures' && photos.length > 1 ? base + ' ' + (photos.indexOf(s) + 1) : base
  }
  useLayoutEffect(() => {
    const node = dialog.current!
    const title = document.title
    document.title = 'En consultation · Super Orto'
    node.showModal()
    const cabinet = document.getElementById('root')
    const previous = cabinet?.inert
    if (cabinet) cabinet.inert = true
    const protect = () => {
      if (document.hidden) hide(true)
    }
    const fullscreen = () => expand(!!document.fullscreenElement)
    document.addEventListener('visibilitychange', protect)
    document.addEventListener('fullscreenchange', fullscreen)
    return () => {
      if (cabinet) cabinet.inert = previous ?? false
      node.close()
      if (started.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {})
      document.title = title
      document.removeEventListener('visibilitychange', protect)
      document.removeEventListener('fullscreenchange', fullscreen)
    }
  }, [])
  useLayoutEffect(() => {
    if (outdated) hide(true)
  }, [outdated])
  useLayoutEffect(() => {
    dialog.current?.querySelector<HTMLButtonElement>('[data-primary]')?.focus({ preventScroll: true })
  }, [hidden, outdated])
  useLayoutEffect(() => {
    viewport.current?.scrollTo(0, 0)
  }, [index, hidden])
  async function fullscreen() {
    warn(false)
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else {
        await document.documentElement.requestFullscreen()
        started.current = true
      }
    } catch {
      warn(true)
    }
  }
  function change(n: number) {
    const next = Math.min(slides.length - 1, Math.max(0, n))
    if (next !== index) {
      explain(false)
      modelReady(false)
      show(next)
    }
  }
  function keyboard(e: KeyboardEvent<HTMLDialogElement>) {
    if (
      hidden ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      (e.target as HTMLElement).closest('input,textarea,select,canvas')
    )
      return
    const keys: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: slides.length - 1,
    }
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault()
      change(keys[e.key])
    }
  }
  function begin(e: TouchEvent) {
    origin.current = null
    if (
      marking ||
      e.touches.length !== 1 ||
      (e.target as HTMLElement).closest('.comparison,.model-view,button,input')
    )
      return
    const finger = e.touches[0]
    origin.current = { x: finger.clientX, y: finger.clientY }
  }
  function finish(e: TouchEvent) {
    const point = origin.current
    origin.current = null
    if (!point || e.changedTouches.length !== 1) return
    const finger = e.changedTouches[0],
      dx = finger.clientX - point.x
    if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(finger.clientY - point.y) * 1.8)
      change(index + (dx < 0 ? 1 : -1))
  }
  return createPortal(
    <dialog
      ref={dialog}
      className="consultation-deck"
      onCancel={(e) => {
        e.preventDefault()
        hide(true)
      }}
      onKeyDown={keyboard}
      aria-label="En consultation"
    >
      {hidden ? (
        <div className="deck-pause">
          <Mark />
          <h2>{outdated ? 'Le contenu a changé' : 'Présentation en pause'}</h2>
          <p>
            {outdated
              ? 'Vérifiez la sélection avant de la présenter à nouveau.'
              : publicDemo
                ? 'Explorez le cabinet fictif et créez votre propre présentation.'
                : 'Les informations sont masquées.'}
          </p>
          <div>
            {publicDemo && (
              <a href="/demo?module=consultation" className="deck-light">
                Préparer ma consultation <ArrowRight size={16} />
              </a>
            )}
            {!outdated && (
              <button type="button" className="deck-light" data-primary onClick={() => hide(false)}>
                <Play size={16} />
                Reprendre
              </button>
            )}
            <button
              type="button"
              className="deck-glass"
              data-primary={outdated || undefined}
              onClick={back}
            >
              <ArrowLeft size={16} />
              {publicDemo ? 'Découvrir le logiciel' : 'Retour à la préparation'}
            </button>
          </div>
        </div>
      ) : (
        <>
          <header className="deck-top">
            <div className="deck-identity">
              <Mark />
              <b>Super Orto</b>
              <span>{marking ? 'Tracés temporaires' : greeting || 'En consultation'}</span>
            </div>
            <div className="deck-actions">
              {error && <span role="status">Plein écran indisponible</span>}
              {canExplain && (
                <button
                  type="button"
                  className={'deck-explain ' + (marking ? 'deck-light' : 'deck-glass')}
                  aria-label={marking ? 'Fermer les outils temporaires' : 'Expliquer sur la vue'}
                  aria-pressed={marking}
                  title={
                    marking ? 'Fermer les outils et effacer les tracés' : 'Pointeur et dessin temporaire'
                  }
                  onClick={() => explain(!marking)}
                >
                  {marking ? <Check size={18} /> : <PencilLine size={17} />}
                  <span>{marking ? 'Fermer les outils' : 'Expliquer'}</span>
                </button>
              )}
              {document.fullscreenEnabled && (
                <button
                  type="button"
                  className="deck-tool"
                  aria-label={full ? 'Réduire l’écran' : 'Plein écran'}
                  title={full ? 'Réduire l’écran' : 'Plein écran'}
                  onClick={fullscreen}
                >
                  {full ? <Minimize size={18} /> : <Maximize size={18} />}
                </button>
              )}
              <button
                type="button"
                className="deck-glass"
                data-primary
                onClick={() => hide(true)}
                aria-label="Masquer la présentation"
                title="Masquer la présentation (Échap)"
              >
                <EyeOff size={18} />
                <span>Masquer</span>
              </button>
              <button
                type="button"
                className="deck-tool"
                onClick={() => (publicDemo ? back() : hide(true))}
                aria-label="Quitter la présentation"
                title="Quitter la présentation"
              >
                <X size={20} />
              </button>
            </div>
          </header>
          <div
            className={'deck-viewport' + (marking ? ' marking' : '')}
            onTouchStart={begin}
            onTouchEnd={finish}
            ref={viewport}
          >
            <div key={index} className="deck-page">
              <Content
                slide={current}
                overlay={marking && dock ? <Explain dock={dock} /> : undefined}
                modelReady={modelReady}
              />
            </div>
          </div>
          <footer className={'deck-footer' + (marking ? ' explaining' : '')}>
            <span className="deck-counter" role="status" aria-atomic="true">
              <b>{two(index + 1)}</b>
              <span> / </span>
              {two(slides.length)}
              <span className="sr-only"> · {name(current)}</span>
            </span>
            {marking && <div className="explain-dock" ref={attach} />}
            {!marking && (
              <nav aria-label="Vues de la présentation">
                {slides.map((slide, i) => {
                  const Icon = sections[slide.kind].icon
                  return (
                    <button
                      type="button"
                      key={i}
                      aria-label={name(slide)}
                      aria-current={index === i ? 'step' : undefined}
                      title={name(slide)}
                      onClick={() => change(i)}
                    >
                      <Icon size={16} />
                      <span>{name(slide)}</span>
                    </button>
                  )
                })}
              </nav>
            )}
            <div className="deck-arrows">
              {slides.length > 1 && (
                <button
                  type="button"
                  className="deck-glass"
                  disabled={index === 0}
                  onClick={() => change(index - 1)}
                  aria-label="Vue précédente"
                >
                  <ChevronLeft size={18} />
                </button>
              )}
              <button
                type="button"
                className="deck-light"
                onClick={() => (last ? hide(true) : change(index + 1))}
                aria-label={last ? 'Terminer' : 'Vue suivante'}
              >
                <span>{last ? 'Terminer' : 'Vue suivante'}</span>
                {last ? <Pause size={17} /> : <ChevronRight size={18} />}
              </button>
            </div>
          </footer>
        </>
      )}
    </dialog>,
    document.body,
  )
}
