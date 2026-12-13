import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Box, Camera, Hand, Minus, Pause, Play, Plus, RotateCcw } from 'lucide-react'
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
  overlay,
  onReady,
}: {
  url?: string
  embedded?: boolean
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
  useEffect(() => {
    let cancelled = false
    const stop = new AbortController()
    async function mount() {
      try {
        const data = url
          ? await fetch(url, {
              signal: stop.signal,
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
      } catch (error) {
        if (!cancelled)
          setError(error instanceof Error ? error.message : 'Le modèle n’a pas pu être affiché.')
      }
    }
    void mount()
    return () => {
      cancelled = true
      stop.abort()
      controller.current?.dispose()
      controller.current = null
    }
  }, [url, retry, embedded])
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
    if (locked) play(false)
  }, [locked])
  useEffect(() => {
    onReady?.(ready)
  }, [ready, onReady])
  return (
    <section className={'model-view' + (embedded ? ' embedded' : '')} aria-label="Explorateur 3D">
      <div className="model-scene">
        <div ref={host} inert={locked} className="model-render" />
        {error ? (
          <div className="model-loading">
            <ErrorBox error={error} />
            <button
              className="btn light sm"
              onClick={() => {
                setCount(0)
                setError('')
                setPlaying(false)
                setSurface('colour')
                select(null)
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
            <button
              disabled={locked}
              className="model-spin"
              aria-pressed={playing}
              onClick={() => play(!playing)}
            >
              {playing ? <Pause size={15} /> : <Play size={15} />}
              {playing ? 'Pause' : 'Rotation'}
            </button>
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
          {!embedded && <span>{count.toLocaleString('fr-FR')} triangles</span>}
          {!embedded && !url && (
            <button className="link" onClick={() => controller.current?.sample()}>
              Télécharger l’exemple STL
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
