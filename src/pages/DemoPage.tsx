import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  Layers3,
  LoaderCircle,
  LockKeyhole,
  Sparkles,
} from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { findTopic, guidePath } from '../../shared/guide'
import { guestHours, type Identity, type PatientSummary } from '../../shared/models'
import { Brand } from '../components/Brand'
import { ErrorBox } from '../components/Controls'
import { api, queries } from '../lib/api'
import '../styles/auth.css'

type CurrentSession = { user: { isAnonymous?: boolean } } | null

export default function DemoPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const topic = findTopic(params.get('module'))
  const session = useQuery({
    queryKey: ['demo-entry'],
    queryFn: () => api<CurrentSession>('/auth/get-session'),
    staleTime: 0,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const existing = session.data && !session.data.user.isAnonymous
  const returning = !!session.data?.user.isAnonymous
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
  return (
    <main className="auth-page trial-page">
      <div className="auth-left">
        <Brand />
        <section className="auth-section">
          <span className="trial-intro">
            <Sparkles size={16} />
            {topic && !existing ? topic.label + ' · Démonstration' : 'Démonstration interactive'}
          </span>
          <h1>
            {existing ? (
              'Vous êtes déjà connecté'
            ) : (
              <>
                Bienvenue au
                <br />
                <em>Cabinet Azur</em>
              </>
            )}
            <span>.</span>
          </h1>
          {existing ? (
            <p>
              Votre cabinet reste ouvert. Pour essayer la démo à part, ouvrez ce lien dans une fenêtre de
              navigation privée.
            </p>
          ) : (
            <>
              <p>
                {topic
                  ? 'Vous êtes Camille Dumas, orthodontiste. Vous commencerez la visite dans « ' +
                    topic.label +
                    ' ». Vous pourrez ensuite explorer tout le cabinet.'
                  : 'Vous êtes Camille Dumas, orthodontiste. Un patient attend au fauteuil, une famille cherche un créneau et le laboratoire a une livraison à préparer.'}
              </p>
              <ul className="trial-facts">
                <li>
                  <Layers3 />
                  16 dossiers et une journée à explorer
                </li>
                <li>
                  <LockKeyhole />
                  Un espace individuel, sans inscription
                </li>
                <li>
                  <Clock3 />
                  {returning
                    ? 'Essai déjà commencé sur cet appareil'
                    : 'Accès pendant ' + guestHours + ' heures'}{' '}
                  · changements temporaires
                </li>
              </ul>
            </>
          )}
          <ErrorBox error={error || session.error} />
          {session.error ? (
            <button className="pill" onClick={() => void session.refetch()}>
              Réessayer
            </button>
          ) : (
            <button className="pill" onClick={() => void enter()} disabled={busy || session.isPending}>
              {busy
                ? 'Ouverture du cabinet…'
                : existing
                  ? 'Retrouver mon cabinet'
                  : returning
                    ? 'Reprendre ma démo'
                    : 'Ouvrir la démo'}
              {busy ? <LoaderCircle className="spin" size={18} /> : <ArrowRight size={18} />}
            </button>
          )}
          {!existing && (
            <small>
              Exclusivement réservé aux données fictives. Les dossiers de cet essai seront supprimés
              automatiquement.
            </small>
          )}
        </section>
        <Link to={topic ? '/fonctionnalites/' + topic.slug : '/'} className="auth-back">
          <ArrowLeft size={16} />
          {topic ? 'Retour à la visite' : 'Retour à l’accueil'}
        </Link>
      </div>
      <aside className="auth-art" aria-hidden="true">
        <img src="/accueil.webp" alt="" />
        <div>
          <h2>
            Une journée
            <br />
            <em>à votre rythme.</em>
          </h2>
        </div>
      </aside>
    </main>
  )
}
