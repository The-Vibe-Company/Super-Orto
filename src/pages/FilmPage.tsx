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

const film = [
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
const trailer = [
  [
    'L’orthodontie en mouvement.',
    'Onze lamelles de cristal se rejoignent pour former une dent. Un trait de lumière en fait le tour.',
  ],
  [
    'Explorer le cabinet.',
    'Une bulle traverse l’écran. Le soleil se lève sur une maquette du cabinet et la caméra rejoint la réception.',
  ],
  [
    'Organiser la journée.',
    'Sur la tablette et le téléphone, l’agenda laisse place au dossier fictif de Louise.',
  ],
  [
    'Montrer l’aligneur.',
    'Une gouttière transparente pivote et se rapproche d’une arcade en trois dimensions.',
  ],
  [
    'Choisir ses couleurs.',
    'Les attaches se détachent du modèle. Douze notes accompagnent les changements de couleur des élastiques.',
  ],
  [
    'Super Orto',
    'Une nuée de points bleus se rassemble et dessine le double sourire en cristal. Le nom et l’adresse du site apparaissent. La musique s’estompe.',
  ],
]
function timestamp(seconds: number) {
  return '00:' + String(Math.floor(seconds)).padStart(2, '0') + (seconds % 1 ? ',5' : '')
}
const tallScreen = '(max-aspect-ratio: 4/5)'
type Moment = {
  position: number
  play: boolean
  muted: boolean
  volume: number
  captions?: TextTrackMode
  speed: number
}
export default function FilmPage({ short = false }: { short?: boolean }) {
  const chapters = short ? trailer : film
  const sceneDuration = short ? 2.5 : 4
  const heading = short ? 'Bande-annonce 3D' : 'Le film'
  const title = short ? 'la bande-annonce' : 'le film'
  const stem = short ? '/super-orto-3d' : '/super-orto'
  useThemeColor('#040818')
  const location = useLocation()
  const action = useNavigationType()
  const [choice, setChoice] = useState<boolean | undefined>(() =>
    typeof location.state?.vertical === 'boolean' ? location.state.vertical : undefined,
  )
  const [tall, setTall] = useState(() => matchMedia(tallScreen).matches)
  const vertical = choice ?? tall
  const [chapter, showChapter] = useState<number | null>(null)
  const [copied, copy] = useState(false)
  const [manual, showManual] = useState(false)
  const [view, setView] = useState<'poster' | 'playing' | 'end' | 'error'>('poster')
  const video = useRef<HTMLVideoElement>(null)
  const resume = useRef<Moment | null>(null)
  const seek = useRef<number | null>(null)
  const start = useRef(action === 'PUSH' && location.state?.play === true)
  const url = window.location.origin + (short ? '/bande-annonce' : '/film')
  const asset = stem + (vertical ? '-vertical' : '')
  useEffect(() => {
    // Follow the screen until the viewer chooses a cut or starts playback.
    // Rotating a phone during playback must not download another video.
    if (choice !== undefined || view !== 'poster') return
    const screen = matchMedia(tallScreen)
    const adapt = () => setTall(screen.matches)
    adapt()
    screen.addEventListener('change', adapt)
    return () => screen.removeEventListener('change', adapt)
  }, [choice, view])
  useEffect(() => {
    document.title = 'Super Orto · ' + heading
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [heading])
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => copy(false), 2300)
    return () => clearTimeout(id)
  }, [copied])
  function prepare(player: HTMLVideoElement, position?: number) {
    // preload="none" alone still lets some browsers probe the MP4.
    // Attach it during the gesture so that sound and play remain synchronous.
    if (!player.hasAttribute('src')) player.src = asset + '.mp4'
    if (position === undefined) return
    if (player.readyState === HTMLMediaElement.HAVE_NOTHING) seek.current = position
    else {
      seek.current = null
      player.currentTime = position
    }
  }
  function play(position?: number) {
    const player = video.current
    if (!player) return
    prepare(player, position)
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
    seek.current = null
    if (moment) {
      player.muted = moment.muted
      player.volume = moment.volume
      player.defaultPlaybackRate = moment.speed
      player.playbackRate = moment.speed
      if (moment.captions && player.textTracks[0]) player.textTracks[0].mode = moment.captions
      if (moment.play) play(moment.position)
      else {
        player.preload = 'metadata'
        prepare(player, moment.position)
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
        position: seek.current ?? player.currentTime,
        play: !player.paused,
        muted: player.muted,
        volume: player.volume,
        captions: player.textTracks[0]?.mode,
        speed: player.playbackRate,
      }
      player.pause()
    } else setView('poster')
    setChoice(!vertical)
  }
  return (
    <main className={'screening' + (vertical ? ' portrait' : '')}>
      <header>
        <Brand />
        <h1 className="sr-only">{heading}</h1>
        <nav className="screening-cuts" aria-label="Les films de Super Orto">
          {short ? (
            <Link to="/film" state={{ vertical: choice }}>
              Le film <span>32 s</span>
            </Link>
          ) : (
            <span aria-current="page">
              Le film <span>32 s</span>
            </span>
          )}
          {short ? (
            <span aria-current="page">
              Bande-annonce <span>16 s</span>
            </span>
          ) : (
            <Link to="/bande-annonce" state={{ vertical: choice }}>
              Bande-annonce <span>16 s</span>
            </Link>
          )}
        </nav>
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
            poster={asset + '.webp'}
            preload="none"
            onLoadedMetadata={({ currentTarget }) => {
              if (seek.current !== null && currentTarget === video.current) {
                currentTarget.currentTime = seek.current
                seek.current = null
              }
            }}
            playsInline
            controls={view === 'playing'}
            onEnded={() => setView('end')}
            onPlay={() => setView('playing')}
            onError={() => setView('error')}
            aria-label={
              short
                ? 'Super Orto, l’orthodontie en mouvement. Bande-annonce de 16 secondes.'
                : 'Super Orto, votre cabinet bien aligné. Film de 32 secondes.'
            }
            aria-describedby="film-description"
          >
            <track kind="captions" label="Français" srcLang="fr" src={stem + '.vtt'} />
          </video>
          {view === 'poster' && (
            <button type="button" className="screening-launch" onClick={() => play()}>
              <span>
                <Play size={16} fill="currentColor" />
                Lire {title}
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
                Télécharger {title}
              </a>
            </div>
          )}
        </div>
        <div className="screening-nav">
          <button
            onClick={() => {
              video.current?.pause()
              showChapter(
                Math.min(
                  chapters.length - 1,
                  Math.floor((video.current?.currentTime || 0) / sceneDuration),
                ),
              )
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
            aria-label={
              copied
                ? 'Lien copié'
                : short
                  ? 'Copier le lien de la bande-annonce'
                  : 'Copier le lien du film'
            }
            aria-live="polite"
          >
            {copied ? <Check size={18} /> : <Copy size={18} />}
            <span>{copied ? 'Lien copié' : 'Copier le lien'}</span>
          </button>
          <a
            href={asset + '.mp4'}
            download
            aria-label={
              'Télécharger ' + title + (vertical ? ' vertical' : ' horizontal') + (short ? 'e' : '')
            }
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
            aria-label={short ? 'Lien de la bande-annonce' : 'Lien du film'}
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
      {chapter !== null && (
        <Modal
          wide
          title="Chapitres et transcription"
          icon={ListVideo}
          onClose={() => showChapter(null)}
        >
          <p className="hint">
            Une musique instrumentale accompagne le film, sans parole. Choisissez une scène pour la lire.
          </p>
          <ol className="chapters-list">
            {chapters.map(([name, detail], i) => (
              <li key={name}>
                <button
                  aria-current={i === chapter ? 'step' : undefined}
                  onClick={() => {
                    showChapter(null)
                    play(i * sceneDuration)
                  }}
                >
                  <span
                    className="chapter-thumb"
                    aria-hidden="true"
                    style={{
                      backgroundImage: 'url(' + stem + '-chapitres.webp)',
                      backgroundPositionY: (i / (chapters.length - 1)) * 100 + '%',
                    }}
                  />
                  <time dateTime={'PT' + i * sceneDuration + 'S'}>{timestamp(i * sceneDuration)}</time>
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
