import { useEffect, useRef, useState } from 'react'
import { BatteryFull, Move3D, Rotate3D, Signal, Wifi } from 'lucide-react'
import { Mark } from '../components/Mark'
import { details, FamilyScreen, type SceneProps } from './FamilyScreen'
import { phone } from './phone'

export function Handset(props: SceneProps) {
  const stage = useRef<HTMLDivElement>(null)
  const controls = useRef<ReturnType<typeof phone>>(undefined)
  const [back, face] = useState(false)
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
          <FamilyScreen {...props} />
        </div>
        <div className="hand-side hand-rear" inert={!back} aria-hidden="true">
          <div className="hand-lenses">
            <i />
            <i />
          </div>
          <Mark />
          <b>Super Orto</b>
        </div>
      </div>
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
    </div>
  )
}
