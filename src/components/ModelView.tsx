import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Box,
  Camera,
  Hand,
  LoaderCircle,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
} from 'lucide-react'
import type { createScene, Direction, Finish } from '../model/scene'
import { ErrorBox, Working } from './Controls'
import '../styles/model.css'

const views: Record<Direction, string> = {
  oblique: '3/4',
  front: 'Face',
  right: 'Profil',
  top: 'Dessus',
  bottom: 'Dessous',
  back: 'Arrière',
}
const surfaces: Record<Finish, string> = { colour: 'Couleur', white: 'Plâtre', mesh: 'Maillage' }
const marks = [17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27]
const units = [
  '',
  'Incisive centrale',
  'Incisive latérale',
  'Canine',
  'Première prémolaire',
  'Deuxième prémolaire',
  'Première molaire',
  'Deuxième molaire',
]
type Controller = ReturnType<typeof createScene>
export function ModelView({
  url,
  embedded = false,
  withTray = false,
  overlay,
  onReady,
}: {
  url?: string
  embedded?: boolean
  withTray?: boolean
  overlay?: ReactNode
  onReady?: (ready: boolean) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const controller = useRef<Controller | null>(null)
  const [error, setError] = useState('')
  const [playing, setPlaying] = useState(false)
  const [count, setCount] = useState(0)
  const [selected, select] = useState<number | null>(null)
  const [surface, setSurface] = useState<Finish>('colour')
  const [retry, setRetry] = useState(0)
  const [tray, setTray] = useState(false)
  const [loading, prepare] = useState(false)
  const [layerError, warn] = useState('')
  const [percentage, position] = useState(0)
  const animation = useRef(0)
  function stop() {
    if (animation.current) cancelAnimationFrame(animation.current)
    animation.current = 0
  }
  function apply(value: number) {
    position(value)
    controller.current?.place(value / 100)
  }
  function glide(goal: number) {
    stop()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || percentage === goal) {
      apply(goal)
      return
    }
    const start = performance.now()
    const duration = Math.max(270, Math.abs(percentage - goal) * 10)
    const move = (time: number) => {
      const progress = Math.min(1, Math.max(0, (time - start) / duration))
      apply(percentage + (goal - percentage) * progress * progress * (3 - 2 * progress))
      if (progress < 1) animation.current = requestAnimationFrame(move)
      else animation.current = 0
    }
    animation.current = requestAnimationFrame(move)
  }
  async function toggleTray(active: boolean) {
    const scene = controller.current
    if (!scene || url) return
    stop()
    warn('')
    if (!active) {
      scene.place(null)
      setTray(false)
      return
    }
    prepare(true)
    try {
      await scene.showTray()
      if (controller.current === scene) {
        position(0)
        setTray(true)
      }
    } catch {
      if (controller.current === scene) warn('L’aligneur de démonstration n’a pas pu être chargé.')
    } finally {
      if (controller.current === scene) prepare(false)
    }
  }
  useEffect(() => {
    let cancelled = false
    const request = new AbortController()
    setTray(false)
    prepare(false)
    setCount(0)
    setError('')
    setPlaying(false)
    setSurface('colour')
    select(null)
    warn('')
    async function mount() {
      try {
        const data = url
          ? await fetch(url, {
              signal: request.signal,
              cache: 'no-store',
              credentials: 'same-origin',
            }).then(async (r) => {
              if (!r.ok) throw new Error('Modèle indisponible. Actualisez le dossier puis réessayez.')
              return new Uint8Array(await r.arrayBuffer())
            })
          : undefined
        const { createScene } = await import('../model/scene')
        if (cancelled) return
        const scene = createScene(
          host.current!,
          data,
          select,
          () => setError('Le rendu 3D a été interrompu. Relancez la vue.'),
          embedded,
        )
        controller.current = scene
        setCount(scene.triangles)
        if (withTray && !url) void toggleTray(true)
      } catch (error) {
        if (!cancelled)
          setError(error instanceof Error ? error.message : 'Le modèle n’a pas pu être affiché.')
      }
    }
    void mount()
    return () => {
      cancelled = true
      stop()
      request.abort()
      controller.current?.dispose()
      controller.current = null
    }
  }, [url, retry, embedded, withTray])
  function play(start: boolean) {
    setPlaying(start)
    controller.current?.spin(start)
  }
  function orient(view: Direction) {
    play(false)
    controller.current?.view(view)
  }
  function paint(value: Finish) {
    setSurface(value)
    controller.current?.material(value)
  }
  const ready = count > 0 && !error
  const locked = !!overlay
  useLayoutEffect(() => {
    if (locked) {
      stop()
      play(false)
    }
  }, [locked])
  useEffect(() => {
    onReady?.(ready && !loading)
  }, [ready, onReady, loading])
  return (
    <section
      className={'model-view' + (embedded ? ' embedded' : '')}
      aria-label="Explorateur 3D"
      data-tray={tray || undefined}
    >
      <div className="model-scene">
        <div ref={host} inert={locked} className="model-render" />
        {error ? (
          <div className="model-loading">
            <ErrorBox error={error} />
            <button
              className="btn light sm"
              onClick={() => {
                setRetry((n) => n + 1)
              }}
            >
              Relancer la vue
            </button>
          </div>
        ) : !ready ? (
          <div className="model-loading">
            <Working label="Préparation de la vue 3D…" />
          </div>
        ) : (
          <>
            <div className="model-chip">
              <Box size={15} />
              {url
                ? 'Modèle STL'
                : selected
                  ? 'Dent ' + selected + ' · ' + units[selected % 10]
                  : 'Arcade de démonstration'}
            </div>
            <div className="model-zoom" inert={locked}>
              <button
                title="Zoom avant"
                aria-label="Zoom avant 3D"
                onClick={() => controller.current?.zoom(1.25)}
              >
                <Plus size={18} />
              </button>
              <button
                title="Zoom arrière"
                aria-label="Zoom arrière 3D"
                onClick={() => controller.current?.zoom(0.8)}
              >
                <Minus size={18} />
              </button>
              <button
                title="Réinitialiser la vue"
                aria-label="Réinitialiser la vue 3D"
                onClick={() => {
                  orient('oblique')
                  controller.current?.select(null)
                }}
              >
                <RotateCcw size={17} />
              </button>
            </div>
            <div className="model-toggles" inert={locked}>
              <button
                disabled={locked}
                className="model-spin"
                aria-pressed={playing}
                onClick={() => play(!playing)}
              >
                {playing ? <Pause size={15} /> : <Play size={15} />}
                {playing ? 'Pause' : 'Rotation'}
              </button>
              {!url && (
                <button
                  className="tray-toggle"
                  type="button"
                  aria-label="Aligneur 3D"
                  aria-pressed={tray}
                  title={tray ? 'Masquer l’aligneur' : 'Afficher l’aligneur de démonstration'}
                  onClick={() => void toggleTray(!tray)}
                  disabled={loading}
                >
                  {loading ? (
                    <LoaderCircle className="spin" size={16} />
                  ) : (
                    <svg
                      width="18"
                      height="16"
                      viewBox="0 0 24 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M2 4Q2 1 4.3 1.5Q6 1.5 6.3 5.2C6.5 9.5 8.5 13.3 12 13.3S17.5 9.5 17.7 5.2Q18 1.5 19.7 1.5Q22 1 22 4C22 14.5 17 18.5 12 18.5S2 14.5 2 4Z" />
                      <path d="m8 12-1.6 3.9m5.6-2.6v5.1m3.9-6.4 1.6 3.9" />
                    </svg>
                  )}
                  Aligneur
                </button>
              )}
            </div>
            {!embedded && (
              <button
                className="model-camera"
                onClick={() => controller.current?.save()}
                aria-label="Exporter la vue 3D en PNG"
                title="Exporter la vue en PNG"
              >
                <Camera size={18} />
              </button>
            )}
            {overlay}
          </>
        )}
      </div>
      {layerError && <ErrorBox error={layerError} />}
      {ready && tray && (
        <div className="tray-position" inert={locked}>
          <button
            type="button"
            onClick={() => glide(0)}
            aria-label="Écarter l’aligneur"
            aria-pressed={percentage === 0}
          >
            <ArrowDownToLine size={15} />
            Écarter
          </button>
          <input
            type="range"
            style={{ '--tray-position': percentage + '%' } as CSSProperties}
            min="0"
            max="100"
            step="1"
            value={Math.round(percentage)}
            aria-label="Position de l’aligneur"
            aria-valuetext={
              percentage === 0
                ? 'Écarté'
                : percentage === 100
                  ? 'En place'
                  : Math.round(percentage) + ' %'
            }
            onPointerDown={stop}
            onChange={(e) => {
              stop()
              apply(Number(e.target.value))
            }}
          />
          <button
            type="button"
            onClick={() => glide(100)}
            aria-label="Placer l’aligneur"
            aria-pressed={percentage === 100}
          >
            <ArrowUpToLine size={15} />
            Placer
          </button>
        </div>
      )}
      {ready && (
        <div className="model-access" inert={locked}>
          <div className="model-views">
            {(Object.keys(views) as Direction[]).map((d) => (
              <button key={d} onClick={() => orient(d)}>
                {views[d]}
              </button>
            ))}
          </div>
          <div className="model-finishes">
            {(Object.keys(surfaces) as Finish[]).map((k) => (
              <button key={k} aria-pressed={k === surface} onClick={() => paint(k)}>
                {k === 'colour' && url ? 'Bleu' : surfaces[k]}
              </button>
            ))}
          </div>
        </div>
      )}
      {ready && !url && !embedded && (
        <div className="model-teeth">
          {marks.map((n) => (
            <button
              key={n}
              aria-label={'Dent ' + n}
              aria-pressed={selected === n}
              onClick={() => controller.current?.select(selected === n ? null : n)}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      {ready && (
        <div className="model-notice">
          <span>
            <Hand size={14} />
            {locked
              ? 'Fermez les outils pour manipuler le modèle.'
              : embedded && !url
                ? 'Faites glisser le modèle ou sélectionnez une dent.'
                : 'Glissez pour tourner · Pincez ou utilisez la molette pour zoomer'}
          </span>
          {!embedded && (
            <span>
              {count.toLocaleString('fr-FR')} triangles{tray ? ' · Arcade seule' : ''}
            </span>
          )}
          {!embedded && !url && (
            <button className="link" onClick={() => controller.current?.sample()}>
              {tray ? 'Télécharger l’arcade seule en STL' : 'Télécharger l’exemple STL'}
            </button>
          )}
        </div>
      )}
      {!embedded && (
        <p className="hint">
          {url
            ? 'Fichier fictif · Vue sans échelle ni mesure.'
            : 'Illustration générique indépendante du dossier. Cliquez sur une dent pour la repérer.'}{' '}
          Aucune utilisation clinique.
        </p>
      )}
    </section>
  )
}
