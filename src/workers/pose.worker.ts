import { createHolistic } from '../tracking/holistic'
import { createTracker } from '../tracking/landmarker'
import type { WorkerRequest, WorkerResponse } from '../tracking/types'

const worker = self as DedicatedWorkerGlobalScope
const send = (message: WorkerResponse) => worker.postMessage(message)
let tracker: Awaited<ReturnType<typeof createTracker | typeof createHolistic>> | undefined

worker.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    if (data.type === 'init') {
      tracker = data.holistic ? await createHolistic(data.base) : await createTracker(data.base)
      send({ type: 'ready', delegate: tracker.delegate })
    } else {
      try {
        if (!tracker) throw new Error('Pose tracker is unavailable')
        const sample = await tracker.detect(data.bitmap, data.capturedAt)
        if (sample) send({ type: 'pose', sample, delegate: tracker.delegate })
      } finally {
        data.bitmap.close()
      }
    }
  } catch (error) {
    send({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}
