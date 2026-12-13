import { ArrowRight, ChevronLeft, ChevronRight, History, Undo2 } from 'lucide-react'
import { marks, toothChanges, type ChartEntry } from '../../shared/clinical'
import { formatDay } from '../../shared/dates'

type MapOfTeeth = Map<number, ChartEntry>
type Revisions = { entries: ChartEntry[]; index: number; read: (v: number) => void; exit: () => void }
export function ChartHistory({ entries, index, read, exit }: Revisions) {
  const latest = entries[0].version
  const snapshot = entries.find((e) => e.version === index)
  const time = snapshot
    ? formatDay(snapshot.createdAt, "dd LLL yyyy 'à' HH:mm")
    : 'Avant le premier repère'
  return (
    <section className="chart-playback" aria-label="Relecture du schéma">
      <div>
        <b>
          <History size={15} /> Lecture seule
        </b>
        <button type="button" className="link" onClick={exit}>
          <Undo2 size={14} /> Revenir à la version actuelle
        </button>
      </div>
      <div>
        <button
          type="button"
          aria-label="Version précédente"
          disabled={!index}
          onClick={() => read(index - 1)}
        >
          <ChevronLeft size={17} />
        </button>
        <input
          type="range"
          min={0}
          max={latest}
          value={index}
          aria-label="Version affichée"
          aria-valuetext={'Version ' + index + ' sur ' + latest + ' · ' + time}
          onChange={(e) => read(Number(e.target.value))}
        />
        <button
          type="button"
          aria-label="Version suivante"
          disabled={index >= latest}
          onClick={() => read(index + 1)}
        >
          <ChevronRight size={17} />
        </button>
      </div>
      <p role="status">
        Version {index} sur {latest} · {time}
      </p>
    </section>
  )
}

function Marker({ entry }: { entry?: ChartEntry }) {
  if (!entry) return <span className="chart-none">Sans repère</span>
  const mark = marks[entry.marking]
  return (
    <span>
      <i style={{ background: mark.fill, borderColor: mark.color }} />
      {mark.label}
      {entry.detail && <small>{entry.detail}</small>}
    </span>
  )
}

type Difference = {
  entries: ChartEntry[]
  past: MapOfTeeth
  present: MapOfTeeth
  temporary: boolean
  selected: number[]
  focus: (n: number) => void
  swap: () => void
}
export function ChartChanges({ entries, past, present, temporary, selected, focus, swap }: Difference) {
  const diff = toothChanges(past, present, temporary)
  const other = toothChanges(past, present, !temporary).length
  return (
    <section className="panel pad chart-changes">
      <h2>
        <History size={18} /> Évolution des repères
      </h2>
      <p className="hint">De cette version à la version actuelle (n° {entries[0].version}).</p>
      {!diff.length && <p className="hint">Les repères de cette denture sont identiques.</p>}
      {diff.map((n) => (
        <button
          type="button"
          key={n}
          className="chart-compare"
          aria-pressed={selected.includes(n)}
          onClick={() => focus(n)}
        >
          <b>
            <span className="sr-only">Voir la différence pour la dent </span>
            {n}
          </b>
          <span>
            <span className="sr-only">Version choisie </span>
            <Marker entry={past.get(n)} />
          </span>
          <ArrowRight size={15} />
          <span>
            <span className="sr-only">Version actuelle </span>
            <Marker entry={present.get(n)} />
          </span>
        </button>
      ))}
      {other > 0 && (
        <button type="button" className="link" onClick={swap}>
          Voir les {temporary ? 'permanentes' : 'temporaires'} ({other}) <ArrowRight size={14} />
        </button>
      )}
    </section>
  )
}
