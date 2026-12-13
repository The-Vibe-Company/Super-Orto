import { useState } from 'react'
import { Eraser, RotateCcw, Undo2 } from 'lucide-react'
import { Chart3D } from './Chart3D'
import { marks, type Marking } from '../../shared/clinical'
import './playground.css'

const pens = ['bracket', 'attachment', 'ring', 'note', 'clear'] as const
const titles = ['Attache', 'Taquet', 'Bague', 'Note', 'Gomme']
type Pen = (typeof pens)[number]
type Sketch = Map<number, { marking: Marking }>
const seed: Sketch = new Map()
for (const number of [12, 11, 21, 22]) seed.set(number, { marking: 'bracket' })
for (const number of [14, 13, 23, 24]) seed.set(number, { marking: 'attachment' })
for (const number of [16, 26]) seed.set(number, { marking: 'ring' })
for (const number of [35, 45]) seed.set(number, { marking: 'note' })

// Standalone illustration only. No account, storage, patient or network.
export default function Playground({
  active = true,
  spread = false,
}: {
  active?: boolean
  spread?: boolean
}) {
  const [history, save] = useState<Sketch[]>([seed])
  const [tool, choose] = useState<Pen>('bracket')
  const [last, locate] = useState<number>()
  const [message, tell] = useState('Choisissez un repère puis touchez une dent.')
  const map = history[history.length - 1]
  function apply(tooth: number) {
    locate(tooth)
    const draft = new Map(map)
    const past = map.get(tooth)?.marking
    if (tool === 'clear' || past === tool) {
      if (!past) {
        tell('Aucun repère sur la dent ' + tooth + '.')
        return
      }
      draft.delete(tooth)
      tell('Repère retiré de la dent ' + tooth + '.')
    } else {
      draft.set(tooth, { marking: tool })
      tell(marks[tool].label + ' · Dent ' + tooth)
    }
    save([...history.slice(-39), draft])
  }
  function reset() {
    locate(undefined)
    save([seed])
    choose('bracket')
    tell('Le schéma de départ est rétabli.')
  }
  if (!active) return null
  return (
    <div className="oto-play">
      <div className="oto-options" role="group" aria-label="Repères à essayer">
        {pens.map((pen, i) => (
          <button
            type="button"
            aria-pressed={tool === pen}
            key={pen}
            onClick={() => {
              choose(pen)
              tell(
                pen === 'clear'
                  ? 'Touchez une dent pour retirer son repère.'
                  : 'Touchez une dent pour ajouter ou retirer le repère.',
              )
            }}
          >
            {pen === 'clear' ? (
              <Eraser size={17} />
            ) : (
              <i
                style={{ background: marks[pen].fill, borderColor: marks[pen].color }}
                data-glyph={pen}
              />
            )}
            {titles[i]}
          </button>
        ))}
      </div>
      <div className="oto-instruction">
        <span role="status">{message}</span>
        <button
          type="button"
          aria-label="Annuler le dernier repère"
          title="Annuler"
          disabled={history.length <= 1}
          onClick={() => {
            save(history.slice(0, -1))
            tell('Dernière modification annulée.')
          }}
        >
          <Undo2 size={17} />
        </button>
        <button
          type="button"
          aria-label="Rétablir le schéma de départ"
          title="Recommencer"
          onClick={reset}
        >
          <RotateCcw size={16} />
        </button>
      </div>
      <Chart3D
        temporary={false}
        initialAngle={spread ? 'spread' : 'perspective'}
        selected={[]}
        last={last}
        map={map}
        toggle={apply}
        clear={reset}
      />
    </div>
  )
}
