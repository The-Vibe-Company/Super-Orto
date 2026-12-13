import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { Maximize, Minimize, Palette, Volume2, VolumeX, WifiOff, Monitor } from 'lucide-react'
import { Mark } from '../components/Brand'
import { familyKey } from '../../shared/family'
import { ticketNumber, type DisplayView } from '../../shared/reception'
import { capitalize, now } from '../../shared/dates'
import { api, ApiError } from '../lib/api'
import '../styles/display.css'

function chime(context: AudioContext) {
  const time = context.currentTime
  for (const [index, pitch] of [587.33, 880].entries()) {
    const source = context.createOscillator(),
      gain = context.createGain()
    const begin = time + index * 0.17
    source.frequency.value = pitch
    source.connect(gain)
    gain.connect(context.destination)
    gain.gain.setValueAtTime(0.0001, begin)
    gain.gain.exponentialRampToValueAtTime(0.11, begin + 0.045)
    gain.gain.exponentialRampToValueAtTime(0.0001, begin + 1.15)
    source.start(begin)
    source.stop(begin + 1.2)
  }
}
function Board({ secret }: { secret: string }) {
  const [id] = useState(() => crypto.randomUUID())
  const [stamp, setStamp] = useState(now)
  const [full, setFull] = useState(false)
  const [sound, setSound] = useState(false)
  const [scene, change] = useState(0)
  const audio = useRef<AudioContext | null>(null)
  const last = useRef('')
  const { data, error, isPending } = useQuery({
    queryKey: ['display-view', id],
    queryFn: () => api<DisplayView>('/screen/view', 'POST', { key: secret }),
    retry: false,
    refetchInterval: (q) =>
      q.state.error instanceof ApiError && q.state.error.status === 410 ? false : 4_000,
    refetchIntervalInBackground: true,
    staleTime: 0,
    gcTime: 0,
  })
  const calls = error ? [] : (data?.calls ?? [])
  const current = calls[0]
  const first = current?.calledAt
  useEffect(() => {
    if (first && first !== last.current && sound && audio.current) chime(audio.current)
    if (first) last.current = first
  }, [first, sound])
  useEffect(() => {
    const resize = () => setFull(!!document.fullscreenElement)
    const timer = setInterval(() => setStamp(now()), 10_000)
    document.addEventListener('fullscreenchange', resize)
    return () => {
      if (audio.current) void audio.current.close().catch(() => {})
      audio.current = null
      clearInterval(timer)
      document.removeEventListener('fullscreenchange', resize)
    }
  }, [])
  async function toggleSound() {
    try {
      if (!sound) {
        audio.current ??= new AudioContext()
        await audio.current.resume()
        chime(audio.current)
      }
      setSound(!sound)
    } catch {
      setSound(false)
    }
  }
  const expired = error instanceof ApiError && error.status === 410
  return (
    <main className={'waiting-display scene-' + scene}>
      <header>
        <div>
          <Mark /> Super Orto
        </div>
        <time>
          <span>{capitalize(stamp.toFormat('cccc d LLLL'))}</span>
          {stamp.toFormat('HH:mm')}
        </time>
      </header>
      <section aria-live="polite" aria-atomic="true" key={first ?? 'main'}>
        {error ? (
          <>
            <WifiOff size={42} />
            <h1>{expired ? 'Écran déconnecté' : 'Connexion interrompue'}</h1>
            <p>
              {expired
                ? 'Ouvrez un nouveau lien depuis l’accueil du cabinet.'
                : 'L’affichage reprendra dès le retour de la connexion.'}
            </p>
          </>
        ) : current ? (
          <>
            <p>Nous appelons le numéro</p>
            <strong>{ticketNumber(current.ticket)}</strong>
            <h1>
              Fauteuil <em>{current.chair}</em>
            </h1>
            {calls.length > 1 && (
              <div className="display-others">
                {calls.slice(1, 7).map((c) => (
                  <span key={c.ticket}>
                    <b>{ticketNumber(c.ticket)}</b> · Fauteuil {c.chair}
                  </span>
                ))}
              </div>
            )}
          </>
        ) : isPending ? (
          <p>Ouverture de l’écran…</p>
        ) : (
          <div className="display-welcome">
            <h1>
              Bienvenue <em>au cabinet.</em>
            </h1>
            <p>Installez-vous. Votre numéro apparaîtra ici.</p>
          </div>
        )}
      </section>
      <footer>
        <span>{error ? 'Affichage indisponible' : 'Salle d’attente'}</span>
        <div>
          <button
            type="button"
            aria-label="Changer d’ambiance"
            title="Changer d’ambiance"
            onClick={() => change((scene + 1) % 3)}
          >
            <Palette />
          </button>
          {typeof AudioContext !== 'undefined' && (
            <button
              type="button"
              aria-label={sound ? 'Couper le carillon' : 'Activer le carillon'}
              title={sound ? 'Couper le carillon' : 'Activer le carillon'}
              onClick={toggleSound}
            >
              {sound ? <Volume2 /> : <VolumeX />}
            </button>
          )}
          {document.fullscreenEnabled && (
            <button
              type="button"
              title={full ? 'Réduire' : 'Plein écran'}
              aria-label={full ? 'Réduire' : 'Plein écran'}
              onClick={() =>
                void (
                  full ? document.exitFullscreen() : document.documentElement.requestFullscreen()
                ).catch(() => {})
              }
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          )}
        </div>
      </footer>
    </main>
  )
}
export default function DisplayPage() {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const [secret, set] = useState(() => familyKey.safeParse(hash.slice(1)).data || '')
  useEffect(() => {
    document.title = 'Salle d’attente · Super Orto'
    if (!hash) return
    set(familyKey.safeParse(hash.slice(1)).data || '')
    navigate('/salle', { replace: true })
  }, [hash, navigate])
  if (!secret)
    return (
      <main className="waiting-display scene-0">
        <section>
          <Monitor size={40} />
          <h1>Salle d’attente</h1>
          <p>Ouvrez le lien d’affichage fourni par l’équipe du cabinet.</p>
        </section>
      </main>
    )
  return <Board key={secret} secret={secret} />
}
