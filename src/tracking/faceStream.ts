import type { MotionEngine } from '../motion/MotionEngine'
import { useLab } from '../store/labStore'
import { joint, visibility, type NormalizedLandmark } from './types'
import { WorkerClient } from './workerClient'

// Restrict far-away detections to the player's head when pose landmarks are available.
// Near the camera the whole frame works even when the player's hips are outside it.
export function faceRegion(points: NormalizedLandmark[], width: number, height: number) {
  const nose = points[joint.nose]
  const left = points[joint.leftEye]
  const right = points[joint.rightEye]
  if (Math.min(visibility(nose), visibility(left), visibility(right)) < 0.55) return null
  const eyeSpan = Math.hypot((left.x - right.x) * width, (left.y - right.y) * height)
  const size = Math.round(Math.max(0.29 * height, eyeSpan * 8))
  if (size >= Math.min(width, height) * 0.92) return null
  const x = Math.round(Math.min(width - size, Math.max(0, nose.x * width - size / 2)))
  const y = Math.round(Math.min(height - size, Math.max(0, nose.y * height - size / 2)))
  return { x, y, size }
}

export function startFaceStream(base: string, video: HTMLVideoElement, engine: MotionEngine) {
  const controller = new AbortController()
  const { signal } = controller
  let worker: WorkerClient | undefined
  let ready = false
  let busy = false
  let lastFrame = -Infinity
  let crop: ReturnType<typeof faceRegion> = null
  let cropAt = -Infinity

  function close() {
    controller.abort()
    worker?.close()
    engine.face.clear()
  }

  function failed() {
    if (signal.aborted) return
    close()
    useLab.setState({ face: 'unavailable' })
  }

  async function start() {
    useLab.setState({ face: 'starting' })
    worker = new WorkerClient(base, 'face')
    await worker.start(base, signal)
    if (signal.aborted) return
    ready = true
    useLab.setState({ face: 'searching' })
  }

  async function detect(capturedAt: number) {
    if (!ready || !worker || signal.aborted || busy || capturedAt - lastFrame < 44) return
    busy = true
    lastFrame = capturedAt
    try {
      const sample = engine.lastSample
      const region = sample && capturedAt - sample.capturedAt < 180
        ? faceRegion(sample.image, video.videoWidth, video.videoHeight) : null
      if (region) {
        if (!crop || Math.abs(region.size - crop.size) > crop.size * 0.25
          || Math.hypot(region.x - crop.x, region.y - crop.y) > crop.size * 0.12) crop = region
        cropAt = capturedAt
      } else if (capturedAt - cropAt > 146) crop = null
      const bitmap = crop
        ? await createImageBitmap(video, crop.x, crop.y, crop.size, crop.size)
        : await createImageBitmap(video)
      const expression = await worker.detectFace(bitmap, capturedAt, signal)
      if (signal.aborted) return
      const now = performance.now()
      if (now - capturedAt < 350) engine.face.accept(expression, now)
      const face = engine.face.isLive(now) ? 'live' : 'searching'
      if (face !== useLab.getState().face) useLab.setState({ face })
    } catch {
      failed()
    } finally {
      busy = false
    }
  }

  void start().catch(failed)
  return { close, detect }
}
