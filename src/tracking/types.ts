import type { Expression } from '../motion/expressions'
import type { Landmark, NormalizedLandmark } from '@mediapipe/tasks-vision'

export type { Landmark, NormalizedLandmark }

export type PoseSample = {
  palms?: number
  expression?: Expression | null
  image: NormalizedLandmark[]
  world: Landmark[]
  capturedAt: number
  inferenceMs: number
}

export type Delegate = 'GPU' | 'CPU'
export type WorkerRequest =
  | { type: 'init'; base: string; holistic?: boolean }
  | { type: 'frame'; bitmap: ImageBitmap; capturedAt: number }
export type WorkerResponse =
  | { type: 'ready'; delegate: Delegate }
  | { type: 'face'; expression: Expression | null }
  | { type: 'pose'; sample: PoseSample; delegate: Delegate }
  | { type: 'error'; message: string }

export const joint = {
  nose: 0, leftEye: 2, rightEye: 5, leftEar: 7, rightEar: 8,
  leftShoulder: 11, rightShoulder: 12, leftElbow: 13, rightElbow: 14,
  leftWrist: 15, rightWrist: 16, leftIndex: 19, rightIndex: 20,
  leftHip: 23, rightHip: 24, leftKnee: 25, rightKnee: 26,
  leftAnkle: 27, rightAnkle: 28, leftHeel: 29, rightHeel: 30,
  leftToe: 31, rightToe: 32,
} as const

export const visibility = (point?: Landmark) => point?.visibility ?? 0
