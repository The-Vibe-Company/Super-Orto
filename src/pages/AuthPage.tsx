import { helpQuery } from '../lib/helpRoute'
import { stockTarget } from '../lib/stockRoute'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CheckCircle2, LoaderCircle, MailCheck, CirclePlay } from 'lucide-react'
import { Brand } from '../components/Brand'
import { api, queries } from '../lib/api'
import { ErrorBox, PasswordInput } from '../components/Controls'
import '../styles/auth.css'

const screens = {
  signup: ['Créer un compte', 'Créez un espace privé pour vos essais au cabinet.', 'Créer mon compte'],
  login: ['Bon retour', 'Connectez-vous pour retrouver votre cabinet.', 'Se connecter'],
  forgot: [
    'Mot de passe oublié ?',
    'Saisissez votre adresse pour recevoir un lien de réinitialisation.',
    'Envoyer le lien',
  ],
  reset: [
    'Nouveau mot de passe',
    'Choisissez un nouveau mot de passe pour votre compte.',
    'Enregistrer',
  ],
  verified: ['Adresse confirmée', 'Votre adresse e-mail a bien été confirmée.', 'Accéder au cabinet'],
} as const
type Mode = keyof typeof screens

export default function AuthPage({ mode }: { mode: Mode }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [characters, setCharacters] = useState(0)
  const [caps, setCaps] = useState(false)
  const [factor, setFactor] = useState<'totp' | 'backup' | ''>('')
  const signup = mode === 'signup',
    login = mode === 'login',
    reset = mode === 'reset',
    verified = mode === 'verified'
  const invalid = !!params.get('error') || (reset && !params.get('token'))
  const [title, subtitle, button] = factor
    ? [
        'Vérifier la connexion',
        factor === 'totp'
          ? 'Ouvrez votre application d’authentification et saisissez le code Super Orto.'
          : 'Saisissez un des codes de secours conservés lors de l’activation. Il ne sera valable qu’une fois.',
        'Vérifier',
      ]
    : screens[mode]
  const ref = params.get('invitation')
  const invite = ref && /^[a-f0-9-]{36}$/i.test(ref) ? ref : null
  const lot = stockTarget(params)
  const subject = helpQuery(params)
  const suffix = invite ? '?invitation=' + encodeURIComponent(invite) : (lot?.query ?? subject)
  useEffect(() => {
    document.title = title + ' · Super Orto'
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [title])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const values = new FormData(event.currentTarget)
    const email = String(values.get('email') ?? '')
      .trim()
      .toLowerCase()
    const password = String(values.get('password') ?? '')
    const name = String(values.get('name') ?? '').trim()
    if (signup && !name) {
      setError('Indiquez votre nom.')
      return
    }
    if (reset && password !== values.get('confirm')) {
      setError('Les deux mots de passe sont différents.')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (signup || login) {
        if (factor) {
          const code = String(values.get('code') || '').trim()
          await api('/auth/two-factor/verify-' + (factor === 'totp' ? 'totp' : 'backup-code'), 'POST', {
            code,
            trustDevice: false,
          })
        } else {
          // Expire any previous session before starting a new sign-in.
          await api('/auth/get-session')
          const next = await api<{ twoFactorRedirect?: boolean }>(
            signup ? '/auth/sign-up/email' : '/auth/sign-in/email',
            'POST',
            {
              ...(signup
                ? { name, callbackURL: window.location.origin + '/verification' + suffix }
                : {}),
              email,
              password,
            },
          )
          if (next.twoFactorRedirect) {
            setFactor('totp')
            return
          }
        }
        queries.clear()
        const channel = new BroadcastChannel('super-orto-session')
        channel.postMessage('signed-in')
        channel.close()
        sessionStorage.removeItem('clinic')
        navigate(
          invite
            ? '/invitation/' + encodeURIComponent(invite)
            : lot
              ? '/app/stock' + lot.query
              : subject
                ? '/app/aide' + subject
                : '/app',
          { replace: true },
        )
      } else if (reset) {
        await api('/auth/reset-password', 'POST', { token: params.get('token'), newPassword: password })
        setDone(true)
      } else {
        await api('/auth/request-password-reset', 'POST', {
          email,
          redirectTo: window.location.origin + '/reinitialisation',
        })
        setDone(true)
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className={'auth-page account-door' + (signup || verified ? ' daylight' : '')}>
      <div className="auth-left">
        <Brand />
        <section className="auth-section">
          {done || verified || invalid ? (
            <div className="auth-success">
              <div className="empty-icon">
                {reset || verified ? <CheckCircle2 size={26} /> : <MailCheck size={26} />}
              </div>
              <h1>
                {invalid
                  ? 'Lien expiré'
                  : verified
                    ? title
                    : reset
                      ? 'Mot de passe modifié'
                      : 'Consultez vos e-mails'}
              </h1>
              <p>
                {invalid
                  ? 'Ce lien est invalide ou a expiré. Vous pouvez en demander un nouveau.'
                  : verified
                    ? subtitle
                    : reset
                      ? 'Utilisez votre nouveau mot de passe pour vous reconnecter.'
                      : 'Si un compte correspond à cette adresse, vous recevrez un lien valable 30 minutes. Pensez à vérifier vos courriers indésirables.'}
              </p>
              <Link
                className="pill"
                to={
                  invalid && reset
                    ? '/mot-de-passe-oublie'
                    : verified && !invalid
                      ? invite
                        ? '/invitation/' + encodeURIComponent(invite)
                        : '/app'
                      : '/connexion'
                }
              >
                {invalid && reset
                  ? 'Demander un lien'
                  : verified && !invalid
                    ? button
                    : 'Retour à la connexion'}
                <ArrowRight size={18} />
              </Link>
            </div>
          ) : factor ? (
            <>
              <h1>
                {title}
                <span>.</span>
              </h1>
              <p>{subtitle}</p>
              <form onSubmit={submit} key={factor}>
                <label className="field">
                  {factor === 'totp' ? 'Code à 6 chiffres' : 'Code de secours'}
                  <input
                    autoFocus
                    required
                    autoComplete="one-time-code"
                    name="code"
                    inputMode={factor === 'totp' ? 'numeric' : 'text'}
                    pattern={factor === 'totp' ? '[0-9]{6}' : undefined}
                    maxLength={factor === 'totp' ? 6 : 64}
                    placeholder={factor === 'totp' ? '000000' : ''}
                    spellCheck={false}
                    autoCapitalize="none"
                  />
                </label>
                <ErrorBox error={error} />
                <button className="pill" disabled={busy}>
                  {button}
                  {busy ? <LoaderCircle className="spin" size={18} /> : <ArrowRight size={18} />}
                </button>
                <button
                  type="button"
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    setFactor(factor === 'totp' ? 'backup' : 'totp')
                    setError('')
                  }}
                >
                  {factor === 'totp' ? 'Utiliser un code de secours' : 'Utiliser l’application'}
                </button>
                <button
                  type="button"
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    setFactor('')
                    setError('')
                  }}
                >
                  Reprendre la connexion
                </button>
              </form>
            </>
          ) : (
            <>
              <h1 className={login || signup ? 'account-welcome' : ''}>
                {login ? (
                  <>
                    Bon <em>retour !</em>
                  </>
                ) : signup ? (
                  <>
                    Créer un <em>compte.</em>
                  </>
                ) : (
                  title
                )}
              </h1>
              <p>{subtitle}</p>
              <form onSubmit={submit}>
                {signup && (
                  <label className="field">
                    Nom complet
                    <input
                      autoComplete="name"
                      name="name"
                      required
                      maxLength={90}
                      placeholder="Camille Martin"
                    />
                  </label>
                )}
                {!reset && (
                  <label className="field">
                    Adresse e-mail
                    <input
                      type="email"
                      name="email"
                      required
                      autoComplete="email"
                      maxLength={254}
                      placeholder="vous@cabinet.fr"
                    />
                  </label>
                )}
                {(signup || login || reset) && (
                  <div className="field">
                    <span>
                      <label htmlFor="password">{reset ? 'Nouveau mot de passe' : 'Mot de passe'}</label>
                      {login && (
                        <Link className="link" to="/mot-de-passe-oublie">
                          Mot de passe oublié ?
                        </Link>
                      )}
                    </span>
                    <PasswordInput
                      id="password"
                      name="password"
                      required
                      autoComplete={login ? 'current-password' : 'new-password'}
                      onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))}
                      onBlur={() => setCaps(false)}
                      onChange={(e) => {
                        if (!login) setCharacters(e.target.value.length)
                      }}
                      aria-describedby="password-guidance"
                      minLength={login ? 1 : 10}
                      maxLength={128}
                      placeholder={login ? 'Votre mot de passe' : '10 caractères minimum'}
                    />
                    <small role="status" id="password-guidance">
                      {caps
                        ? 'Le verrouillage des majuscules est actif.'
                        : !login && characters > 0 && characters < 10
                          ? characters === 9
                            ? 'Il manque un caractère.'
                            : 'Il manque ' + (10 - characters) + ' caractères.'
                          : null}
                    </small>
                  </div>
                )}
                {reset && (
                  <div className="field">
                    <label htmlFor="confirm">Confirmer le mot de passe</label>
                    <PasswordInput
                      id="confirm"
                      required
                      name="confirm"
                      minLength={10}
                      maxLength={128}
                      autoComplete="new-password"
                    />
                  </div>
                )}
                {signup && (
                  <label className="check-line">
                    <input type="checkbox" required />
                    <span>
                      J’utiliserai uniquement des <strong>patients fictifs</strong> dans cet espace
                      d’essai.
                    </span>
                  </label>
                )}
                <ErrorBox error={error} />
                <button type="submit" className="pill" disabled={busy}>
                  {button}
                  {busy ? <LoaderCircle className="spin" size={18} /> : <ArrowRight size={18} />}
                </button>
              </form>
              <div className="switch-mode">
                {signup || login ? (
                  <>
                    {signup ? 'Déjà un compte ?' : 'Pas encore de compte ?'}{' '}
                    <Link className="link" to={(signup ? '/connexion' : '/inscription') + suffix}>
                      {signup ? 'Se connecter' : 'Créer un compte'}
                    </Link>
                  </>
                ) : (
                  <Link className="link" to="/connexion">
                    Retour à la connexion
                  </Link>
                )}
              </div>
            </>
          )}
        </section>
        <div className="account-links">
          <Link to="/" className="auth-back">
            <ArrowLeft size={16} /> Retour à l’accueil
          </Link>
          {(login || signup) && !factor && !suffix && (
            <Link className="auth-back" to="/demo">
              <CirclePlay size={16} /> Essayer la démo
            </Link>
          )}
        </div>
      </div>
      <aside className="account-art" aria-hidden="true">
        {signup || verified ? (
          <h2>
            De la première visite
            <br />
            <em>au dernier sourire.</em>
          </h2>
        ) : (
          <h2>
            Votre cabinet,
            <br />
            <em>bien aligné.</em>
          </h2>
        )}
      </aside>
    </main>
  )
}
