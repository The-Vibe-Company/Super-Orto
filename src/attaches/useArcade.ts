import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Style } from './palette'
import type { view } from './view'

export type Viewer = ReturnType<typeof view>
export function useArcade(first: Style, pick: (index: number) => void) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer | null>(null)
  const [phase, set] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, tryAgain] = useState(0)
  const latest = useRef(first)
  useLayoutEffect(() => {
    latest.current = first
    viewer.current?.paint(first)
  }, [first])
  useEffect(() => {
    let active = true
    const failed = () => {
      if (active) set('error')
    }
    void import('./view')
      .then(({ view }) => {
        if (!active || !host.current) return
        viewer.current = view(host.current, latest.current, pick, failed)
        set('ready')
      })
      .catch(failed)
    return () => {
      active = false
      viewer.current?.dispose()
      viewer.current = null
    }
  }, [pick, attempt])
  return {
    host,
    viewer,
    phase,
    retry: () => {
      set('loading')
      tryAgain((n) => n + 1)
    },
  }
}
