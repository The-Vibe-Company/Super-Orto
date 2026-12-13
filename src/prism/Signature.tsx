import { useEffect, useRef } from 'react'
import { RotateCcw } from 'lucide-react'
const stills = ['sourire', 'sourire-nacre', 'sourire-empreinte', 'sourire-nebuleuse']
export type Scene = { finish: number; playing: boolean }

export function Signature({ near, scene: { finish, playing } }: { near: boolean; scene: Scene }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pad = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (!near || !playing || connection?.saveData) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    let stop: (() => void) | undefined
    let active = true
    function motion() {
      if (reduce.matches) {
        stop?.()
        stop = undefined
        return
      }
      void import('./signature')
        .then(({ signature }) => {
          if (active && !stop && !reduce.matches && canvas.current && pad.current)
            stop = signature(canvas.current, pad.current, finish)
        })
        .catch(() => {
          /* The still is already visible. */
        })
    }
    motion()
    reduce.addEventListener('change', motion)
    return () => {
      active = false
      reduce.removeEventListener('change', motion)
      stop?.()
    }
  }, [near, finish, playing])
  return (
    <div className="glass-mark" data-finish={finish}>
      <canvas ref={canvas} aria-hidden="true" width="1" height="1" />
      <img
        src={near ? '/' + stills[finish] + '.webp?v=3' : undefined}
        alt=""
        width="1024"
        height="1024"
        decoding="async"
      />
      <button
        ref={pad}
        hidden
        type="button"
        aria-label="Rejouer l’animation du sourire"
        title="Rejouer l’animation du sourire"
      >
        <span>
          <RotateCcw size={15} />
        </span>
      </button>
    </div>
  )
}
