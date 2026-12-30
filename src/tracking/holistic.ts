import { FilesetResolver, HolisticLandmarker } from '@mediapipe/tasks-vision'
import { expressionFromScores } from '../motion/expressions'
import type { Landmark, PoseSample } from './types'

// Anchor the hand model's local coordinates at the body wrist. Use a palm
// direction instead of a fingertip so curling the fingers won't bend the wrist.
export function refinePalm(world: Landmark[], wrist: number, hand?: Landmark[]) {
  const origin = world[wrist]
  if (!origin || origin.visibility < 0.5 || !hand || hand.length !== 21) return false
  const tip = hand[9]
  const base = hand[0]
  const dx = tip.x - base.x, dy = tip.y - base.y, dz = tip.z - base.z
  const distance = Math.hypot(dx, dy, dz)
  if (!(distance > 0.025 && distance < 0.18)) return false
  const scale = 0.12 / distance
  world[wrist + 4] = { ...origin, x: origin.x + dx * scale, y: origin.y + dy * scale, z: origin.z + dz * scale }
  return true
}

export async function createHolistic(base: string) {
  const files = await FilesetResolver.forVisionTasks(new URL('wasm', base).href)
  const task = await HolisticLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: new URL('models/holistic_landmarker.task', base).href, delegate: 'CPU' },
    runningMode: 'VIDEO', outputFaceBlendshapes: true, outputPoseSegmentationMasks: false,
  })
  return {
    delegate: 'CPU' as const,
    async detect(frame: ImageBitmap, capturedAt: number): Promise<PoseSample> {
      const start = performance.now()
      const result = task.detectForVideo(frame, capturedAt)
      const world = result.poseWorldLandmarks[0] ?? []
      const left = refinePalm(world, 15, result.leftHandWorldLandmarks[0])
      const right = refinePalm(world, 16, result.rightHandWorldLandmarks[0])
      const scores = result.faceBlendshapes[0]?.categories
      return { image: result.poseLandmarks[0] ?? [], world, capturedAt,
        palms: Number(left) + Number(right),
        expression: scores?.length ? expressionFromScores(scores) : null,
        inferenceMs: performance.now() - start }
    },
  }
}
