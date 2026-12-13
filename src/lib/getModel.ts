export async function getModel(url: string | File | undefined, signal: AbortSignal) {
  if (!url) return
  if (typeof url !== 'string') {
    const bytes = await url.arrayBuffer()
    signal.throwIfAborted()
    return new Uint8Array(bytes)
  }
  const response = await fetch(url, { signal, cache: 'no-store', credentials: 'same-origin' })
  if (!response.ok) throw new Error('Modèle indisponible. Actualisez le dossier puis réessayez.')
  return new Uint8Array(await response.arrayBuffer())
}
