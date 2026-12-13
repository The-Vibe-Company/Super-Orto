import { sculpture } from './sculpture'
const model = sculpture()
self.postMessage(model, {
  transfer: [model.field.buffer, model.positions.buffer, model.normals.buffer, model.faces.buffer],
})
