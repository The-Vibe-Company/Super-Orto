import { useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronsLeftRight, Columns2, SplitSquareHorizontal } from 'lucide-react'
import '../styles/compare.css'
export type Picture = { src: string; caption: string }
export function ComparePhotos({
  a,
  b,
  initial = 'both',
  overlay,
}: {
  a: Picture
  b: Picture
  initial?: 'both' | 'slider'
  overlay?: ReactNode
}) {
  const [mode, setMode] = useState(initial)
  const [position, setPosition] = useState(50)
  return (
    <div className="comparison">
      <div className="compare-controls" inert={!!overlay}>
        <button type="button" aria-pressed={mode === 'both'} onClick={() => setMode('both')}>
          <Columns2 size={16} />
          Côte à côte
        </button>
        <button type="button" aria-pressed={mode === 'slider'} onClick={() => setMode('slider')}>
          <SplitSquareHorizontal size={16} />
          Superposer
        </button>
      </div>
      {mode === 'both' ? (
        <div className="compare-pair">
          {[a, b].map((pic, i) => (
            <figure key={i}>
              <img src={pic.src} alt={pic.caption} />
              <figcaption>{pic.caption}</figcaption>
            </figure>
          ))}
          {overlay}
        </div>
      ) : (
        <>
          <div className="compare-slider" style={{ '--split': position + '%' } as CSSProperties}>
            <img src={b.src} alt={b.caption} draggable={false} />
            <img src={a.src} alt={a.caption} draggable={false} />
            <span>
              <ChevronsLeftRight size={25} />
            </span>
            <input
              disabled={!!overlay}
              aria-label="Position de la séparation"
              type="range"
              min="0"
              max="100"
              step="1"
              value={position}
              onChange={(e) => setPosition(+e.target.value)}
            />
            {overlay}
          </div>
          <div className="compare-legend">
            <span>{a.caption}</span>
            <span>{b.caption}</span>
          </div>
        </>
      )}
    </div>
  )
}
