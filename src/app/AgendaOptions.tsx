import { useState } from 'react'
import {
  Check,
  EyeOff,
  MoveVertical,
  Palette,
  SlidersHorizontal,
  UsersRound,
  Armchair,
  Maximize2,
  Minimize2,
} from 'lucide-react'
import { Modal } from '../components/Controls'
import { states, type Visit } from '../../shared/planning'
import { reasonFor, reasons } from '../../shared/reasons'
import { useWorkspace } from './context'
import { Link } from 'react-router-dom'

const zooms = { compact: 1.16, standard: 1.82, large: 2.55 } as const
const paint = {
  scheduled: 'blue',
  confirmed: 'mint',
  waiting: 'apricot',
  seated: 'lilac',
  done: 'gray',
  cancelled: 'gray',
  missed: 'rose',
} as const
const chairColors = ['blue', 'lilac', 'mint', 'apricot', 'rose', 'coral']
const palette = { reason: 'Motif', status: 'Statut', chair: 'Fauteuil' }
const heights = { compact: 'Compact', standard: 'Classique', large: 'Aéré' }
type Zoom = keyof typeof zooms
type Coloring = keyof typeof palette
function localChoice<T extends string>(key: string, choices: T[], initial: T): T {
  try {
    const prev = localStorage.getItem('orto.agenda.' + key)
    return choices.find((c) => c === prev) ?? initial
  } catch {
    return initial
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem('orto.agenda.' + key, value)
  } catch {
    /* The setting still applies until the next reload. */
  }
}
export function useAgendaOptions(chairs: number[]) {
  const { clinic } = useWorkspace()
  const [zoom, setZoom] = useState<Zoom>(() =>
    localChoice('zoom', Object.keys(heights) as Zoom[], 'standard'),
  )
  const [color, setColor] = useState<Coloring>(() =>
    localChoice('color', Object.keys(palette) as Coloring[], 'reason'),
  )
  const [mask, hide] = useState(() => localChoice('discreet', ['yes', 'no'], 'no') === 'yes')
  const [dialog, open] = useState(false)
  const [wide, expand] = useState(false)
  const icon = wide ? 'Quitter l’agenda agrandi' : 'Agrandir l’agenda'
  const tint = (v: Visit) =>
    !v.patientId
      ? 'gray'
      : color === 'status'
        ? paint[v.status]
        : color === 'chair'
          ? chairColors[(v.chair - 1) % chairColors.length]
          : reasonFor(clinic.settings, v.kind).color
  const legend =
    color === 'reason'
      ? [
          ...reasons(clinic.settings)
            .filter((r) => !r.hidden)
            .map((r) => [r.name, r.color]),
          ['Indisponibilité', 'gray'],
        ]
      : color === 'status'
        ? Object.entries(states)
            .slice(0, 5)
            .map(([k, name]) => [name, paint[k as Visit['status']]])
        : chairs.map((c) => ['Fauteuil ' + c, chairColors[c - 1]])
  return {
    px: zooms[zoom],
    mask,
    tint,
    wide,
    expand,
    zoom,
    buttons: (
      <>
        <button
          className={'icon-btn options-button' + (mask ? ' on' : '')}
          aria-label="Affichage de l’agenda"
          onClick={() => open(true)}
          title={mask ? 'Affichage · Noms masqués' : 'Affichage de l’agenda'}
        >
          {mask ? <EyeOff size={17} /> : <SlidersHorizontal size={17} />}
        </button>
        <button
          className="icon-btn options-button expand-planner"
          aria-pressed={wide}
          aria-label={icon}
          title={icon}
          onClick={() => {
            expand(!wide)
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        >
          {wide ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
        </button>
      </>
    ),
    dialog: dialog && (
      <Modal
        title="Affichage de l’agenda"
        icon={SlidersHorizontal}
        onClose={() => open(false)}
        footer={
          <button className="btn" onClick={() => open(false)}>
            <Check size={16} />
            Terminé
          </button>
        }
      >
        <div className="calendar-settings">
          <section>
            <h3>
              <MoveVertical size={17} />
              Hauteur des créneaux
            </h3>
            <div className="switch-view">
              {(Object.keys(heights) as Zoom[]).map((k) => (
                <button
                  type="button"
                  aria-pressed={k === zoom}
                  key={k}
                  onClick={() => {
                    setZoom(k)
                    save('zoom', k)
                  }}
                >
                  {heights[k]}
                </button>
              ))}
            </div>
          </section>
          <section>
            <h3>
              <Palette size={17} />
              Couleur des rendez-vous
            </h3>
            <div className="switch-view">
              {(Object.keys(palette) as Coloring[]).map((k) => (
                <button
                  type="button"
                  aria-pressed={k === color}
                  key={k}
                  onClick={() => {
                    setColor(k)
                    save('color', k)
                  }}
                >
                  {palette[k]}
                </button>
              ))}
            </div>
            <div className="agenda-legend">
              {legend.map(([name, swatch]) => (
                <span key={name}>
                  <i className={swatch} />
                  {name}
                </span>
              ))}
            </div>
            {clinic.role === 'owner' && (
              <Link className="link inline-icon" to="/app/parametres?onglet=motifs">
                <Palette size={15} />
                Personnaliser les motifs du cabinet
              </Link>
            )}
          </section>
          <section>
            <label className="check-line">
              <input
                type="checkbox"
                checked={mask}
                onChange={(e) => {
                  hide(e.target.checked)
                  save('discreet', e.target.checked ? 'yes' : 'no')
                }}
              />
              Masquer les noms des patients sur le planning
            </label>
            <p className="hint">
              Les numéros de dossier remplacent les noms dans la grille et la liste. Ouvrir un
              rendez-vous affiche les informations du dossier.
            </p>
          </section>
          <p className="hint">Ces choix sont mémorisés sur cet appareil.</p>
        </div>
      </Modal>
    ),
  }
}
export function DayGrouping({ team, change }: { team: boolean; change: (team: boolean) => void }) {
  return (
    <div className="switch-view grouping">
      <button aria-pressed={!team} title="Une colonne par fauteuil" onClick={() => change(false)}>
        <Armchair size={15} />
        Par fauteuil
      </button>
      <button aria-pressed={team} title="Une colonne par praticien" onClick={() => change(true)}>
        <UsersRound size={15} />
        Par praticien
      </button>
    </div>
  )
}
