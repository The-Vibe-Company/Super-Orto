import { createRoot } from 'react-dom/client'
import Player from './Player'

// Nothing comes from a session or a URL query. This list contains only public examples.
const { demo, qr, files } = JSON.parse(document.getElementById('so-assets')!.textContent!) as {
  demo: string
  qr: string
  files: Record<string, string>
}
const blobs = new Map<string, string>()
function asset(path: string) {
  // A single, medium-resolution copy is enough for the loading and fallback views.
  const source = files[path.replace(/-mini\.webp$/, '.webp')]
  if (!source) throw Error('Illustration indisponible')
  if (!path.endsWith('.mp4') && !path.endsWith('.vtt')) return source
  let uri = blobs.get(path)
  if (!uri) {
    const decoded = atob(source.slice(source.indexOf(',') + 1))
    const bytes = new Uint8Array(decoded.length)
    for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i)
    uri = URL.createObjectURL(
      new Blob([bytes], { type: path.endsWith('.mp4') ? 'video/mp4' : 'text/vtt' }),
    )
    blobs.set(path, uri)
  }
  return uri
}
createRoot(document.getElementById('root')!).render(
  <Player edition={{ asset, online: false, demo, qr }} />,
)
