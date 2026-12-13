import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Radio } from 'lucide-react'
import { nextScene, startScene, type RelayAction } from '../../shared/relay'
import { Desk } from '../relay/Desk'
import { Handset } from '../relay/Handset'
import { details } from '../relay/FamilyScreen'
import { exchange, follow, relayFocus } from '../relay/exchange'
import type { Edition } from './edition'
import '../relay/relay.css'
import './phone.css'

type Props = { edition: Edition; automatic: boolean; stop: () => void }
const sequence: [number, RelayAction][] = [
  [2600, 'confirm'],
  [5150, 'advance'],
  [8150, 'arrive'],
  [11200, 'call'],
  [14600, 'zoe'],
  [17200, 'late'],
]

export function FamilyShow({ edition, automatic, stop }: Props) {
  const panel = useRef<HTMLElement>(null)
  const [scene, setScene] = useState(startScene)
  const previous = useRef(scene)
  const keyboard = useRef(false)
  const { step, name, time, ticket, chair } = details(scene)
  const caption = {
    asked: 'Confirmez la présence de Jade sur le téléphone.',
    offered: 'Choisissez un horaire pour Zoé sur le téléphone.',
    confirmed: name + ' est attendue à ' + time + '. Passez au jour J.',
    today: 'Signalez votre arrivée sur le téléphone.',
    waiting: 'À la réception, appelez le numéro ' + ticket + '.',
    called: ticket + ' · ' + name + ' rejoint le fauteuil ' + chair + '.',
  }[step]
  function move(action: RelayAction) {
    stop()
    setScene((s) => nextScene(s, action, 'both') ?? s)
  }
  useEffect(() => {
    if (!automatic) return
    setScene(startScene())
    const timers = sequence.map(([time, action]) =>
      window.setTimeout(() => setScene((s) => nextScene(s, action, 'both') ?? s), time),
    )
    return () => timers.forEach(clearTimeout)
  }, [automatic])
  useEffect(() => {
    if (!panel.current) return
    exchange(panel.current, previous.current, scene)
    previous.current = scene
    if (keyboard.current) follow(panel.current, scene, true)
    keyboard.current = false
  }, [scene])
  const style = {
    '--relay-faces': 'url("' + edition.asset('/portraits.webp') + '")',
    '--relay-villa': 'url("' + edition.asset('/adresse.webp') + '")',
  } as CSSProperties
  return (
    <section
      className="sh-phone"
      aria-label="Le téléphone de la famille"
      ref={panel}
      style={style}
      onPointerDownCapture={stop}
      onClickCapture={(e) => {
        keyboard.current = !!relayFocus(e)
      }}
      onKeyDownCapture={(e) => {
        keyboard.current = false
        if (['Enter', ' ', 'ArrowLeft', 'ArrowRight'].includes(e.key)) stop()
      }}
    >
      <img className="sh-cove" src={edition.asset('/famille.webp')} alt="" width="760" height="504" />
      <div className="sh-link">
        <div className="sh-phone-heading">
          <span>
            <Radio size={16} /> {automatic ? 'En démonstration' : 'À vous de jouer'}
          </span>
          <h1>
            En <em>famille.</em>
          </h1>
          <p aria-live={automatic ? 'off' : 'polite'}>{caption}</p>
        </div>
        <svg className="relay-spark" aria-hidden="true">
          <path pathLength="1" strokeDasharray=".38 1.4" />
        </svg>
        <Handset scene={scene} move={move} />
        <Desk scene={scene} move={move} />
      </div>
    </section>
  )
}
