import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Monitor, Radio, Smartphone, X } from 'lucide-react'
import { startScene } from '../../shared/relay'
import { useDuo } from '../relay/useDuo'
import { details, FamilyScreen } from '../relay/FamilyScreen'
import { TimeLeft } from '../relay/Invite'
import { Brand } from '../components/Brand'
import { useThemeColor } from '../lib/useThemeColor'
import '../relay/relay.css'
import '../relay/duo.css'

export default function DuoPage() {
  useThemeColor('#f2f7ff')
  const { hash } = useLocation()
  const navigate = useNavigate()
  const [code, changeCode] = useState('')
  const [scene, setScene] = useState(startScene)
  const { step, name, time, ticket, chair } = details(scene)
  const { screen, connect, finish, send, notice, busy, trouble } = useDuo(setScene)
  const [played, record] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    document.title = 'Démo à deux · Super Orto'
    if (!hash) return
    if (!screen && /^[A-Za-z0-9_-]{32}$/.test(hash.slice(1))) {
      changeCode(hash.slice(1))
      record(false)
    }
    navigate('/en-famille', { replace: true })
  }, [hash, navigate, screen])
  useEffect(() => {
    if (screen?.paired) panel.current?.focus({ preventScroll: true })
  }, [screen?.paired])
  const next = {
    asked: 'Confirmez la présence de ' + name + '. La réception verra aussitôt votre réponse.',
    offered: 'Choisissez un horaire pour ' + name + ', puis confirmez pour le réserver.',
    confirmed: 'Rendez-vous confirmé à ' + time + '. La réception peut passer au jour J.',
    today: 'C’est le jour J. Signalez votre arrivée pour recevoir un numéro.',
    waiting: 'Votre numéro est le ' + ticket + '. La réception peut maintenant vous appeler.',
    called:
      'Le numéro ' +
      ticket +
      ' est appelé au fauteuil ' +
      chair +
      '. Vous pouvez essayer l’autre rendez-vous.',
  }[step]
  async function join() {
    const result = await connect(code)
    if (result === 'expired') changeCode('')
    if (result === true) {
      changeCode('')
      record(true)
    }
  }
  return (
    <div className="duo-page">
      <header>
        <Brand small />
        {screen ? (
          <button type="button" className="duo-leave" onClick={() => finish()}>
            <X size={15} /> Quitter le duo
          </button>
        ) : (
          <span>
            <Radio size={16} /> Démo à deux
          </span>
        )}
      </header>
      {screen ? (
        <main className="duo-playing">
          <div className="duo-role" ref={panel} tabIndex={-1}>
            <div className="duo-playing-line">
              <span>
                <Smartphone size={17} /> Côté famille
              </span>
              <TimeLeft until={screen.until} />
            </div>
            <h1>
              À vous <em>de jouer.</em>
            </h1>
            <p role="status">{notice || next}</p>
          </div>
          <div className="duo-player">
            <FamilyScreen scene={scene} move={send} busy={busy || trouble} />
          </div>
          <p className="duo-reminder">
            <Monitor size={15} /> Démo à deux · Rendez-vous fictifs
          </p>
        </main>
      ) : (
        <main className="duo-lobby">
          <div className="duo-cover">
            <img src="/famille.webp" alt="" width="760" height="504" />
          </div>
          <div className="duo-greeting">
            <span>
              <Smartphone size={17} /> Côté famille
            </span>
            <h1>
              {played ? (
                <>
                  Merci <em>d’avoir joué.</em>
                </>
              ) : (
                <>
                  À deux, <em>c’est parti.</em>
                </>
              )}
            </h1>
            <p>
              {played
                ? 'La scène à deux est terminée. Retrouvez Jade et Zoé sur l’accueil pour rejouer.'
                : code
                  ? 'Vous jouez la famille Martin. Sur l’autre écran, la réception du cabinet attend votre réponse.'
                  : 'Sur l’écran de réception, choisissez « Jouer à deux ». Scannez le code pour rejoindre la scène.'}
            </p>
            {notice && (
              <p className="duo-alert" role="status">
                {notice}
              </p>
            )}
            {code && !played ? (
              <button type="button" className="duo-join" disabled={busy} onClick={join}>
                {busy ? 'Connexion…' : 'Jouer la famille'} <ArrowRight size={18} />
              </button>
            ) : (
              <Link to="/#famille" className="duo-join">
                Voir la réception <ArrowRight size={18} />
              </Link>
            )}
            <small>Démo de 10 minutes · Rendez-vous fictifs</small>
          </div>
        </main>
      )}
    </div>
  )
}
