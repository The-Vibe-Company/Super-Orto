import { lights } from './cuts'
import type { Shell, Sections } from './sections'

// Only requested on the first opening. The initial renderer and the scroll
// effect keep their arrays while the worker cuts its own copy of the shell.
export async function makeLayers(
  gl: WebGL2RenderingContext,
  shell: Shell,
  extent: number[],
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./sections.worker.ts', import.meta.url), { type: 'module' })
  const fail = () => new Error('Lamelles indisponibles')
  let timer = 0,
    stop = () => {}
  try {
    const mesh = await new Promise<Sections>((resolve, reject) => {
      stop = () => reject(fail())
      signal.addEventListener('abort', stop, { once: true })
      timer = window.setTimeout(stop, 9500)
      worker.onmessage = (event: MessageEvent<Sections>) => resolve(event.data)
      worker.onmessageerror = stop
      worker.onerror = (e) => {
        e.preventDefault()
        stop()
      }
      worker.postMessage(shell)
    })
    signal.throwIfAborted()
    return lights(gl, mesh, extent)
  } finally {
    window.clearTimeout(timer)
    signal.removeEventListener('abort', stop)
    worker.terminate()
  }
}
