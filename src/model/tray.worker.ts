import { trayMesh } from './trayMesh'
import type { decorativeRelief } from './arcade'

self.onmessage = (event: MessageEvent<ReturnType<typeof decorativeRelief>>) => {
  const tray = trayMesh(event.data)
  self.postMessage(tray, {
    transfer: [tray.positions.buffer, tray.normals.buffer, tray.faces.buffer, tray.edge.buffer],
  })
}
