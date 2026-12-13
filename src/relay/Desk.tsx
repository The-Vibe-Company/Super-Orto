import { ArrowRight, BellRing, Check, Clock3, Monitor, RotateCcw } from 'lucide-react'
import { children } from '../../shared/relay'
import { details, portrait, type SceneProps } from './FamilyScreen'

export function Desk({ scene, move, busy }: SceneProps) {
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
