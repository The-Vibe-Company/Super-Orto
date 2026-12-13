import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, UsersRound } from 'lucide-react'
import { toast } from 'sonner'
import { Brand } from '../components/Brand'
import { ErrorBox, Working } from '../components/Controls'
import { api, ApiError, clearLocalSession } from '../lib/api'
import { AcceptInvite } from '../app/Team'
import { useInvitations } from '../app/useCabinet'
import { useAction } from '../app/context'
import type { Identity } from '../../shared/models'
import '../styles/auth.css'
import '../styles/team.css'

export default function InvitePage() {
  const { id } = useParams()
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api<Identity>('/me'),
    retry: false,
    staleTime: 0,
  })
  const user = me.data?.user
  const invitations = useInvitations(!!user?.emailVerified)
  const invite = invitations.data?.find((i) => i.id === id)
  const suffix = '?invitation=' + encodeURIComponent(id ?? '')
  const { run, busy, error } = useAction()
  useEffect(() => {
    document.title = 'Invitation · Super Orto'
  }, [])
  return (
    <main className="auth-page invite-page">
      <div className="auth-left">
        <Brand />
        <section className="auth-section stack">
          <span className="empty-icon">
            <UsersRound size={24} />
          </span>
          <h1>
            Invitation<span>.</span>
          </h1>
          {me.isPending ? (
            <Working />
          ) : me.error instanceof ApiError && me.error.status === 401 ? (
            <>
              <p>Connectez-vous avec l’adresse qui a reçu l’invitation pour rejoindre votre équipe.</p>
              <Link className="pill" to={'/connexion' + suffix}>
                Se connecter
                <ArrowRight size={17} />
              </Link>
              <Link className="btn light" to={'/inscription' + suffix}>
                Créer un compte
              </Link>
            </>
          ) : user ? (
            <>
              <p>Connecté avec {user.email}</p>
              {!user.emailVerified ? (
                <>
                  <p>
                    Confirmez d’abord votre adresse en suivant le lien dans votre e-mail d’inscription,
                    puis revenez ici.
                  </p>
                  <button className="btn" onClick={() => void me.refetch()}>
                    J’ai confirmé mon adresse
                  </button>
                  {me.data?.mailAvailable && (
                    <button
                      className="btn light"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await api('/auth/send-verification-email', 'POST', {
                            email: user.email,
                            callbackURL: window.location.origin + '/verification' + suffix,
                          })
                          toast.success('Vérifiez votre boîte de réception.')
                        })
                      }
                    >
                      Renvoyer le lien
                    </button>
                  )}
                </>
              ) : invitations.isPending ? (
                <Working />
              ) : invite ? (
                <AcceptInvite invite={invite} />
              ) : (
                <p>L’invitation ne correspond pas à cette adresse, a expiré ou a déjà été utilisée.</p>
              )}
              <button
                className="link"
                onClick={() =>
                  run(async () => {
                    await api('/auth/sign-out', 'POST')
                    clearLocalSession('/connexion' + suffix)
                  })
                }
              >
                Changer de compte
              </button>
              <Link className="btn plain" to="/app">
                Mes cabinets
              </Link>
            </>
          ) : (
            <ErrorBox error={me.error} />
          )}
          <ErrorBox error={error || invitations.error} />
        </section>
        <Link className="auth-back" to="/">
          Retour à l’accueil
        </Link>
      </div>
      <aside className="auth-art" aria-hidden="true">
        <img src="/accueil.webp" alt="" />
        <div>
          <h2>
            Tout le cabinet,
            <br />
            <em>à la même heure.</em>
          </h2>
        </div>
      </aside>
    </main>
  )
}
