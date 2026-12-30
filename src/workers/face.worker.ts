import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import { expressionFromScores } from '../motion/expressions'
import type { WorkerRequest, WorkerResponse } from '../tracking/types'

const worker = self as DedicatedWorkerGlobalScope
const send = (message: WorkerResponse) => worker.postMessage(message)
let task: FaceLandmarker | undefined

worker.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    if (data.type === 'init') {
      const files = await FilesetResolver.forVisionTasks(new URL('wasm', data.base).href)
      task = await FaceLandmarker.createFromOptions(files, {
        baseOptions: {
          modelAssetPath: new URL('models/face_landmarker.task', data.base).href,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: false,
      })
      send({ type: 'ready', delegate: 'CPU' })
      return
    }

    if (!task) throw new Error('Face tracker is unavailable')
    const result = task.detectForVideo(data.bitmap, data.capturedAt)
    const categories = result.faceBlendshapes[0]?.categories
    // Only the eight animation controls leave this worker.
    send({ type: 'face', expression: categories?.length ? expressionFromScores(categories) : null })
  } catch (error) {
    send({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  } finally {
    if (data.type === 'frame') data.bitmap.close()
  }
}
