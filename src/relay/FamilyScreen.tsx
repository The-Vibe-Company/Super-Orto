import { useState } from 'react'
import { ArrowRight, BellRing, Check, ChevronRight, Clock3, MapPin, Ticket } from 'lucide-react'
import { Mark } from '../components/Mark'
import { children, options, type Child, type RelayMove, type RelayScene } from '../../shared/relay'

export type SceneProps = { scene: RelayScene; move: RelayMove; busy?: boolean }
export function portrait(child: Child) {
  return <i className="relay-photo" data-child={child} aria-hidden="true" />
}

export function details(scene: RelayScene) {
  const { child, visits, slot } = scene
  return {
    step: visits[child],
    name: children[child],
    ticket: child ? 'A02' : 'A01',
    chair: child + 1,
    time: child ? options[slot] : '09:00',
    before: child ? (slot === 0 ? '16:15' : '17:15') : '08:45',
  }
}

export function FamilyScreen({ scene, move, busy }: SceneProps) {
  return (
    <div className="relay-screen" role="group" aria-label="Téléphone de la famille">
      <div className="relay-welcome">
        <b>
          <Mark /> Cabinet Azur
        </b>
        <span>
          Bonjour <em>Camille</em>
        </span>
      </div>
      <div className="relay-people" role="group" aria-label="Rendez-vous de la fratrie">
        {([0, 1] as const).map((child) => (
          <button
            type="button"
            key={child}
            aria-pressed={scene.child === child}
            disabled={busy}
            onClick={() => move(child ? 'zoe' : 'jade')}
          >
            {portrait(child)}
            {children[child]}
          </button>
        ))}
      </div>
      <Appointment key={scene.child + scene.visits[scene.child]} scene={scene} move={move} busy={busy} />
      <p className="relay-footnote">
        <MapPin size={14} /> 8, promenade des Pins · Nice
      </p>
    </div>
  )
}

function Appointment({ scene, move, busy }: SceneProps) {
  const { step, time, chair, ticket } = details(scene)
  const [picked, pick] = useState<0 | 1>()
  const [here, setHere] = useState(false)
  const offered = step === 'offered'
  const arrived = step === 'waiting' || step === 'called'
  if (arrived) {
    return (
      <div className="relay-paper relay-number" data-step={step}>
        <small>
          {step === 'waiting' ? (
            <>
              <Ticket size={17} /> Votre numéro
            </>
          ) : (
            <>
              <BellRing size={17} /> C’est à vous
            </>
          )}
        </small>
        <strong>{ticket}</strong>
        <b>{step === 'waiting' ? 'Arrivée enregistrée' : 'Fauteuil ' + chair}</b>
        <p>{step === 'waiting' ? 'L’équipe vous appellera.' : 'L’équipe vous attend.'}</p>
      </div>
    )
  }
  return (
    <div className="relay-paper" data-step={step}>
      <small>
        {offered ? 'Un horaire au choix' : here ? 'Vous êtes au cabinet ?' : 'Votre rendez-vous'}
      </small>
      <div className="relay-date">
        <div>
          <b>09</b>déc.
        </div>
        <div>
          Mercredi
          <span>
            {offered && picked === undefined ? (
              'Deux possibilités'
            ) : (
              <>
                <Clock3 size={14} /> {offered ? options[picked!] : time} · 30 min
              </>
            )}
          </span>
        </div>
      </div>
      {step === 'asked' && (
        <button type="button" className="relay-blue" disabled={busy} onClick={() => move('confirm')}>
          <Check size={17} /> Confirmer ma présence
        </button>
      )}
      {step === 'confirmed' && (
        <p className="relay-ok">
          <Check size={18} /> Présence confirmée
        </p>
      )}
      {step === 'today' && (
        <button
          type="button"
          className="relay-blue"
          disabled={busy}
          onClick={() => (here ? move('arrive') : setHere(true))}
        >
          {here ? 'Oui, je suis sur place' : 'Signaler mon arrivée'} <ArrowRight size={16} />
        </button>
      )}
      {step === 'today' && here && (
        <button type="button" className="relay-correct" disabled={busy} onClick={() => setHere(false)}>
          Retour
        </button>
      )}
      {offered &&
        (picked === undefined ? (
          <div className="relay-picks">
            {([0, 1] as const).map((i) => (
              <button
                type="button"
                key={i}
                className="relay-blue"
                disabled={busy}
                onClick={() => pick(i)}
              >
                {options[i]} <ChevronRight size={16} />
              </button>
            ))}
          </div>
        ) : (
          <>
            <button
              type="button"
              className="relay-blue"
              disabled={busy}
              onClick={() => move(picked ? 'late' : 'early')}
            >
              Confirmer la réservation
            </button>
            <button
              type="button"
              className="relay-correct"
              disabled={busy}
              onClick={() => pick(undefined)}
            >
              Changer d’horaire
            </button>
          </>
        ))}
    </div>
  )
}
