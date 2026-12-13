import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  Focus,
  Hand,
  Layers,
  LoaderCircle,
  Maximize,
  Minimize,
  Minus,
  Plus,
  QrCode,
  Redo2,
  RotateCcw,
  Share2,
  Undo2,
  X,
} from 'lucide-react'
import { Brand, Mark } from '../components/Brand'
import { alternateView } from '../galerie/collection'
import {
  apply,
  collections,
  collectionOf,
  encode,
  initialStyle,
  linkFor,
  mix,
  pigments,
  positions,
  type Brush,
  type Style,
} from './palette'
import type { view } from './view'
import './studio.css'

const Souvenir = lazy(() => import('./Souvenir'))
export type Viewer = ReturnType<typeof view>
type Props = {
  initial?: Style
  gallery?: string
  onChange?: (style: Style) => void
  preview?: boolean
  close?: () => void
}
type ToolProps = { name: string; children: ReactNode; onClick: () => void; off?: boolean }
function Tool({ name, children, onClick, off }: ToolProps) {
  return (
    <button
      type="button"
      className="colour-tool"
      aria-label={name}
      title={name}
      disabled={off}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
function tint(colour: number) {
  return { '--dye': pigments[colour][1] } as CSSProperties
}
function Swatch({ colour }: { colour: number }) {
  return <i className="colour-gem" aria-hidden="true" style={tint(colour)} />
}
const odd = (index: number) => index % 2 === 0
function scopeOf(brush: Brush, index: number, selected: number) {
  if (brush === 'one') return index === selected
  if (brush === 'all') return true
  return odd(index) === (brush === 'odd')
}
function Finish({ style, onChange }: { style: Style; onChange: (style: Style) => void }) {
  return (
    <div className="colour-finish" role="group" aria-label="Matière des attaches">
      {(['metal', 'ceramic'] as const).map((f) => (
        <button
          type="button"
          key={f}
          onClick={() => onChange({ ...style, finish: f })}
          aria-pressed={style.finish === f}
        >
          <i data-surface={f} aria-hidden="true" />
          {f === 'metal' ? 'Métal' : 'Céramique'}
        </button>
      ))}
    </div>
  )
}
function useArcade(first: Style, pick: (index: number) => void) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer | null>(null)
  const [phase, set] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, tryAgain] = useState(0)
  const latest = useRef(first)
  useLayoutEffect(() => {
    latest.current = first
    viewer.current?.paint(first)
  }, [first])
  useEffect(() => {
    let active = true
    const failed = () => {
      if (active) set('error')
    }
    void import('./view')
      .then(({ view }) => {
        if (!active || !host.current) return
        viewer.current = view(host.current, latest.current, pick, failed)
        set('ready')
      })
      .catch(failed)
    return () => {
      active = false
      viewer.current?.dispose()
      viewer.current = null
    }
  }, [pick, attempt])
  return {
    host,
    viewer,
    phase,
    retry: () => {
      set('loading')
      tryAgain((n) => n + 1)
    },
  }
}
export default function Studio({ initial, preview = false, onChange, close, gallery }: Props) {
  const [edits, record] = useState(() => ({ all: [initial ?? initialStyle()], step: 0 }))
  const style = edits.all[edits.step]
  const [brush, scope] = useState<Brush>('all')
  const [selected, select] = useState(5)
  const [open, spread] = useState(() => alternateView(gallery, 'couleurs'))
  const [share, present] = useState(false)
  const [full, expand] = useState(!!document.fullscreenElement)
  const [hover, touch] = useState<number | null>(null)
  const [fullError, notice] = useState(false)
  const choose = useCallback((index: number) => {
    select(index)
    scope('one')
  }, [])
  const { host, viewer, phase, retry } = useArcade(style, choose)
  useLayoutEffect(() => {
    // Keep an exploded view when arriving from the gallery or retrying.
    if (phase === 'ready' && open) viewer.current?.separate(true)
  }, [phase])
  const pin = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    if (phase === 'ready' && pin.current)
      viewer.current?.indicate(pin.current, brush === 'one' ? selected : -1)
  }, [phase, brush, selected, viewer])
  const current = collectionOf(style)
  const active = style.bands.filter((_, index) => scopeOf(brush, index, selected))
  const solid = active.every((c) => c === active[0]) ? active[0] : -1
  const alternate = brush === 'odd' || brush === 'even'
  function change(next: Style) {
    if (encode(style) === encode(next)) return
    const all = [...edits.all.slice(Math.max(0, edits.step - 39), edits.step + 1), next]
    record({ all, step: all.length - 1 })
    onChange?.(next)
  }
  function undo(n: number) {
    const step = edits.step + n
    if (!edits.all[step]) return
    record({ ...edits, step })
    onChange?.(edits.all[step])
  }
  function compose(i: number) {
    scope('all')
    change(i < 0 ? mix(style) : { ...style, bands: [...collections[i].bands] })
  }
  function chooseOne(index: number) {
    choose(index)
    viewer.current?.focus(index)
  }
  function separate() {
    spread(!open)
    viewer.current?.separate(!open)
  }
  useEffect(() => {
    const update = () => expand(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])
  async function toggleFull() {
    notice(false)
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      notice(true)
    }
  }
  const caption =
    brush === 'one'
      ? 'Dent ' + positions[selected]
      : alternate
        ? 'Série ' + (brush === 'odd' ? 'A' : 'B')
        : 'Toute l’arcade'
  const ink = hover ?? solid
  return (
    <div
      className={'colour-room' + (preview ? ' compact' : '') + (close ? ' at-chair' : '')}
      data-style={encode(style)}
      onKeyDown={(e) => {
        if (share || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.altKey) return
        e.preventDefault()
        e.stopPropagation()
        undo(e.shiftKey ? 1 : -1)
      }}
    >
      {!preview && (
        <header className="colour-bar">
          {close ? (
            <button type="button" className="colour-back" onClick={close}>
              <ArrowLeft size={18} />
              <span>Retour à la 3D</span>
            </button>
          ) : (
            <Brand />
          )}
          {close ? (
            <span className="colour-badge">
              <Mark />
              Super Orto
            </span>
          ) : (
            <Link to="/demo" className="colour-demo">
              Voir la démo <ArrowUpRight size={16} />
            </Link>
          )}
          {!close && document.fullscreenEnabled && (
            <Tool name={full ? 'Quitter le plein écran' : 'Plein écran'} onClick={toggleFull}>
              {full ? <Minimize /> : <Maximize />}
            </Tool>
          )}
          <button type="button" className="colour-send" onClick={() => present(true)}>
            <Share2 size={17} />
            Partager
          </button>
          {!close && (
            <Link
              to={gallery ?? '/#attaches'}
              replace={!!gallery}
              className="colour-tool colour-exit"
              aria-label={gallery ? 'Retour à la galerie' : 'Fermer l’atelier'}
            >
              <X />
            </Link>
          )}
        </header>
      )}
      <div className="colour-layout">
        {preview ? (
          <div className="colour-top">
            <Finish style={style} onChange={change} />
            <Tool name="Autres couleurs au hasard" onClick={() => compose(-1)}>
              <Dices />
            </Tool>
          </div>
        ) : (
          <div className="colour-title">
            <p>
              <span />
              <span />
              L’atelier 3D
            </p>
            <h1>
              Un sourire <em>en couleurs.</em>
            </h1>
          </div>
        )}
        <div className="colour-object" data-open={open}>
          <div className="colour-shadow" aria-hidden="true">
            <i />
            <i />
          </div>
          <div
            className="colour-view"
            role="group"
            aria-label="Arcade en trois dimensions"
            aria-description="Glissez pour tourner ou utilisez les flèches. Les touches plus et moins règlent le zoom. Les numéros permettent de choisir chaque dent."
            ref={host}
            tabIndex={0}
          />
          <span ref={pin} className="colour-pin" aria-hidden="true" hidden={brush !== 'one'}>
            <b>{positions[selected]}</b>
          </span>
          {phase === 'loading' && (
            <div className="colour-load" role="status">
              <LoaderCircle className="spin" size={20} />
              Préparation du modèle…
            </div>
          )}
          {phase === 'error' && (
            <div className="colour-load" role="alert">
              La 3D est indisponible.
              <button type="button" onClick={retry}>
                Réessayer
              </button>
            </div>
          )}
        </div>
        <div className="colour-details">
          <div className="colour-camera" role="group" aria-label="Points de vue de l’arcade">
            {!preview && (
              <Tool name="Voir le côté gauche" onClick={() => viewer.current?.profile(-1)}>
                <ChevronLeft />
              </Tool>
            )}
            <button type="button" onClick={() => viewer.current?.front()}>
              <Focus size={17} />
              Face
            </button>
            {!preview && (
              <Tool name="Voir le côté droit" onClick={() => viewer.current?.profile(1)}>
                <ChevronRight />
              </Tool>
            )}
            <i />
            <Tool name="Zoom arrière" onClick={() => viewer.current?.zoom(-0.55)}>
              <Minus />
            </Tool>
            <Tool name="Zoom avant" onClick={() => viewer.current?.zoom(0.55)}>
              <Plus />
            </Tool>
            <Tool name="Recentrer l’arcade" onClick={() => viewer.current?.reset()}>
              <RotateCcw />
            </Tool>
            <i />
            <button type="button" className="colour-explode" aria-pressed={open} onClick={separate}>
              {open ? <Box size={17} /> : <Layers size={17} />}
              {open ? 'Réunir' : 'Vue éclatée'}
            </button>
          </div>
          {!preview && (
            <p className="colour-hint">
              <Hand size={14} />
              {open
                ? 'Observez le fil, les attaches et les élastiques séparément.'
                : 'Glissez pour tourner. Touchez une dent pour la colorer.'}
            </p>
          )}
        </div>
        <section className="colour-controls" aria-label="Personnalisation">
          {!preview && (
            <div className="colour-row colour-materials">
              <h2>Attaches</h2>
              <Finish style={style} onChange={change} />
            </div>
          )}
          <div className="colour-row colour-head">
            <h2>{preview ? 'Élastiques' : 'Couleur des élastiques'}</h2>
            <Tool name="Annuler la dernière modification" off={!edits.step} onClick={() => undo(-1)}>
              <Undo2 />
            </Tool>
            {!preview && (
              <Tool
                name="Rétablir la modification"
                off={edits.step === edits.all.length - 1}
                onClick={() => undo(1)}
              >
                <Redo2 />
              </Tool>
            )}
          </div>
          <div className="colour-brush" role="group" aria-label="Appliquer la couleur">
            <button type="button" aria-pressed={brush === 'all'} onClick={() => scope('all')}>
              Tous
            </button>
            <button type="button" aria-pressed={alternate} onClick={() => scope('odd')}>
              Un sur deux
            </button>
            <button type="button" aria-pressed={brush === 'one'} onClick={() => scope('one')}>
              Un à un
            </button>
          </div>
          {alternate && (
            <div className="colour-groups" role="group" aria-label="Choisir la série">
              {(['odd', 'even'] as const).map((b, i) => (
                <button type="button" key={b} aria-pressed={brush === b} onClick={() => scope(b)}>
                  <span aria-hidden="true">
                    {Array.from({ length: 6 }, (_, n) => (
                      <i key={n} data-lit={n % 2 === i} />
                    ))}
                  </span>
                  Série {i ? 'B' : 'A'}
                </button>
              ))}
            </div>
          )}
          <div className="colour-choice" role="status" aria-atomic="true">
            <span>{caption}</span>
            <b>{ink === -1 ? 'Multicolore' : pigments[ink][0]}</b>
          </div>
          <div
            className="colour-swatches"
            role="group"
            aria-label="Nuancier des élastiques"
            onPointerLeave={() => touch(null)}
          >
            {pigments.map(([title], index) => (
              <button
                type="button"
                key={title}
                aria-label={title}
                aria-pressed={index === solid}
                title={title}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') touch(index)
                }}
                onFocus={(e) => {
                  if (e.currentTarget.matches(':focus-visible')) touch(index)
                }}
                onBlur={() => touch(null)}
                onClick={() => {
                  change(apply(style, index, brush, selected))
                  touch(null)
                }}
              >
                <Swatch colour={index} />
              </button>
            ))}
          </div>
          <div className="colour-line" role="group" aria-label="Choisir une dent">
            {positions.map((id, index) => (
              <button
                type="button"
                style={tint(style.bands[index])}
                key={id}
                aria-label={'Dent ' + id + ' · ' + pigments[style.bands[index]][0]}
                aria-pressed={brush === 'one' && selected === index}
                data-first={index === 6}
                data-active={scopeOf(brush, index, selected)}
                onClick={() => chooseOne(index)}
              >
                <i aria-hidden="true" />
                {id}
              </button>
            ))}
          </div>
          {!preview && (
            <>
              <div className="colour-row colour-ideas">
                <h2>Inspirations</h2>
                <button type="button" className="colour-dice" onClick={() => compose(-1)}>
                  <Dices size={16} />
                  Au hasard
                </button>
              </div>
              <div className="colour-presets" role="group" aria-label="Palettes suggérées">
                {collections.map(({ bands, title }, i) => (
                  <button
                    type="button"
                    key={title}
                    onClick={() => compose(i)}
                    aria-pressed={current === i}
                  >
                    <span aria-hidden="true">
                      {[...new Set(bands)].slice(0, 4).map((n) => (
                        <i style={tint(n)} key={n} />
                      ))}
                    </span>
                    {title}
                    {current === i && <Check size={12} />}
                  </button>
                ))}
              </div>
              <button type="button" className="colour-keep" onClick={() => present(true)}>
                Garder ma palette <QrCode size={18} />
              </button>
            </>
          )}
          {preview && (
            <Link to={linkFor(style)} className="colour-keep">
              Ouvrir l’atelier <ArrowUpRight size={17} />
            </Link>
          )}
        </section>
      </div>
      {!preview && (
        <p className="colour-fine">
          {fullError
            ? 'Plein écran indisponible dans ce navigateur.'
            : 'Arcade fictive · Les couleurs sont indicatives et dépendent du matériel disponible.'}
        </p>
      )}
      {share && (
        <Suspense
          fallback={
            <div className="colour-load" role="status">
              Préparation du partage…
            </div>
          }
        >
          <Souvenir
            style={style}
            viewer={phase === 'ready' ? viewer.current : null}
            close={() => present(false)}
          />
        </Suspense>
      )}
    </div>
  )
}
