import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Delegate, PoseSample } from './types'

export async function createTracker(base: string, forceCpu = false) {
  const files = await FilesetResolver.forVisionTasks(new URL('wasm/', base).href.replace(/\/$/, ''))
  let task: PoseLandmarker | undefined
  let delegate: Delegate = forceCpu ? 'CPU' : 'GPU'
  let closed = false

  const open = (backend: Delegate) => PoseLandmarker.createFromOptions(files, {
    baseOptions: {
      modelAssetPath: new URL('models/pose_landmarker_lite.task', base).href,
      delegate: backend,
    },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.55,
    minPosePresenceConfidence: 0.55,
    minTrackingConfidence: 0.55,
    outputSegmentationMasks: false,
  })

  try {
    task = await open(delegate)
  } catch (error) {
    if (delegate === 'CPU') throw error
    delegate = 'CPU'
    task = await open(delegate)
  }

  return {
    get delegate() { return delegate },
    async detect(frame: ImageBitmap | HTMLVideoElement, capturedAt: number): Promise<PoseSample | null> {
      const startedAt = performance.now()
      if (!task) return null
      const detect = () => task!.detectForVideo(frame, capturedAt)
      let result
      try {
        result = detect()
      } catch (error) {
        if (delegate === 'CPU') throw error
        task.close()
        task = undefined
        delegate = 'CPU'
        const fallback = await open(delegate)
        if (closed) {
          fallback.close()
          return null
        }
        task = fallback
        result = detect()
      }
      return {
        image: result.landmarks[0] ?? [],
        world: result.worldLandmarks[0] ?? [],
        capturedAt,
        inferenceMs: performance.now() - startedAt,
      }
    },
    close() {
      closed = true
      task?.close()
      task = undefined
    },
  }
}
