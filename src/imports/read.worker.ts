import { readFiles } from './readFiles'
import type { SourceRequest, ReadResult } from './catalogue'
function send(value: ReadResult) {
  postMessage(value)
}
self.onmessage = async ({ data }: MessageEvent<SourceRequest>) => {
  try {
    send({ data: await readFiles(data, (progress) => send({ progress })) })
  } catch (error) {
    send({ failure: error instanceof Error ? error.message : 'Impossible de préparer ces documents.' })
  }
}
