import { universe } from './nebula'

const atlas = universe()
self.postMessage(atlas, { transfer: [atlas.gas.buffer] })
