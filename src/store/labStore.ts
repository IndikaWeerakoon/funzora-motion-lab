import { create } from 'zustand'
import type { Delegate } from '../tracking/types'
import type { MagicEvent } from '../games/magicMirror'

export type CameraStatus = 'off' | 'requesting' | 'starting' | 'on' | 'error'
export type TrackingStatus = 'idle' | 'searching' | 'calibrating' | 'tracking' | 'lost'

export type Metrics = {
  cameraFps: number
  inferenceFps: number
  renderFps: number
  inferenceMs: number | null
  latencyMs: number | null
  confidence: number | null
  humanDetected: boolean
  rawJitter: number | null
  poseJitter: number | null
  footSlip: number | null
  rejectedFrames: number
  plantedFeet: number
}

export const emptyMetrics: Metrics = {
  cameraFps: 0, inferenceFps: 0, renderFps: 0, inferenceMs: null,
  latencyMs: null, confidence: null, humanDetected: false,
  rawJitter: null, poseJitter: null, footSlip: null, rejectedFrames: 0, plantedFeet: 0,
}

export const useLab = create(() => ({
  camera: 'off' as CameraStatus,
  tracking: 'idle' as TrackingStatus,
  delegate: null as Delegate | null,
  onMainThread: false,
  error: '',
  holistic: true,
  palms: 0,
  character: 'Leo' as 'Leo' | 'Zora' | 'Bop',
  expressions: true,
  face: 'idle' as 'idle' | 'starting' | 'searching' | 'live' | 'unavailable',
  mirrored: true,
  smoothing: 0.58,
  debug: true,
  characterOnly: false,
  metrics: emptyMetrics,
  event: null as MagicEvent | null,
}))
