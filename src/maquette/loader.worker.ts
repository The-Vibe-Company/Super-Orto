import uri from './azur.pack?url'
import { unpack } from './unpack'

async function open() {
  const request = await fetch(uri)
  if (!request.ok) throw Error('Maquette indisponible')
  const model = unpack(new Uint8Array(await request.arrayBuffer()))
  self.postMessage(model, { transfer: [model.attributes.buffer, model.indices.buffer] })
}
void open().catch(() => self.postMessage(null))
