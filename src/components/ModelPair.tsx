import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import {
  ArrowLeftRight,
  Camera,
  ChevronsLeftRight,
  Columns2,
  Link2,
  Minus,
  Plus,
  RotateCcw,
  SplitSquareHorizontal,
  Unlink2,
} from 'lucide-react'
import type { CameraPose, Direction, Finish } from '../model/scene'
import { printPair, type PairScene } from '../model/pairPrint'
import { getModel } from '../lib/getModel'
import { ErrorBox, Working } from './Controls'
import '../styles/model-pair.css'

type Model = { id: string; url: string; date: string; title: string }
type Source = Model | { id: string; title: string; date?: undefined; url?: undefined }
type Index = 0 | 1
const labels = ['A', 'B'] as const
const sample: Source[] = [
  { id: 'plain', title: 'Arcade seule' },
  { id: 'tray', title: 'Avec aligneur' },
]
const directions: [Direction, string][] = [
  ['oblique', '3/4'],
  ['front', 'Face'],
  ['right', 'Profil'],
  ['top', 'Dessus'],
  ['bottom', 'Dessous'],
  ['back', 'Arrière'],
]

function Divider({ value, change }: { value: number; change: (n: number) => void }) {
  function move(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    change(Math.min(100, Math.max(0, Math.round(((e.clientX - box.left) * 100) / box.width))))
  }
  return (
    <div
      className="pair-divider"
      role="slider"
      aria-label="Position de la séparation 3D"
      tabIndex={0}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={value + ' % de la vue de gauche'}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e)
      }}
      onKeyDown={(e) => {
        const keys: Record<string, number> = {
          Home: 0,
          End: 100,
          ArrowRight: value + 1,
          ArrowUp: value + 1,
          ArrowLeft: value - 1,
          ArrowDown: value - 1,
          PageUp: value + 10,
          PageDown: value - 10,
        }
        if (!Object.hasOwn(keys, e.key)) return
        e.preventDefault()
        change(Math.min(100, Math.max(0, keys[e.key])))
      }}
    >
      <span>
        <ChevronsLeftRight size={22} />
      </span>
    </div>
  )
}

export default function ModelPair({ models }: { models?: Model[] }) {
  const files: Source[] = models ?? sample
  const [picked, pick] = useState<[string, string]>(() =>
    models ? [files[1]?.id, files[0]?.id] : [files[0]?.id, files[1]?.id],
  )
  const [flipped, flip] = useState(false)
  const [split, divide] = useState(() => matchMedia('(max-width: 680px)').matches)
  const [value, slide] = useState(50)
  const [linked, link] = useState(true)
  const [active, activate] = useState<Index>(0)
  const [shared, share] = useState(false)
  const [finish, paint] = useState<Finish>('colour')
  const [retry, again] = useState(0)
  const [ready, setReady] = useState(false)
  const [error, warn] = useState('')
  const [saveError, saveWarn] = useState('')
  const [saving, setSaving] = useState(false)
  const hostA = useRef<HTMLDivElement>(null)
  const hostB = useRef<HTMLDivElement>(null)
  const pair = useRef<[PairScene, PairScene] | null>(null)
  const camera = useRef<CameraPose | null>(null)
  const sync = useRef(true)
  const a = files.find((f) => f.id === picked[0])
  const b = files.find((f) => f.id === picked[1])
  const missing = !a || !b
  const urlA = a?.url,
    urlB = b?.url
  function match(enable: boolean) {
    sync.current = enable
    link(enable)
    const scenes = pair.current
    if (enable && scenes) scenes[active === 0 ? 1 : 0].align(scenes[active].pose())
  }
  useEffect(() => {
    if (missing) return
    const request = new AbortController()
    const { signal } = request
    setReady(false)
    warn('')
    saveWarn('')
    let left: PairScene | undefined, right: PairScene | undefined
    const report = (message: string) => {
      if (signal.aborted) return
      warn(message)
      setReady(false)
    }
    function failed() {
      report('Le rendu 3D a été interrompu. Relancez la comparaison.')
    }
    function follow(from: Index, next: CameraPose) {
      if (!pair.current || signal.aborted) return
      camera.current = next
      if (sync.current) pair.current[from === 0 ? 1 : 0].align(next)
    }
    function clear() {
      pair.current = null
      left?.dispose()
      right?.dispose()
      left = right = undefined
    }
    async function start() {
      try {
        const [{ createScene }, first, second] = await Promise.all([
          import('../model/scene'),
          getModel(urlA, signal),
          getModel(urlB, signal),
        ])
        if (signal.aborted) return
        left = createScene(hostA.current!, first, () => {}, failed, {
          panel: 'A',
          onPose: (p) => follow(0, p),
        })
        right = createScene(hostB.current!, second, () => {}, failed, {
          panel: 'B',
          onPose: (p) => follow(1, p),
        })
        if (!urlB) {
          await right.showTray()
          if (signal.aborted) return
          right.place(1)
        }
        const pose = camera.current ?? left.pose()
        left.align(pose)
        right.align(pose)
        pair.current = [left, right]
        setReady(true)
      } catch (e) {
        if (!signal.aborted) {
          clear()
          report(e instanceof Error ? e.message : 'Les modèles ne peuvent pas être comparés.')
        }
      }
    }
    void start()
    return () => {
      request.abort()
      clear()
    }
  }, [urlA, urlB, missing, retry])
  useEffect(() => {
    if (!ready || !pair.current) return
    const [left, right] = pair.current
    const reference = shared ? left.bounds().union(right.bounds()) : undefined
    for (const view of [left, right]) view.fit(reference)
  }, [shared, ready])
  useEffect(() => {
    if (!ready || !pair.current) return
    for (const view of pair.current) view.material(finish)
  }, [finish, ready])
  if (!a || !b)
    return (
      <ErrorBox error="Un modèle sélectionné n’est plus disponible. Fermez la comparaison et vérifiez le dossier." />
    )
  const sources = [a, b]
  const order: Index[] = flipped ? [1, 0] : [0, 1]
  function source(i: Index) {
    return (
      <div className={'pair-source model-' + labels[i]} key={i}>
        <b>{labels[i]}</b>
        {models ? (
          <select
            aria-label={'Modèle ' + labels[i]}
            title={sources[i].title + ' · ' + sources[i].date}
            value={picked[i]}
            onChange={(e) => {
              const file = e.target.value
              if (!file || file === picked[i]) return
              setReady(false)
              activate(i)
              pick(i === 0 ? [file, picked[1]] : [picked[0], file])
            }}
          >
            {files.map((f) => (
              <option key={f.id} value={f.id} disabled={f.id === picked[i === 0 ? 1 : 0]}>
                {f.title} · {f.date}
              </option>
            ))}
          </select>
        ) : (
          <span>{sources[i].title}</span>
        )}
      </div>
    )
  }
  const description = !models
    ? 'Deux illustrations de la même arcade fictive'
    : shared
      ? 'Repère des fichiers conservé, sans recalage automatique'
      : 'Chaque modèle est centré et ajusté séparément'
  function command(action: (scene: PairScene) => void) {
    const scenes = pair.current
    if (!scenes) return
    action(scenes[active])
  }
  async function save() {
    const pairScenes = pair.current
    if (!pairScenes || saving) return
    const panel = (i: Index) => ({
      scene: pairScenes[i],
      side: labels[i],
      label: labels[i] + '   ·   ' + (sources[i].date || sources[i].title),
    })
    setSaving(true)
    saveWarn('')
    try {
      await printPair(
        [panel(order[0]), panel(order[1])],
        split ? value : null,
        description + (linked ? ' · Vues liées' : ' · Vues indépendantes'),
      )
    } catch (e) {
      saveWarn(e instanceof Error ? e.message : 'La comparaison n’a pas pu être enregistrée.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <section className="pair-workspace" aria-label="Comparaison 3D">
      <div className="pair-sources">
        {source(order[0])}
        <button
          type="button"
          className="icon-btn"
          title="Inverser"
          aria-label="Inverser les deux modèles"
          onClick={() => flip(!flipped)}
        >
          <ArrowLeftRight size={18} />
        </button>
        {source(order[1])}
      </div>
      <div className="pair-actions" inert={!ready}>
        <div className="pair-choices" role="group" aria-label="Disposition des modèles">
          <button type="button" aria-pressed={!split} onClick={() => divide(false)}>
            <Columns2 size={16} />
            Côte à côte
          </button>
          <button
            type="button"
            aria-pressed={split}
            onClick={() => {
              match(true)
              divide(true)
            }}
          >
            <SplitSquareHorizontal size={16} />
            Superposer
          </button>
        </div>
        <button
          type="button"
          className="pair-lock"
          aria-label="Lier les vues"
          aria-pressed={linked}
          onClick={() => {
            if (split) divide(false)
            match(!linked)
          }}
        >
          {linked ? <Link2 size={16} /> : <Unlink2 size={16} />}
          Lier les vues
        </button>
        <button
          type="button"
          className="pair-save"
          onClick={() => void save()}
          aria-label="Exporter la comparaison 3D en PNG"
          disabled={saving}
        >
          <Camera size={17} /> {saving ? 'Capture…' : 'PNG'}
        </button>
      </div>
      <ErrorBox error={saveError} />
      <div
        className={'pair-stage' + (split ? ' split' : '')}
        style={{ '--pair-cut': value + '%' } as CSSProperties}
        aria-busy={!ready && !error}
      >
        {order.map((i) => (
          <div
            key={i}
            className={'model-scene pair-scene model-' + labels[i]}
            data-active={!linked && active === i ? true : undefined}
            onPointerDownCapture={() => activate(i)}
          >
            <div ref={i === 0 ? hostA : hostB} className="model-render" />
            {ready &&
              (linked ? (
                <span className="pair-mark">{labels[i]}</span>
              ) : (
                <button
                  type="button"
                  className="pair-mark"
                  aria-label={'Agir sur le modèle ' + labels[i]}
                  aria-pressed={active === i}
                  onClick={() => activate(i)}
                >
                  {labels[i]}
                </button>
              ))}
          </div>
        ))}
        {split && ready && <Divider value={value} change={slide} />}
        {!ready && (
          <div className="pair-loading">
            {error ? (
              <>
                <ErrorBox error={error} />
                <button type="button" className="btn light sm" onClick={() => again((n) => n + 1)}>
                  Relancer la comparaison
                </button>
              </>
            ) : (
              <Working label="Préparation des deux modèles…" />
            )}
          </div>
        )}
      </div>
      {ready && (
        <>
          <div className="pair-toolbar">
            <div className="pair-zoom" role="group" aria-label="Cadrage">
              <button
                type="button"
                aria-label="Zoom arrière 3D"
                title="Zoom arrière"
                onClick={() => command((s) => s.zoom(0.8))}
              >
                <Minus size={17} />
              </button>
              <button
                type="button"
                aria-label="Zoom avant 3D"
                title="Zoom avant"
                onClick={() => command((s) => s.zoom(1.25))}
              >
                <Plus size={17} />
              </button>
              <button
                type="button"
                aria-label="Réinitialiser la comparaison 3D"
                title="Réinitialiser les deux vues"
                onClick={() => {
                  pair.current?.forEach((scene) => scene.view('oblique'))
                  slide(50)
                }}
              >
                <RotateCcw size={16} />
              </button>
            </div>
            <div
              className="pair-directions"
              role="group"
              aria-label={linked ? 'Orientation des modèles' : 'Orientation du modèle ' + labels[active]}
            >
              {directions.map(([id, text]) => (
                <button type="button" key={id} onClick={() => command((s) => s.view(id))}>
                  {text}
                </button>
              ))}
            </div>
            <div className="pair-choices" role="group" aria-label="Aspect des deux modèles">
              {(['colour', 'white', 'mesh'] as const).map((id, i) => (
                <button type="button" key={id} aria-pressed={finish === id} onClick={() => paint(id)}>
                  {[models ? 'Bleu' : 'Couleur', 'Plâtre', 'Maillage'][i]}
                </button>
              ))}
            </div>
          </div>
          <p className="pair-instructions">
            {split
              ? 'Glissez la barre ou tournez la vue.'
              : linked
                ? 'Tournez un modèle pour faire pivoter les deux.'
                : 'Touchez A ou B. Vue active · ' + labels[active] + '.'}
          </p>
          <div className="pair-legend">
            {models && (
              <label>
                <input type="checkbox" checked={shared} onChange={(e) => share(e.target.checked)} />
                Repère d’origine commun
              </label>
            )}
            <p>
              {description}.{' '}
              {shared && 'Vérifiez que les fichiers utilisent la même unité et la même origine. '}Sans
              mesure ni interprétation clinique.
            </p>
          </div>
        </>
      )}
    </section>
  )
}
