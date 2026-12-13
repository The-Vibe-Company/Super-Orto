import { useEffect, useRef, useState, useLayoutEffect, useMemo, type CSSProperties } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  X,
  Pause,
  Play,
  FlipHorizontal2,
  Box,
  LoaderCircle,
  Move3D,
} from 'lucide-react'
import { finishes, materials } from '../../shared/crystal'
import { invitationPath, type Edition } from '../../shared/invitation'
import { Brand, Mark } from '../components/Brand'
import { useThemeColor } from '../lib/useThemeColor'
import { engrave, type Printed, width, height } from './press'
import { printInfo, type Purpose } from './editions'
import type { Phase, Control } from './stage'
import { Copy, Export, FocusCode } from './Tools'
import '../styles/cartes.css'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const economy = () =>
  !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
type Props = {
  edition: Edition
  back: boolean
  select: (edition: Edition, back: boolean) => void
  purpose: Purpose
  close: () => void
}
export function Studio({ edition, back, purpose, select, close }: Props) {
  useThemeColor('#060c22')
  const info = useMemo(() => printInfo(edition, purpose, location.origin), [edition, purpose])
  const practice = purpose.kind === 'practice'
  const address = practice ? info.link : location.origin + invitationPath(edition, back)
  const [playing, toggle] = useState(() => !reduced() && !economy())
  const [phase, setPhase] = useState<Phase>(() => (economy() ? 'economy' : 'loading'))
  const [attempt, retry] = useState(0)
  const [print, setPrint] = useState<Printed>()
  const [error, setError] = useState(false)
  const host = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const flat = useRef<HTMLCanvasElement>(null)
  const target = useRef<HTMLButtonElement>(null)
  const scene = useRef<Control | undefined>(undefined)
  const flip = () => select(edition, !back)
  const shift = (n: number) =>
    select(finishes[(info.index + n + finishes.length) % finishes.length], back)
  const current = useRef({ flip, back, shift, playing, close })
  useLayoutEffect(() => {
    current.current = { flip, back, shift, playing, close }
  })
  useEffect(() => {
    let active = true
    setError(false)
    void engrave(info)
      .then((photo) => {
        if (active) setPrint(photo)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [info, attempt])
  const graphics = phase === 'loading' || phase === 'live'
  useEffect(() => {
    if (!graphics) return
    let active = true
    void import('./stage')
      .then(({ stage }) => {
        if (!active) return
        const { back, playing } = current.current
        scene.current = stage(canvas.current!, target.current!, back, playing, setPhase, () =>
          current.current.flip(),
        )
        scene.current.update(last.current, back, playing)
      })
      .catch(() => {
        if (active) setPhase('still')
      })
    return () => {
      active = false
      scene.current?.stop()
      scene.current = undefined
    }
  }, [graphics])
  const last = useRef(print)
  useLayoutEffect(() => {
    last.current = print
    scene.current?.update(print, back, playing)
    if (phase !== 'live' && print)
      flat.current?.getContext('2d')?.drawImage(back ? print.back : print.proof, 0, 0)
  }, [print, back, playing, phase])
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const pause = () => {
      if (media.matches) toggle(false)
    }
    function key(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        !host.current ||
        host.current.querySelector('dialog[open]')
      )
        return
      if (e.key === 'ArrowRight') current.current.shift(1)
      else if (e.key === 'ArrowLeft') current.current.shift(-1)
      else if (e.key === 'Escape') current.current.close()
      else if (
        (e.key === ' ' && !(e.target as HTMLElement)?.closest('button,a,input')) ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp'
      )
        current.current.flip()
      else return
      e.preventDefault()
    }
    media.addEventListener('change', pause)
    window.addEventListener('keydown', key)
    return () => {
      media.removeEventListener('change', pause)
      window.removeEventListener('keydown', key)
    }
  }, [])
  const ready = print?.info === info ? print : undefined
  const live = phase === 'live'
  const flipText = back ? 'Voir le recto' : 'Retourner la carte'
  const caption = (
    <div className="oc-caption" aria-live="polite" aria-atomic="true">
      <em>{info.name}</em>
      <span>{info.issue} / 04</span>
    </div>
  )
  return (
    <main
      className="oc-studio"
      ref={host}
      aria-label={practice ? 'Carte de première visite' : 'Carte de démonstration'}
      data-material={edition}
      data-face={back ? 'verso' : 'recto'}
      data-state={phase}
      style={{ '--oc-tone': info.paper.room, '--oc-glow': info.paper.glow } as CSSProperties}
    >
      <canvas className="oc-water" aria-hidden="true" ref={canvas} />
      <header className="oc-head">
        {practice ? (
          <span className="brand">
            <Mark />
            <span>Super Orto</span>
          </span>
        ) : (
          <Brand />
        )}
        <h1>{practice ? 'Première visite' : 'La carte 3D'}</h1>
        <div>
          <Copy link={address} practice={practice} />
          <button
            aria-label={practice ? 'Revenir aux premières visites' : 'Revenir à l’accueil'}
            title="Fermer"
            onClick={close}
          >
            <X size={21} />
          </button>
        </div>
      </header>
      <div className="oc-centre">
        <button
          className="oc-turn"
          onClick={flip}
          ref={target}
          aria-label={flipText}
          aria-describedby="oc-description"
          aria-pressed={back}
        >
          <canvas aria-hidden="true" ref={flat} width={width} height={height} />
          {!print && !error && <LoaderCircle className="spin" size={34} />}
        </button>
        <p className="sr-only" id="oc-description">
          {back
            ? practice
              ? 'Au verso, un QR code vers les demandes de première visite.'
              : 'Au verso, un QR code pour ouvrir la démo sans compte.'
            : 'Au recto, la sculpture de Super Orto en ' +
              info.name +
              '. ' +
              (info.practice ?? 'Votre cabinet, bien aligné.')}
        </p>
        <div className="oc-prev-next">
          <button aria-label="Matière précédente" onClick={() => shift(-1)}>
            <ChevronLeft size={24} />
          </button>
          {caption}
          <button aria-label="Matière suivante" onClick={() => shift(1)}>
            <ChevronRight size={24} />
          </button>
        </div>
      </div>
      <footer className="oc-bottom">
        <div className="oc-notice">
          {error ? (
            <button onClick={() => retry(attempt + 1)} role="alert">
              Carte indisponible · Réessayer
            </button>
          ) : back ? (
            <FocusCode print={ready} />
          ) : phase === 'economy' ? (
            <button onClick={() => setPhase('loading')}>
              <Box size={17} />
              Activer la 3D
            </button>
          ) : live ? (
            <span>
              <Move3D size={18} />
              Glissez pour jouer avec la lumière
            </span>
          ) : (
            <span>Retournez la carte pour voir le QR code</span>
          )}
        </div>
        <div className="oc-buttons">
          <div className="oc-palette" role="group" aria-label="Matière de la carte">
            {finishes.map((item, i) => (
              <button
                key={item}
                title={materials[i]}
                aria-label={materials[i]}
                aria-pressed={item === edition}
                onClick={() => select(item, back)}
              >
                <i />
              </button>
            ))}
          </div>
          {caption}
          <div className="oc-acts">
            {live && !back && (
              <button
                className="oc-play"
                aria-label={playing ? 'Suspendre l’animation' : 'Animer la carte'}
                onClick={() => toggle(!playing)}
              >
                {playing ? (
                  <Pause size={15} fill="currentColor" />
                ) : (
                  <Play size={15} fill="currentColor" />
                )}
              </button>
            )}
            <button className="oc-flip" onClick={flip}>
              <FlipHorizontal2 size={19} />
              {back ? 'Recto' : 'Retourner'}
            </button>
            <Export print={ready} />
          </div>
        </div>
      </footer>
    </main>
  )
}
