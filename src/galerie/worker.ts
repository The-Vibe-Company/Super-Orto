// Cancel outstanding geometry work when the visitor leaves the gallery.
// A failed exhibit keeps its still image and its link.
export function receive<T>(job: Worker, signal: AbortSignal, count?: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer)
      job.terminate()
      signal.removeEventListener('abort', cancel)
    }
    const cancel = () => {
      stop()
      reject(new Error('La maquette reste disponible en image.'))
    }
    const timer = window.setTimeout(cancel, 16000)
    if (signal.aborted) {
      cancel()
      return
    }
    signal.addEventListener('abort', cancel, { once: true })
    job.onerror = cancel
    job.onmessageerror = cancel
    job.onmessage = (event: MessageEvent<T | null>) => {
      if (!event.data) {
        cancel()
        return
      }
      stop()
      resolve(event.data)
    }
    if (count) job.postMessage(count)
  })
}
