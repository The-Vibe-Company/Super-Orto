import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Pause, Play, Rotate3D, RotateCcw, Orbit, LoaderCircle, Link2, Check, X } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { crystalPath, crystalPose, finishes, materials } from '../../shared/crystal'
import { invitationPath } from '../../shared/invitation'
import type { Scene } from './Signature'
import type { SculptureView, LayerState } from './experience'
import { useNear } from '../lib/useNear'

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)')

export function Sculpture({ report }: { report: (scene: Scene) => void }) {
  const navigate = useNavigate()
  const [ref, near] = useNear<HTMLDivElement>(40)
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<SculptureView | null>(null)
  const [phase, setPhase] = useState<'poster' | 'interactive' | 'fallback'>('poster')
  const [arrival] = useState(() => crystalPose(new URLSearchParams(location.search).get('sculpture')))
  const [material, setMaterial] = useState(arrival?.finish ?? 0)
  const desired = useRef(material)
  const [cut, setCut] = useState<LayerState>('idle')
  const [gap, setGap] = useState<number | null>(arrival?.opening || null)
  const [link, setLink] = useState('')
  const linkButton = useRef<HTMLButtonElement>(null)
  function dismiss() {
    setLink('')
    linkButton.current?.focus({ preventScroll: true })
  }
  const [copied, mark] = useState(false)
  const opened = gap !== null
  function lift(value: number | null, direct = false) {
    setLink('')
    mark(false)
    setGap(value)
    if (phase === 'interactive') view.current?.lift((value ?? 0) / 100, direct)
  }
  const [auto, play] = useState(() => !reduce().matches)
  const supported = phase === 'interactive'
  const still = phase === 'fallback'
  const step = still ? Math.round((gap ?? 0) / 10) * 10 : gap
  const picture =
    still && step
      ? '/lamelles/' + finishes[material] + '-' + step + '.webp'
      : '/' + finishes[still ? material : (arrival?.finish ?? 0)] + '.webp'
  const animate = auto && phase !== 'fallback'
  const card = invitationPath(finishes[material], false)
  function pose() {
    return crystalPath({
      finish: material,
      opening: step ?? 0,
      ...(supported && view.current ? view.current.angle() : { yaw: 0, pitch: 0 }),
    })
  }
  async function share() {
    const address = location.origin + pose()
    try {
      await navigator.clipboard.writeText(address)
      mark(true)
    } catch {
      setLink(address)
    }
  }
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => mark(false), 2250)
    return () => clearTimeout(timer)
  }, [copied])
  useEffect(() => report({ finish: material, playing: animate }), [animate, material, report])

  useEffect(() => {
    if (!near) return
    let active = true
    const mq = reduce()
    function motion() {
      play(!mq.matches)
    }
    mq.addEventListener('change', motion)
    void import('./experience')
      .then(({ mountSculpture }) => {
        if (!active || !canvas.current) return
        view.current = mountSculpture(
          canvas.current,
          setPhase,
          () => play(false),
          (state) => {
            setCut(state)
            if (state === 'error') setGap(null)
          },
          !arrival && (!location.hash || location.hash === '#haut'),
        )
        if (desired.current === 3 && !reduce().matches) view.current.play(true)
        view.current.finish(desired.current)
      })
      .catch(() => {
        if (active) setPhase('fallback')
      })
    return () => {
      active = false
      mq.removeEventListener('change', motion)
      view.current?.stop()
      view.current = null
    }
  }, [near, arrival])
  useEffect(() => {
    desired.current = material
    view.current?.play(animate)
    view.current?.finish(material)
  }, [material, animate, phase])
  useEffect(() => {
    if (!supported || !arrival) return
    view.current?.orient(arrival.yaw, arrival.pitch)
    view.current?.lift(arrival.opening / 100)
  }, [arrival, supported])

  return (
    <div
      ref={ref}
      className={'sculpture finish-' + material + (animate ? '' : ' still')}
      data-state={phase}
      data-layers={supported ? cut : undefined}
    >
      <div className="sculpture-art">
        <div className="prism-halo" />
        <div className="prism-dust" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="prism-shape">
          <picture>
            {picture === '/cristal.webp' && (
              <source media="(max-width: 580px)" srcSet="/cristal-mini.webp" />
            )}
            {picture === '/nebuleuse.webp' && (
              <source media="(max-width: 580px)" srcSet="/nebuleuse-mini.webp" />
            )}
            <img
              src={picture}
              alt={
                supported
                  ? ''
                  : still && opened
                    ? 'Molaire déployée en onze lamelles'
                    : 'Sculpture d’une molaire en trois dimensions'
              }
              width="1280"
              height="1280"
              fetchPriority="high"
              draggable="false"
            />
          </picture>
          <canvas
            aria-hidden={!supported}
            role="slider"
            aria-label="Rotation de la dent en 3D"
            aria-valuenow={0}
            aria-valuemin={0}
            aria-valuemax={359}
            tabIndex={supported ? 0 : -1}
            width={600}
            height={600}
            ref={canvas}
          />
        </div>
      </div>
      {(supported || still) && (
        <>
          <Link
            className="prism-pocket"
            to={card}
            aria-label="Ouvrir la carte 3D"
            onClick={(event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
                return
              event.preventDefault()
              navigate(card, { state: { sculpture: pose().split('=')[1] } })
            }}
          >
            <i aria-hidden="true" />
            Carte 3D
          </Link>
          <button
            type="button"
            className="prism-deploy"
            aria-expanded={opened}
            aria-label={
              cut === 'error' && !still
                ? 'Réessayer de déployer le cristal'
                : opened
                  ? 'Réunir les lamelles'
                  : 'Déployer la sculpture en lamelles'
            }
            onClick={() => lift(opened ? null : 100)}
          >
            {cut === 'loading' && !still ? (
              <LoaderCircle className="spin" size={18} />
            ) : (
              <i aria-hidden="true">
                <i />
                <i />
                <i />
              </i>
            )}
            {cut === 'error' && !still ? 'Réessayer' : opened ? 'Réunir' : 'Déployer'}
          </button>
          <span className="sr-only" role="status">
            {still
              ? opened
                ? 'Vue précalculée. Réglez l’écartement par pas de dix pour cent.'
                : ''
              : cut === 'loading'
                ? 'Découpe en cours…'
                : cut === 'error'
                  ? 'Découpe indisponible. Vous pouvez réessayer.'
                  : opened
                    ? 'Onze lamelles. Réglez l’écartement avec le curseur.'
                    : ''}
          </span>
          <span className={'prism-hint' + (opened ? ' adjusting' : '')}>
            {opened ? (
              <>
                <button
                  className="prism-links"
                  ref={linkButton}
                  type="button"
                  aria-label="Copier le lien vers cette sculpture"
                  title="Copier le lien vers cette sculpture"
                  onClick={() => void share()}
                >
                  {copied ? <Check size={16} /> : <Link2 size={16} />}
                  {copied && <span role="status">Lien copié</span>}
                </button>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step={still ? 10 : 1}
                  value={step ?? 0}
                  style={{ '--opened': (step ?? 0) + '%' } as CSSProperties}
                  aria-label="Écartement des lamelles"
                  aria-valuetext={step + ' %'}
                  onChange={(event) => lift(event.target.valueAsNumber, true)}
                />
                <span aria-hidden="true">{step} %</span>
              </>
            ) : (
              supported && (
                <>
                  <Rotate3D size={17} /> Glissez pour tourner
                </>
              )
            )}
          </span>
          {link && (
            <div
              className="prism-address"
              onKeyDown={(e) => {
                if (e.key === 'Escape') dismiss()
              }}
            >
              <input
                aria-label="Lien de la sculpture"
                readOnly
                autoFocus
                value={link}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button type="button" aria-label="Fermer le lien" onClick={dismiss}>
                <X size={15} />
              </button>
            </div>
          )}
        </>
      )}
      <div className="prism-tools">
        <div className="prism-finishes" role="group" aria-label="Matière de la sculpture">
          {materials.map((title, i) => (
            <button
              key={title}
              aria-label={title}
              aria-pressed={material === i}
              onClick={() => {
                setLink('')
                mark(false)
                setMaterial(i)
              }}
            >
              <i /> <span>{title}</span>
            </button>
          ))}
        </div>
        {supported && (
          <>
            <button
              className="prism-play"
              onClick={() => play(!auto)}
              aria-label={auto ? 'Mettre l’animation en pause' : 'Animer la dent'}
            >
              {auto ? <Pause size={15} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
            </button>
            <button
              className="prism-reset"
              onClick={() => view.current?.reset()}
              aria-label="Réinitialiser la rotation"
            >
              <RotateCcw size={16} />
            </button>
          </>
        )}
        <Link className="prism-immersion" to="/immersion" aria-label="Immersion 3D" title="Immersion 3D">
          <Orbit size={19} />
          <span>Immersion</span>
        </Link>
      </div>
    </div>
  )
}
