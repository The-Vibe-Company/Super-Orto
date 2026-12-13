export async function getModel(url: string | undefined, signal: AbortSignal) {
  if (!url) return
  const response = await fetch(url, { signal, cache: 'no-store', credentials: 'same-origin' })
  if (!response.ok) throw new Error('Modèle indisponible. Actualisez le dossier puis réessayez.')
  return new Uint8Array(await response.arrayBuffer())
}
