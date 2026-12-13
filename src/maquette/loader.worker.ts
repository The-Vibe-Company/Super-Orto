import uri from './azur.pack?url'
import { unpack } from './unpack'

async function bytes() {
  // Vite embeds the packed scene in the worker for the single-file edition.
  if (uri.startsWith('data:')) {
    const raw = atob(uri.slice(uri.indexOf(',') + 1))
    return Uint8Array.from(raw, (c) => c.charCodeAt(0))
  }
  const request = await fetch(uri)
  if (!request.ok) throw Error('Maquette indisponible')
  return new Uint8Array(await request.arrayBuffer())
}

async function open() {
  const model = unpack(await bytes())
  self.postMessage(model, { transfer: [model.attributes.buffer, model.indices.buffer] })
}
void open().catch(() => self.postMessage(null))
