import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BatteryFull, Maximize, Move3D, Rotate3D, Signal, Wifi } from 'lucide-react'
import { Mark } from '../components/Mark'
import { details, FamilyScreen, type SceneProps } from './FamilyScreen'
import { phone } from './phone'

type Invitation = { code: string; image: ReactNode; enlarge: (close: () => void) => ReactNode }

export function Handset({
  invitation,
  paired = false,
  ...props
}: SceneProps & { invitation?: Invitation; paired?: boolean }) {
  const code = invitation?.code
  const stage = useRef<HTMLDivElement>(null)
  const controls = useRef<ReturnType<typeof phone>>(undefined)
  const [back, face] = useState(false)
  const [large, expand] = useState(false)
  const formerCode = useRef(code)
  const previous = useRef(props.scene)
  const { step, before } = details(props.scene)
  const clock = ['today', 'waiting', 'called'].includes(step) ? before : '18:07'
  useEffect(() => {
    const widget = phone(stage.current!, face)
    controls.current = widget
    return () => {
      widget.stop()
      controls.current = undefined
    }
  }, [])
  useEffect(() => {
    if (code || formerCode.current) {
      controls.current?.invite(!!code)
      expand(false)
    }
    formerCode.current = code
  }, [code])
  useEffect(() => {
    if (previous.current !== props.scene) controls.current?.flip(true)
    previous.current = props.scene
  }, [props.scene])
  return (
    <div
      className="hand-stage"
      ref={stage}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && back) controls.current?.flip(true)
      }}
    >
      <div className="hand-model">
        <canvas aria-hidden="true" />
        <div className="hand-side hand-display" inert={back} aria-hidden={back}>
          <div className="hand-signal" aria-hidden="true">
            <b>{clock}</b>
            <i />
            <span>
              <Signal size={15} />
              <Wifi size={14} />
              <BatteryFull size={17} />
            </span>
          </div>
          <FamilyScreen key={paired ? 'paired' : 'solo'} {...props} />
        </div>
        <div className="hand-side hand-rear" inert={!back} aria-hidden={!code || !back}>
          <div className="hand-lenses">
            <i />
            <i />
          </div>
          {code ? (
            <button
              type="button"
              className="hand-qr"
              aria-label="Afficher le code en grand"
              onClick={() => expand(true)}
            >
              {invitation?.image}
            </button>
          ) : (
            <Mark />
          )}
          <b>Super Orto</b>
        </div>
      </div>
      {code ? (
        <button
          type="button"
          className="hand-turn"
          onClick={() => expand(true)}
          aria-label="Agrandir le QR code"
        >
          <Maximize size={17} /> Agrandir
        </button>
      ) : (
        <button
          type="button"
          className="hand-turn"
          onClick={() => controls.current?.flip()}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault()
              controls.current?.flip()
            }
          }}
          aria-label={back ? 'Voir l’écran des rendez-vous' : 'Retourner le téléphone'}
        >
          {back ? <Move3D size={17} /> : <Rotate3D size={17} />}
          {back ? 'Voir l’écran' : 'Retourner'}
        </button>
      )}
      {invitation && large && invitation.enlarge(() => expand(false))}
    </div>
  )
}
