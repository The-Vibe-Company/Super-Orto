import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  ListVideo,
  Monitor,
  Play,
  Projector,
  RotateCcw,
  Smartphone,
} from 'lucide-react'
import { Brand } from '../components/Brand'
import { Modal } from '../components/Controls'
import { useThemeColor } from '../lib/useThemeColor'
import '../styles/film.css'

const chapters = [
  ['Votre cabinet, bien aligné.', 'Une molaire en rotation passe d’un nuage de points au cristal bleu.'],
  ['Le planning', 'L’équipe ouvre la journée et retrouve ses rendez-vous par fauteuil dans l’agenda.'],
  [
    'De l’accueil au fauteuil',
    'À l’accueil, un clic suffit pour appeler le ticket A01. Deux notes retentissent. Le numéro et le fauteuil s’affichent en salle d’attente.',
  ],
  [
    'Le fil du traitement',
    'Dans le dossier de Louise, le suivi indique qu’elle en est au huitième aligneur sur quatorze.',
  ],
  ['Les modèles 3D', 'Une arcade dentaire pivote et passe du maillage à la vue en volume.'],
  [
    'Un lien pour la famille',
    'Sur son téléphone, un parent retrouve les visites de Jade et Zoé et confirme le rendez-vous de Zoé.',
  ],
  ['Du devis au bilan', 'La vue des encaissements laisse place au bilan de l’activité du cabinet.'],
  [
    'Super Orto',
    'Le logo en cristal pivote puis s’immobilise. Le nom et l’adresse du site apparaissent. La musique s’estompe.',
  ],
]
type Moment = { position: number; play: boolean; muted: boolean; volume: number }
export default function FilmPage() {
  useThemeColor('#040818')
  const location = useLocation()
  const action = useNavigationType()
  const [vertical, setVertical] = useState(() => matchMedia('(max-aspect-ratio: 4/5)').matches)
  const [chaptersOpen, showChapters] = useState(false)
  const [copied, copy] = useState(false)
  const [manual, showManual] = useState(false)
  const [view, setView] = useState<'poster' | 'playing' | 'end' | 'error'>('poster')
  const video = useRef<HTMLVideoElement>(null)
  const resume = useRef<Moment | null>(null)
  const start = useRef(action === 'PUSH' && location.state?.play === true)
  const url = window.location.origin + '/film'
  const asset = '/super-orto' + (vertical ? '-vertical' : '')
  useEffect(() => {
    document.title = 'Super Orto · Le film'
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => copy(false), 2300)
    return () => clearTimeout(id)
  }, [copied])
  function play(position?: number) {
    const player = video.current
    if (!player) return
    if (position !== undefined) player.currentTime = position
    setView('playing')
    void player.play().catch((e) => {
      if (player !== video.current || e?.name === 'AbortError') return
      setView(e?.name === 'NotAllowedError' ? 'poster' : 'error')
    })
  }
  useEffect(() => {
    const player = video.current
    if (!player) return
    const moment = resume.current
    resume.current = null
    if (moment) {
      player.muted = moment.muted
      player.volume = moment.volume
      if (moment.play) play(moment.position)
      else if (moment.position > 0) {
        player.preload = 'metadata'
        player.currentTime = moment.position
      }
    } else if (start.current) {
      start.current = false
      play()
    }
  }, [vertical])
  function turn() {
    const player = video.current
    if (player && view === 'playing') {
      resume.current = {
        position: player.currentTime,
        play: !player.paused,
        muted: player.muted,
        volume: player.volume,
      }
      player.pause()
    } else setView('poster')
    setVertical(!vertical)
  }
  return (
    <main className={'screening' + (vertical ? ' portrait' : '')}>
      <header>
        <Brand />
        <h1>
          Le film <span>32 s</span>
        </h1>
        <Link
          to="/presentation"
          className="screening-show"
          title="Mode présentation"
          aria-label="Mode présentation"
        >
          <Projector size={17} />
          <span>Mode présentation</span>
        </Link>
        <Link to="/">
          <ArrowLeft size={17} />
          Accueil
        </Link>
      </header>
      <div className="screening-centre">
        <div className="screening-frame">
          <video
            ref={video}
            key={asset}
            src={asset + '.mp4'}
            poster={asset + '.webp'}
            preload="none"
            playsInline
            controls={view === 'playing'}
            onEnded={() => setView('end')}
            onPlay={() => setView('playing')}
            onError={() => setView('error')}
            aria-label="Super Orto, votre cabinet bien aligné. Film de 32 secondes."
            aria-describedby="film-description"
          >
            <track kind="captions" label="Français" srcLang="fr" src="/super-orto.vtt" />
          </video>
          {view === 'poster' && (
            <button type="button" className="screening-launch" onClick={() => play()}>
              <span>
                <Play size={16} fill="currentColor" />
                Lire le film
              </span>
            </button>
          )}
          {view === 'end' && (
            <div className="screening-finish">
              <button onClick={() => play(0)}>
                <RotateCcw size={17} />
                Revoir
              </button>
              <Link className="pill" to="/demo">
                Ouvrir la démo <ArrowUpRight size={18} />
              </Link>
            </div>
          )}
          {view === 'error' && (
            <div role="alert" className="screening-finish">
              <p>La vidéo n’a pas pu être lue.</p>
              <button
                onClick={() => {
                  video.current?.load()
                  play(0)
                }}
              >
                <RotateCcw size={17} />
                Réessayer
              </button>
              <a className="pill" href={asset + '.mp4'} download>
                Télécharger le film
              </a>
            </div>
          )}
        </div>
        <div className="screening-nav">
          <button
            onClick={() => {
              video.current?.pause()
              showChapters(true)
            }}
            aria-label="Chapitres et transcription"
            aria-haspopup="dialog"
          >
            <ListVideo size={20} />
            <span>Chapitres</span>
          </button>
          <button
            onClick={turn}
            title={vertical ? 'Passer en format horizontal' : 'Passer en format vertical'}
            aria-label={vertical ? 'Passer en format horizontal' : 'Passer en format vertical'}
          >
            {vertical ? <Monitor size={18} /> : <Smartphone size={18} />}
            <span>{vertical ? 'Horizontal' : 'Vertical'}</span>
          </button>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url)
                copy(true)
              } catch {
                showManual(true)
              }
            }}
            aria-label={copied ? 'Lien copié' : 'Copier le lien du film'}
            aria-live="polite"
          >
            {copied ? <Check size={18} /> : <Copy size={18} />}
            <span>{copied ? 'Lien copié' : 'Copier le lien'}</span>
          </button>
          <a
            href={asset + '.mp4'}
            download
            aria-label={vertical ? 'Télécharger le film vertical' : 'Télécharger le film horizontal'}
          >
            <Download size={19} />
            <span>Télécharger</span>
          </a>
          <Link className="pill" to="/demo">
            Essayer la démo <ArrowUpRight size={17} />
          </Link>
        </div>
        {manual && (
          <input
            className="screening-link"
            readOnly
            aria-label="Lien du film"
            autoFocus
            onFocus={(e) => e.target.select()}
            value={url}
          />
        )}
      </div>
      <p id="film-description">
        Film musical sans dialogue, avec des patients fictifs. Transcription disponible dans les
        chapitres.
      </p>
      {chaptersOpen && (
        <Modal title="Chapitres et transcription" icon={ListVideo} onClose={() => showChapters(false)}>
          <p className="hint">
            Une musique instrumentale accompagne le film, sans parole. Choisissez une scène pour la lire.
          </p>
          <ol className="chapters-list">
            {chapters.map(([name, detail], i) => (
              <li key={name}>
                <button
                  onClick={() => {
                    showChapters(false)
                    play(i * 4)
                  }}
                >
                  <time dateTime={'PT' + i * 4 + 'S'}>00:{String(i * 4).padStart(2, '0')}</time>
                  <span>
                    <strong>{name}</strong>
                    {detail}
                  </span>
                  <Play size={16} />
                </button>
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </main>
  )
}
