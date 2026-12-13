import { useCallback, useMemo, useState, type CSSProperties } from 'react'
import { ArrowLeft, Check, Focus, Layers, LoaderCircle, Palette, RotateCcw } from 'lucide-react'
import {
  collectionOf,
  collections,
  encode,
  decode,
  pigments,
  positions,
  type Style,
} from '../attaches/palette'
import { useArcade } from '../attaches/useArcade'
import { ColourOverlay } from './ColourButton'
import { ErrorBox, Modal } from './Controls'
import '../styles/colour-choice.css'

const wash = (pigment: number) => ({ '--dye': pigments[pigment][1] }) as CSSProperties
export function paletteName(code: string) {
  const style = decode(code)!
  const collection = collections[collectionOf(style)]
  return (
    collection?.title ?? (new Set(style.bands).size === 1 ? pigments[style.bands[0]][0] : 'Sur mesure')
  )
}
export function BandStrip({ code }: { code: string }) {
  const style = decode(code)!
  return (
    <span className="wish-rings" aria-hidden="true">
      {style.bands.map((n, i) => (
        <i key={i} style={wash(n)} />
      ))}
    </span>
  )
}

// This viewer has no brush. Rotation and pin selection never modify the
// submitted preference, including when a family member looks back at it.
export function ColourModel({ code }: { code: string }) {
  const style = useMemo(() => decode(code)!, [code])
  const [selected, select] = useState<number | null>(null)
  const choose = useCallback((index: number) => select(index), [])
  const { host, viewer, phase, retry } = useArcade(style, choose)
  const [separate, spread] = useState(false)
  const info = selected === null ? null : pigments[style.bands[selected]]
  function reset() {
    select(null)
    viewer.current?.reset()
  }
  return (
    <div className="wish-proof">
      <div className="wish-stage">
        <div
          className="wish-world"
          ref={host}
          role="group"
          tabIndex={phase === 'ready' ? 0 : -1}
          aria-label="Palette sur l’arcade 3D"
          aria-description="Tournez l’arcade au doigt ou avec les flèches. Touchez une attache ou son numéro pour lire sa couleur."
        />
        {phase === 'loading' && (
          <div className="wish-help" role="status">
            <LoaderCircle size={18} className="spin" /> Préparation…
          </div>
        )}
        {phase === 'error' && (
          <div className="wish-help">
            <button type="button" className="btn light sm" onClick={retry}>
              Réessayer la 3D
            </button>
          </div>
        )}
        {phase === 'ready' && (
          <div className="wish-tools">
            <button type="button" aria-label="Recentrer l’arcade" title="Recentrer" onClick={reset}>
              <RotateCcw size={15} />
            </button>
            <button
              type="button"
              onClick={() => {
                select(null)
                viewer.current?.front()
              }}
            >
              <Focus size={16} />
              Face
            </button>
            <button
              type="button"
              onClick={() => {
                select(null)
                viewer.current?.separate(!separate)
                spread(!separate)
              }}
              aria-pressed={separate}
            >
              <Layers size={15} />
              {separate ? 'Réunir' : 'Séparer'}
            </button>
          </div>
        )}
      </div>
      <div className="wish-caption">
        <strong>{paletteName(code)}</strong>
        <span>Illustration · {style.finish === 'metal' ? 'Métal' : 'Céramique'}</span>
      </div>
      <div role="group" aria-label="Couleur de chaque élastique" className="wish-detail">
        {positions.map((id, i) => (
          <button
            key={id}
            type="button"
            style={wash(style.bands[i])}
            aria-label={'Dent ' + id + ' · ' + pigments[style.bands[i]][0]}
            aria-pressed={i === selected}
            onClick={() => {
              if (selected === i) reset()
              else {
                select(i)
                viewer.current?.focus(i)
              }
            }}
          >
            <i aria-hidden="true" />
            {id}
          </button>
        ))}
      </div>
      <div className="wish-key" aria-live="polite">
        {info && selected !== null ? (
          <strong style={wash(style.bands[selected])}>
            <i />
            Dent {positions[selected]} · {info[0]}
          </strong>
        ) : (
          <span>Choisissez un numéro pour voir sa teinte.</span>
        )}
      </div>
    </div>
  )
}

export function PickColour({
  start,
  who,
  when,
  onSave,
  onClose,
  family = false,
}: {
  start?: string | null
  who: string
  when: string
  onSave: (code: string) => Promise<void>
  onClose: () => void
  family?: boolean
}) {
  const [style, remember] = useState<Style | undefined>(() => decode(start ?? null) ?? undefined)
  const [confirm, review] = useState(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  function select(choice: Style) {
    remember(choice)
    review(true)
    warn('')
  }
  if (!confirm || !style) return <ColourOverlay initial={style} onPick={select} close={onClose} />
  const code = encode(style)
  async function save() {
    if (busy || start === code) return
    wait(true)
    warn('')
    try {
      await onSave(code)
      onClose()
    } catch (e) {
      warn((e as Error).message)
      wait(false)
    }
  }
  return (
    <Modal
      title="Confirmer la palette"
      icon={Palette}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <div className="wish-buttons">
          <button type="button" className="btn light" onClick={() => review(false)} disabled={busy}>
            <ArrowLeft size={16} />
            Modifier
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void save()}
            disabled={busy || start === code}
          >
            <Check size={17} />
            {family ? 'Transmettre ma palette' : 'Enregistrer la palette'}
          </button>
        </div>
      }
    >
      <div className="wish-label">
        <strong>{who}</strong>
        <span>{when}</span>
      </div>
      <ColourModel code={code} />
      <p className="wish-note">
        {start === code
          ? 'Cette palette a déjà été transmise.'
          : family
            ? 'Seule cette préférence de couleurs sera transmise au cabinet. Le matériel et les teintes disponibles seront à confirmer sur place.'
            : 'Cette préférence restera dans le cabinet. Les teintes et le matériau du modèle sont indicatifs.'}
      </p>
      <ErrorBox error={error} />
    </Modal>
  )
}
