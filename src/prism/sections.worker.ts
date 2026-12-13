import { sectionMesh, type Shell } from './sections'
self.onmessage = ({ data }: MessageEvent<Shell>) => {
  const mesh = sectionMesh(data)
  self.postMessage(mesh, {
    transfer: [mesh.indices.buffer, mesh.attributes.buffer, mesh.profiles.buffer],
  })
}
