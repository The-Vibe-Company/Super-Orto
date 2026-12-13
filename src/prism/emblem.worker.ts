import { sculpture } from './sculpture'
import { smile, signatureVolume } from './smile'
const model = sculpture(smile, signatureVolume)
self.postMessage(model, {
  transfer: [model.field.buffer, model.positions.buffer, model.normals.buffer, model.faces.buffer],
})
