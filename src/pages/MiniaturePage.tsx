import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Box,
  Check,
  Download,
  Link2,
  Maximize2,
  Moon,
  Rotate3D,
  RotateCcw,
  Ruler,
  Scan,
  Sun,
  X,
} from 'lucide-react'
import { Brand } from '../components/Brand'
import { useThemeColor } from '../lib/useThemeColor'
import { address, frame, poster, rooms, type Choice } from '../maquette/places'
import { preview } from '../../shared/azur'
import { start, type Phase, type Controller } from '../maquette/stage'
import { Footprint, placeFootprint } from '../maquette/Footprint'
import { miniatureAddress, miniatureLinks, platform } from '../maquette/miniature'
import '../styles/miniature.css'

type Model = ReturnType<typeof miniatureLinks>

function Stamp({ target }: { target: string }) {
  const [stamp, show] = useState('')
  const sheet = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    let active = true
    void import('qrcode')
      .then(({ toDataURL }) =>
        toDataURL(target, {
          margin: 4,
          width: 656,
          errorCorrectionLevel: 'M',
          color: { dark: '#101F41', light: '#FFFFFF' },
        }),
      )
      .then((data) => {
        if (active) show(data)
      })
      .catch(() => {
        if (active) show('error')
      })
    return () => {
      active = false
    }
  }, [target])
  if (stamp === 'error')
    return <p>Ouvrez ce lien sur votre téléphone pour essayer la réalité augmentée.</p>
  const code = stamp && (
    <img src={stamp} width={656} height={656} alt="Code QR vers la maquette publique" />
  )
  return (
    <div className="mn-stamp">
      <button
        disabled={!stamp}
        className="mn-card"
        aria-label="Agrandir le QR code de la maquette"
        onClick={() => sheet.current?.showModal()}
      >
        {code}
        <span>
          <Maximize2 size={15} />
        </span>
      </button>
      <div>
        <h2>Sur votre téléphone</h2>
        <p>Scannez ce code pour poser la maquette sur votre bureau en réalité augmentée.</p>
      </div>
      <dialog
        ref={sheet}
        className="mn-dialog"
        aria-label="La maquette sur votre téléphone"
        onClick={(e) => {
          if (e.target === sheet.current) sheet.current?.close()
        }}
      >
        <div>
          <button aria-label="Fermer le QR code" onClick={() => sheet.current?.close()}>
            <X size={20} />
          </button>
          {code}
          <p>Scannez avec l’appareil photo du téléphone.</p>
        </div>
      </dialog>
    </div>
  )
}

function TakeHome({ model, fallback }: { model: Model; fallback: boolean }) {
  const [device] = useState(platform)
  const desktop = device === 'desktop'
  const native = device === 'apple' || device === 'android'
  return (
    <div className="mn-take">
      {desktop && !fallback ? (
        <Stamp key={model.share} target={model.share} />
      ) : (
        <div className="mn-personal">
          {fallback ? (
            <p role="status">
              La visionneuse ne s’est pas ouverte. Vous pouvez explorer la maquette ici ou télécharger
              son fichier 3D.
            </p>
          ) : (
            <>
              {device === 'apple' ? (
                <a
                  rel="ar"
                  href={model.usdz}
                  className="mn-show mn-apple"
                  aria-label="Poser sur mon bureau"
                  data-text="Poser sur mon bureau"
                >
                  <img alt="" src="/maquette/poser.svg" width={24} height={24} />
                </a>
              ) : device === 'android' ? (
                <a href={model.android} className="mn-show">
                  <Scan size={22} />
                  Poser sur mon bureau
                </a>
              ) : (
                <a href={model.usdz} className="mn-show">
                  <Box size={21} />
                  Ouvrir la maquette 3D
                </a>
              )}
              {native ? (
                <p>
                  Dans {device === 'apple' ? 'Aperçu rapide' : 'la visionneuse Google'}, visez une
                  surface plane et bien éclairée. Le mode réalité augmentée dépend de votre appareil.
                </p>
              ) : (
                <p>
                  Pour la réalité augmentée, ouvrez ce lien dans Safari sur un iPhone ou iPad compatible.
                </p>
              )}
            </>
          )}
        </div>
      )}
      <div className="mn-files">
        <a href={model.usdz} download aria-label="Télécharger le fichier USDZ pour Apple">
          <Download size={15} />
          USDZ
        </a>
        <a href={model.glb} download aria-label="Télécharger le fichier GLB pour Android">
          <Download size={15} />
          GLB
        </a>
        <span>Moins de 9 Mo par fichier</span>
      </div>
    </div>
  )
}

function Studio({ evening }: { evening: boolean }) {
  const [measuring, measure] = useState(true)
  const [enabled, enable] = useState(
    () =>
      !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData &&
      !matchMedia('(prefers-reduced-data: reduce)').matches,
  )
  const [phase, label] = useState<Phase>(enabled ? 'loading' : 'economy')
  const board = useRef<SVGSVGElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<Controller | null>(null)
  const view: Choice = { place: 'plan', evening }
  const choice = useRef(view)
  const live = phase === 'live'
  useLayoutEffect(() => {
    if (live || !board.current) return
    const observer = new ResizeObserver(() => {
      if (board.current) placeFootprint(board.current, frame(choice.current))
    })
    observer.observe(board.current)
    return () => observer.disconnect()
  }, [live])
  useLayoutEffect(() => {
    choice.current = { place: 'plan', evening }
    if (!live && board.current) placeFootprint(board.current, frame(choice.current))
    renderer.current?.select(choice.current)
  }, [evening, live])
  useEffect(() => {
    if (!canvas.current || !enabled) return
    const engine = start(canvas.current, choice.current, label, (v) => {
      if (board.current) placeFootprint(board.current, v)
    })
    renderer.current = engine
    return () => {
      engine.dispose()
      renderer.current = null
    }
  }, [enabled])
  return (
    <div className="mn-studio" data-state={phase} data-dimensions={measuring}>
      <div className="mn-art">
        <Footprint plane={board} />
        <img
          src={poster(view)}
          alt={live ? '' : 'Le Cabinet Azur, maquette des quatre pièces'}
          width={1280}
          height={950}
          draggable={false}
        />
        <canvas
          ref={canvas}
          aria-label="Rotation de la maquette"
          role="slider"
          aria-hidden={!live}
          tabIndex={live ? 0 : -1}
          aria-valuemin={0}
          aria-valuemax={89}
          aria-valuenow={28}
          aria-describedby="mn-instructions"
        />
      </div>
      <div className="mn-controls">
        {live ? (
          <>
            <span id="mn-instructions">
              <Rotate3D size={17} /> Glissez pour tourner
            </span>
            <button
              onClick={() => renderer.current?.reset()}
              aria-label="Recentrer la maquette"
              title="Recentrer"
            >
              <RotateCcw size={17} />
            </button>
          </>
        ) : phase === 'economy' ? (
          <button
            onClick={() => {
              label('loading')
              enable(true)
            }}
          >
            <Rotate3D size={18} />
            Activer la 3D (730 Ko)
          </button>
        ) : (
          <span>{phase === 'still' ? 'Aperçu en image' : 'Préparation de la maquette…'}</span>
        )}
        <button onClick={() => measure((value) => !value)} aria-pressed={measuring}>
          <Ruler size={17} />
          Mesures
        </button>
      </div>
    </div>
  )
}
export default function MiniaturePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const params = new URLSearchParams(location.search)
  const evening = params.get('heure') === 'soir'
  const fallback = params.get('apercu') === '1'
  const model = miniatureLinks(window.location.origin, evening)
  const [copy, setCopy] = useState('')
  const room = rooms.find((r) => r.slug === location.state?.room)
  const back = location.state?.landing ? '/#pavillon' : address({ place: room?.slug ?? 'plan', evening })
  function choose(mode: boolean) {
    if (mode === evening) return
    setCopy('')
    navigate(miniatureAddress(mode, fallback), {
      replace: true,
      preventScrollReset: true,
      state: location.state,
    })
  }
  useThemeColor(evening ? '#141c35' : '#fff9ee')
  useEffect(() => {
    document.title = preview({ place: 'plan', evening }, true).title
  }, [evening])
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  useEffect(() => {
    if (copy !== 'ok') return
    const handle = window.setTimeout(() => setCopy(''), 2500)
    return () => clearTimeout(handle)
  }, [copy])
  const active = useRef(model.share)
  active.current = model.share
  async function share() {
    try {
      await navigator.clipboard.writeText(model.share)
      if (active.current === model.share) setCopy('ok')
    } catch {
      if (active.current === model.share) setCopy(model.share)
    }
  }
  return (
    <main
      className="miniature"
      data-mode={evening ? 'soir' : 'jour'}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setCopy('')
      }}
    >
      <div className="mn-sun" aria-hidden="true" />
      <div className="mn-fronds" aria-hidden="true" />
      <header className="mn-head">
        <Brand />
        <div className="mn-choices" role="group" aria-label="Éclairage de la maquette">
          <button aria-pressed={!evening} onClick={() => choose(false)} aria-label="Jour">
            <Sun size={17} />
            <span>Jour</span>
          </button>
          <button aria-pressed={evening} onClick={() => choose(true)} aria-label="Soir">
            <Moon size={16} />
            <span>Soir</span>
          </button>
        </div>
        <div className="mn-nav">
          <button
            aria-label="Copier le lien de la maquette"
            title="Copier le lien"
            onClick={() => void share()}
          >
            {copy === 'ok' ? <Check size={18} /> : <Link2 size={20} />}
          </button>
          <Link
            to={back}
            aria-label="Revenir à la visite du cabinet"
            title="Revenir à la visite du cabinet"
          >
            <X size={21} />
          </Link>
          {copy && (
            <div className="mn-copy" role="status">
              {copy === 'ok' ? (
                'Lien copié'
              ) : (
                <>
                  <input
                    aria-label="Lien de la maquette"
                    value={copy}
                    readOnly
                    ref={(e) => e?.select()}
                  />
                  <button aria-label="Fermer le lien" onClick={() => setCopy('')}>
                    <X size={16} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </header>
      <div className="mn-content">
        <div className="mn-caption">
          <span className="mn-label">
            <Scan size={18} /> Réalité augmentée
          </span>
          <h1>
            Le cabinet, <em>en miniature.</em>
          </h1>
          <p className="mn-size" aria-label="Largeur 36 cm, profondeur 27,1 cm et hauteur 11,2 cm">
            36 × 27,1 × 11,2 cm
          </p>
        </div>
        <Studio evening={evening} />
        <TakeHome model={model} fallback={fallback} />
      </div>
    </main>
  )
}
