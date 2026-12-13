import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  LoaderCircle,
  LockKeyhole,
  ArrowUpRight,
} from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { findTopic, guidePath, guestHours, topics, type Topic } from '../../shared/guide'
import type { Identity, PatientSummary } from '../../shared/models'
import { Brand } from '../components/Brand'
import { ErrorBox } from '../components/Controls'
import { api, queries } from '../lib/api'
import { useThemeColor } from '../lib/useThemeColor'
import '../styles/demo.css'

type CurrentSession = { user: { isAnonymous?: boolean }; session?: { expiresAt?: string } } | null

export default function DemoPage() {
  const navigate = useNavigate()
  useThemeColor('#050a1e')
  const [params, setParams] = useSearchParams()
  const topic = findTopic(params.get('module'))
  const from = useRef(topic).current
  const screen = topic ?? topics[0]
  const session = useQuery({
    queryKey: ['demo-entry'],
    queryFn: () => api<CurrentSession>('/auth/get-session'),
    staleTime: 0,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const existing = session.data && !session.data.user.isAnonymous
  const returning = !!session.data?.user.isAnonymous
  const expires = returning && session.data?.session?.expiresAt
  const endTime =
    expires && Number.isFinite(Date.parse(expires))
      ? new Date(expires).toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Europe/Paris',
        })
      : null
  useEffect(() => {
    document.title = 'Cabinet de démonstration · Super Orto'
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  async function enter() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (!session.data) {
        await api('/auth/sign-in/anonymous', 'POST')
        sessionStorage.removeItem('clinic')
        queries.removeQueries({ queryKey: ['me'] })
      }
      const identity = await api<Identity>('/me')
      queries.setQueryData(['me'], identity)
      let destination = '/app/aujourdhui'
      if (identity.user.demoUntil && topic) {
        const base = '/clinics/' + identity.clinics[0].id
        const people = topic.path.includes(':example')
          ? await queries.fetchQuery({
              queryKey: [base, '/patients'],
              queryFn: () => api<PatientSummary[]>(base + '/patients'),
              staleTime: 0,
            })
          : []
        destination = guidePath(topic, people)
      }
      navigate(destination, { replace: true })
    } catch (e) {
      await session.refetch()
      setError((e as Error).message)
      setBusy(false)
    }
  }
  function select(slug: string) {
    if (!busy && findTopic(slug)) setParams({ module: slug }, { replace: true })
  }
  return (
    <main className="demo-gate">
      <header>
        <Brand />
        <Link to={from ? '/fonctionnalites/' + from.slug : '/'}>
          <ArrowLeft size={16} />
          {from ? 'Retour à la visite' : 'Retour à l’accueil'}
        </Link>
      </header>
      <div className="demo-entry">
        <section>
          <div className="gate-kicker">
            <i /> Démonstration interactive
          </div>
          <h1>
            {existing ? (
              <>
                Vous êtes
                <br />
                <em>déjà connecté.</em>
              </>
            ) : (
              <>
                Bienvenue au
                <br />
                <em>Cabinet Azur.</em>
              </>
            )}
          </h1>
          {existing ? (
            <p>
              Votre cabinet reste ouvert. Pour essayer la démo à part, copiez le lien et ouvrez-le dans
              une fenêtre de navigation privée.
            </p>
          ) : (
            <>
              <p>
                Prenez la place de Camille Dumas, orthodontiste. Explorez sa journée et ses 16 dossiers
                fictifs.
              </p>
              <label className="gate-select">
                <span>Par où commencer ?</span>
                <select value={screen.slug} disabled={busy} onChange={(e) => select(e.target.value)}>
                  {[...new Set(topics.map((t) => t.group))].map((group) => (
                    <optgroup key={group} label={group}>
                      {topics
                        .filter((t) => t.group === group)
                        .map((t) => (
                          <option key={t.slug} value={t.slug}>
                            {t.label}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
                <ChevronDown size={18} />
              </label>
            </>
          )}
          <ErrorBox error={error || session.error} />
          {session.error ? (
            <button className="pill" onClick={() => void session.refetch()}>
              Réessayer
            </button>
          ) : (
            <button
              className="pill"
              onClick={() => void enter()}
              disabled={busy || session.isPending || session.isFetching}
            >
              {busy
                ? 'Ouverture du cabinet…'
                : existing
                  ? 'Retrouver mon cabinet'
                  : returning
                    ? 'Reprendre ma démo'
                    : 'Ouvrir la démo'}
              {busy ? <LoaderCircle className="spin" size={18} /> : <ArrowRight size={19} />}
            </button>
          )}
          {!existing && (
            <div className="gate-facts">
              <span>
                <Clock3 size={15} />
                {endTime
                  ? 'Jusqu’à ' + endTime
                  : returning
                    ? 'Essai en cours'
                    : guestHours + ' h d’accès'}
              </span>
              <span>
                <LockKeyhole size={15} />
                Sans inscription
              </span>
            </div>
          )}
        </section>
        <Preview topic={screen} busy={busy} onChange={select} />
      </div>
      <footer>
        <span>
          Utilisez uniquement des données fictives. Les modifications seront effacées à la fin de la
          démo.
        </span>
        <Share key={screen.slug} topic={screen} />
      </footer>
    </main>
  )
}

function Share({ topic }: { topic: Topic }) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  const share = location.origin + '/demo?module=' + topic.slug
  useEffect(() => {
    if (!copied) return
    const reset = setTimeout(() => setCopied(false), 2400)
    return () => clearTimeout(reset)
  }, [copied])
  if (manual)
    return (
      <input
        className="gate-link"
        aria-label="Lien public vers la démo"
        readOnly
        value={share}
        onFocus={(e) => e.target.select()}
        autoFocus
      />
    )
  return (
    <button
      aria-live="polite"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(share)
          setCopied(true)
        } catch {
          setManual(true)
        }
      }}
    >
      {copied ? (
        <>
          <Check size={16} />
          Lien copié
        </>
      ) : (
        <>
          <Copy size={16} />
          Copier le lien de la démo
        </>
      )}
    </button>
  )
}

function Preview({
  topic,
  busy,
  onChange,
}: {
  topic: Topic
  busy: boolean
  onChange: (slug: string) => void
}) {
  const index = topics.indexOf(topic)
  const touch = useRef<{ x: number; y: number } | null>(null)
  function move(direction: number) {
    onChange(topics[(index + direction + topics.length) % topics.length].slug)
  }
  return (
    <div className="gate-stage">
      <div
        className="gate-devices"
        aria-hidden="true"
        onTouchStart={(e) => {
          touch.current =
            e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
        }}
        onTouchCancel={() => {
          touch.current = null
        }}
        onTouchEnd={(e) => {
          if (!touch.current) return
          const dx = e.changedTouches[0].clientX - touch.current.x,
            dy = e.changedTouches[0].clientY - touch.current.y
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1)
          touch.current = null
        }}
      >
        <div className="gate-monitor">
          <img
            src={'/visite/' + topic.slug + '.webp'}
            width="1440"
            height="960"
            alt=""
            draggable="false"
          />
        </div>
        <div className="gate-phone">
          <img
            src={'/visite/' + topic.slug + '-mobile.webp'}
            width="390"
            height="844"
            alt=""
            draggable="false"
          />
        </div>
      </div>
      <div className="gate-controls" role="group" aria-label="Aperçu de la démo">
        <button disabled={busy} onClick={() => move(-1)} aria-label="Écran précédent">
          <ChevronLeft size={19} />
        </button>
        <div aria-live="polite" aria-atomic="true">
          <span>
            {String(index + 1).padStart(2, '0')} / {topics.length}
          </span>
          <Link to={'/fonctionnalites/' + topic.slug} aria-label={'Découvrir l’écran ' + topic.label}>
            {topic.label} <ArrowUpRight size={15} />
          </Link>
        </div>
        <button disabled={busy} onClick={() => move(1)} aria-label="Écran suivant">
          <ChevronRight size={19} />
        </button>
      </div>
    </div>
  )
}
