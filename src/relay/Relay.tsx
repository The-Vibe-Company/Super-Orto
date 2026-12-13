import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Check,
  Clock3,
  Monitor,
  QrCode,
  RotateCcw,
  Radio,
  X,
} from 'lucide-react'
import { children, nextScene, startScene, type Child, type RelayAction } from '../../shared/relay'
import { details, portrait, type SceneProps } from './FamilyScreen'
import { Handset } from './Handset'
import { exchange, follow } from './exchange'
import { useDuo } from './useDuo'
import { Invitation, TimeLeft } from './Invite'
import './relay.css'

function Desk({ scene, move, busy }: SceneProps) {
  const { step, time, chair, ticket, name } = details(scene)
  const receipt = {
    asked: 'À confirmer',
    offered: '2 horaires proposés',
    confirmed: 'Confirmé',
    today: 'Attendue',
    waiting: ticket + ' · En attente',
    called: 'Fauteuil ' + chair,
  }[step]
  const hint = {
    asked: 'En attente de la famille',
    offered: '16:30 ou 17:30, au choix',
    today: 'Signalez votre arrivée sur le téléphone.',
  } as const
  return (
    <div className="relay-desk" role="group" aria-label="À la réception" data-step={step}>
      <div className="relay-desk-top">
        <span>
          <Monitor size={17} /> Accueil du cabinet
        </span>
        <button
          type="button"
          onClick={() => move('restart')}
          disabled={busy}
          aria-label="Recommencer la scène famille"
          title="Recommencer la scène"
        >
          <RotateCcw size={16} />
        </button>
      </div>
      <div className="relay-receipt" key={name + step}>
        {portrait(scene.child)}
        <div>
          <strong>{name} Martin</strong>
          <small>{step === 'offered' ? 'Mercredi 9 déc.' : '9 déc. · ' + time}</small>
        </div>
        <b>
          {step === 'confirmed' && <Check size={14} />}
          {receipt}
        </b>
      </div>
      {step === 'asked' || step === 'offered' || step === 'today' ? (
        <div className="relay-hint">
          <Clock3 size={15} />
          {hint[step]}
        </div>
      ) : (
        <button
          className="relay-next"
          type="button"
          disabled={busy}
          onClick={() =>
            move(
              step === 'confirmed'
                ? 'advance'
                : step === 'waiting'
                  ? 'call'
                  : scene.child
                    ? 'jade'
                    : 'zoe',
            )
          }
        >
          {step === 'confirmed' ? (
            <>
              Passer au jour J <ArrowRight size={17} />
            </>
          ) : step === 'waiting' ? (
            <>
              <BellRing size={16} /> Appeler {name} au fauteuil {chair}
            </>
          ) : (
            <>
              Voir le rendez-vous de {children[1 - scene.child]} <ArrowRight size={16} />
            </>
          )}
        </button>
      )}
    </div>
  )
}

export default function Relay({ selection }: { selection?: { child: Child } }) {
  const [scene, setScene] = useState(() => ({ ...startScene(), child: selection?.child ?? 0 }))
  const { screen, connect, send, finish, busy, notice, trouble } = useDuo(setScene)
  const opening = useRef(selection)
  useLayoutEffect(() => {
    if (selection && selection !== opening.current && !busy) {
      if (screen?.paired) void send(selection.child ? 'zoe' : 'jade')
      else if (!screen) setScene((previous) => ({ ...previous, child: selection.child }))
    }
    opening.current = selection
  }, [selection, screen, send, busy])
  const article = useRef<HTMLElement>(null)
  const previous = useRef(scene)
  const local = useRef<boolean | undefined>(undefined)
  const { step, name, time, chair, ticket } = details(scene)
  function move(action: RelayAction) {
    local.current = article.current?.querySelector('.relay-people :focus')
      ? undefined
      : !!article.current?.querySelector(':focus-visible')
    if (screen) void send(action)
    else setScene((previous) => nextScene(previous, action, 'both') ?? previous)
  }
  const code = screen?.code
  useLayoutEffect(() => {
    if (!code) return
    const phone = article.current?.querySelector<HTMLElement>('.hand-stage')
    phone?.scrollIntoView({
      block: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }, [code])
  useLayoutEffect(() => {
    exchange(article.current!, previous.current, scene)
    if (local.current !== undefined) follow(article.current!, scene, local.current)
    local.current = undefined
    previous.current = scene
  }, [scene])
  const speech = code
    ? 'Scannez le code avec un second appareil. Gardez cet écran pour jouer la réception.'
    : {
        asked: screen?.paired
          ? 'Téléphone relié. Sur le second appareil, confirmez la venue de ' +
            name +
            ' pour prévenir l’accueil.'
          : 'Confirmez la venue de ' +
            name +
            ' sur le téléphone. Son rendez-vous se met à jour à l’accueil.',
        offered: screen?.paired
          ? 'Sur le second appareil, choisissez un horaire pour ' +
            name +
            ' et confirmez la réservation.'
          : 'Choisissez un horaire pour ' +
            name +
            ' sur le téléphone. Confirmez pour le réserver dans le planning.',
        confirmed:
          'Rendez-vous confirmé à ' +
          time +
          '. Depuis l’accueil, passez au jour J pour essayer l’arrivée.',
        today: 'Une fois sur place, la famille peut prévenir le cabinet depuis son téléphone.',
        waiting:
          'Le numéro ' +
          ticket +
          ' apparaît sur le téléphone. Depuis l’accueil, appelez ' +
          name +
          ' au fauteuil.',
        called:
          'Le téléphone indique à ' +
          name +
          ' le fauteuil ' +
          chair +
          '. En salle d’attente, seul le numéro ' +
          ticket +
          ' s’affiche.',
      }[step]
  return (
    <article
      ref={article}
      className="relay"
      aria-label="Démonstration de l’espace famille"
      data-duo={screen ? (screen.paired ? 'paired' : 'invite') : 'solo'}
    >
      <img
        className="relay-coast"
        src="/famille.webp"
        width="760"
        height="504"
        alt=""
        decoding="async"
      />
      <div className="relay-heading">
        <span className="land-label">
          <Radio size={17} />{' '}
          {screen ? (screen.paired ? 'Démo à deux' : 'Invitation') : 'Démo interactive'}
          {screen?.paired && <TimeLeft until={screen.until} />}
        </span>
        <h2>
          Et à la <em>maison ?</em>
        </h2>
        <p aria-live="polite" aria-atomic="true">
          {speech}
        </p>
      </div>
      <svg className="relay-spark" aria-hidden="true">
        <path pathLength="1" strokeDasharray=".38 1.4" />
      </svg>
      <Handset scene={scene} move={move} busy={busy || !!screen} code={code} paired={!!screen?.paired} />
      {code && screen ? (
        <Invitation code={code} until={screen.until} />
      ) : (
        <Desk scene={scene} move={move} busy={busy || trouble} />
      )}
      <div className="relay-links">
        {screen ? (
          <button type="button" className="duo-start duo-end" onClick={() => finish()}>
            <X size={16} /> {code ? 'Annuler' : 'Quitter le duo'}
          </button>
        ) : (
          <button
            type="button"
            className="duo-start"
            onClick={() => void connect(scene)}
            disabled={busy}
          >
            <QrCode size={16} /> {busy ? 'Préparation…' : 'Jouer à deux'}
          </button>
        )}
        <Link to="/fonctionnalites/familles">
          Découvrir l’espace famille <ArrowUpRight size={17} />
        </Link>
        {notice && (
          <span role="status" className="duo-notice">
            {notice}
          </span>
        )}
      </div>
    </article>
  )
}
