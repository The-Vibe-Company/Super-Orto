import type { Response } from 'express'

// A suspended read holds no PostgreSQL connection. An id from LISTEN merely
// wakes up the two readers. Their next query still checks their own handle.
const readers = new Map<string, Set<() => void>>()
export function wakeScene(id: string) {
  readers.get(id)?.forEach((stop) => stop())
}

export function endScenes() {
  for (const id of readers.keys()) wakeScene(id)
}

export function subscribeScene(id: string, remaining: number, res: Response) {
  const group = readers.get(id) ?? new Set<() => void>()
  if (group.size >= 4 || res.destroyed) return
  readers.set(id, group)
  let done: () => void
  const next = new Promise<void>((resolve) => {
    done = resolve
  })
  function stop() {
    clearTimeout(timer)
    res.off('close', stop)
    group.delete(stop)
    if (!group.size) readers.delete(id)
    done()
  }
  const timer = setTimeout(stop, Math.min(11500, Math.max(remaining, 1)))
  timer.unref()
  group.add(stop)
  res.once('close', stop)
  return { next, stop }
}
