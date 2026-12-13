import { useState } from 'react'
import { ArrowUpRight, CheckCheck, Palette, Rotate3D, X } from 'lucide-react'
import { toast } from 'sonner'
import type { PublicColour } from '../../shared/colours'
import { formatDay } from '../../shared/dates'
import type { FamilyAppointment } from '../../shared/family'
import { timeText } from '../../shared/planning'
import { api } from '../lib/api'
import { Confirm, Modal } from '../components/Controls'
import { BandStrip, ColourModel, PickColour, paletteName } from '../components/ColourChoice'

export function FamilyColour({
  secret,
  visit,
  alias,
  item,
  refresh,
}: {
  secret: string
  visit: FamilyAppointment
  alias: string
  item: PublicColour
  refresh: () => Promise<unknown>
}) {
  const [mode, show] = useState<'choose' | 'remove' | 'view' | null>(null)
  const when = formatDay(visit.day, 'd LLLL yyyy') + ' à ' + timeText(visit.minute)
  const close = () => show(null)
  async function save(style: string | null) {
    try {
      await api('/family/colours', 'POST', { key: secret, id: item.id, version: item.version, style })
      toast.success(style ? 'Votre palette a été transmise au cabinet.' : 'Votre choix a été retiré.')
    } finally {
      await refresh()
    }
  }
  return (
    <div className="wish-family">
      {item.style ? (
        <div className="wish-reply">
          <div>
            <small>
              <CheckCheck size={16} />{' '}
              {item.reviewed ? 'Palette vue par le cabinet' : 'Palette transmise'}
            </small>
            <strong>{paletteName(item.style)}</strong>
            <BandStrip code={item.style} />
          </div>
          <div className="wish-buttons">
            <button className="btn light sm" type="button" onClick={() => show('view')}>
              <Rotate3D size={16} />
              Voir en 3D
            </button>
            {!item.reviewed && (
              <>
                <button type="button" className="btn sm" onClick={() => show('choose')}>
                  Modifier ma palette
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Retirer ma palette"
                  title="Retirer ma palette"
                  onClick={() => show('remove')}
                >
                  <X size={15} />
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="wish-hero">
          <span>
            <Rotate3D size={15} /> Atelier 3D
          </span>
          <strong>
            À vos <em>couleurs.</em>
          </strong>
          <p>Pour le {formatDay(visit.day, 'd LLLL')}, essayez les élastiques sur un modèle fictif.</p>
          <button className="btn sm" type="button" onClick={() => show('choose')}>
            Choisir mes couleurs <ArrowUpRight size={16} />
          </button>
        </div>
      )}
      {mode === 'choose' && !item.reviewed && (
        <PickColour family start={item.style} who={alias} when={when} onSave={save} onClose={close} />
      )}
      {mode === 'view' && item.style && (
        <Modal title="Ma palette" icon={Palette} onClose={close}>
          <div className="wish-label">
            <strong>{alias}</strong>
            <span>{when}</span>
          </div>
          <ColourModel code={item.style} />
          <p className="wish-note">
            {item.reviewed
              ? 'Le cabinet a pris connaissance de votre choix.'
              : 'Vous pouvez modifier votre choix jusqu’à sa lecture ou au passage au fauteuil.'}{' '}
            Les teintes et le matériel restent à confirmer sur place.
          </p>
        </Modal>
      )}
      {mode === 'remove' && !item.reviewed && (
        <Confirm
          title="Retirer ma palette ?"
          label="Retirer mon choix"
          onClose={close}
          onConfirm={() => save(null)}
        >
          Pour {alias}, le {when}. Vous pourrez proposer une autre palette tant que cette invitation
          reste ouverte.
        </Confirm>
      )}
    </div>
  )
}
