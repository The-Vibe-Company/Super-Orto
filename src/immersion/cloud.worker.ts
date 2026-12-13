import { collection } from './shapes'
self.onmessage = ({ data }: MessageEvent<number>) => {
  const clouds = collection(data)
  postMessage(clouds, { transfer: clouds.map((a) => a.buffer) })
}
