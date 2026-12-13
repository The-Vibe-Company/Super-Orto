import { useEffect, useRef, useState } from 'react'

// Keep the layout, links and controls in the document while deferring heavy visuals.
export function useNear<T extends HTMLElement>(distance = 320) {
  const ref = useRef<T>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (!ref.current || !('IntersectionObserver' in window)) {
      setNear(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        setNear(true)
        observer.disconnect()
      },
      { rootMargin: distance + 'px 0px' },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [distance])
  return [ref, near] as const
}
