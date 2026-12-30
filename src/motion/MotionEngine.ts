import { ExpressionDriver } from './expressions'
import { MathUtils, Vector3 } from 'three'
import { joint, type PoseSample, visibility } from '../tracking/types'
import { useLab, emptyMetrics } from '../store/labStore'
import { MagicMirror } from '../games/magicMirror'
import { Calibration, measureBody } from './calibration/calibration'
import type { Bone } from '../characters/rig'
import { LandmarkTrack } from './filters/LandmarkTrack'
import { Grounding } from './grounding'
import { MotionDiagnostics } from './diagnostics'
import { OneEuro } from './filters/OneEuro'
import { readWorldJoint } from './mapping/coordinates'
import { neutralPose, solvePose } from './retargeting/solvePose'

const trackTimeout = 420
const coreJoints = [joint.leftShoulder, joint.rightShoulder, joint.leftHip, joint.rightHip]
function makeTracks() {
  return Array.from({ length: 33 }, (_, index) => {
    const core = coreJoints.some((joint) => joint === index)
    const face = index < 11
    return new LandmarkTrack(face ? 0.003 : core ? 0.006 : 0.008, face ? 2.1 : core ? 2.8 : 4.2)
  })
}

export class MotionEngine {
  readonly face = new ExpressionDriver()
  target = neutralPose()
  lastSample: PoseSample | null = null
  lastTrackedAt = -Infinity
  ground = new Grounding()
  diagnostics = new MotionDiagnostics()
  get lift() { return this.ground.lift }
  lateral = 0
  generation = 0
  private trackedOnce = false
  private calibration = new Calibration()
  private game = new MagicMirror()
  private filters = makeTracks()
  private boneSeen = new Map<Bone, number>()
  private streak = 0
  private rejectedAtPublish = 0
  private rootFilter = new OneEuro()
  private renderCount = 0
  private cameraCount = 0
  private inferenceCount = 0
  private intervalAt = performance.now()
  private inferenceMs: number | null = null
  private latencyMs: number | null = null
  private confidence: number | null = null
  private humanDetected = false
  private pendingRender: number | null = null

  cameraFrame() { this.cameraCount++ }

  accept(sample: PoseSample) {
    this.lastSample = sample
    this.inferenceCount++
    this.inferenceMs = this.inferenceMs === null ? sample.inferenceMs : MathUtils.lerp(this.inferenceMs, sample.inferenceMs, 0.22)
    this.humanDetected = sample.image.length > 0
    this.confidence = this.humanDetected
      ? coreJoints.reduce((sum, index) => sum + visibility(sample.image[index]), 0) / coreJoints.length : null

    const hasCore = this.confidence !== null && this.confidence >= 0.55 && sample.world.length === 33
    const measurement = hasCore ? measureBody(sample.image) : null
    if (!measurement) {
      this.calibration.clearPending()
      this.streak = 0
      return
    }

    const { mirrored, smoothing } = useLab.getState()
    const time = sample.capturedAt
    const now = performance.now()
    if (now - time > trackTimeout) {
      this.streak = 0
      return
    }
    const neutral = this.calibration.update(measurement)
    const raw = (index: number) => readWorldJoint(sample.world, index, mirrored)
    for (const [index, filter] of this.filters.entries()) {
      const mapped = raw(index)
      if (mapped) filter.push(mapped, time, smoothing)
    }
    const point = (index: number) => this.filters[index].get(time)
    this.streak++
    if (!this.isCurrent(now) && this.streak < 2) return
    this.target = solvePose(point, this.target, (bone) => time - (this.boneSeen.get(bone) ?? -Infinity) < 630,
      (bone) => this.boneSeen.set(bone, time))
    if (useLab.getState().debug) this.diagnostics.observe(solvePose(raw), this.target, raw)
    this.trackedOnce = true
    this.lastTrackedAt = now
    this.pendingRender = time
    if (neutral) {
      const shift = MathUtils.clamp((measurement.x - neutral.x) / neutral.torso * 0.67, -1.16, 1.16)
      const shiftWithoutJitter = Math.sign(shift) * Math.max(0, Math.abs(shift) - 0.023)
      this.lateral = this.rootFilter.update(new Vector3(mirrored ? -shiftWithoutJitter : shiftWithoutJitter, 0, 0), time, smoothing).x
      this.ground.observe(sample.image, measurement, neutral, mirrored, time)
      const gesture = this.game.recognizer.update(point, this.lift, time)
      if (gesture) {
        this.game.trigger(gesture, performance.now())
        useLab.setState({ event: this.game.event })
      }
    }
    this.updateTracking(neutral ? 'tracking' : 'calibrating')
  }

  isCurrent(now: number) { return now - this.lastTrackedAt < trackTimeout }

  renderFrame(now: number) {
    this.renderCount++
    if (this.pendingRender !== null) {
      const latency = Math.max(0, now - this.pendingRender)
      this.latencyMs = this.latencyMs === null ? latency : MathUtils.lerp(this.latencyMs, latency, 0.22)
      this.pendingRender = null
    }
  }

  publish(now: number) {
    const elapsed = (now - this.intervalAt) / 1000
    const state = useLab.getState()
    if (state.camera === 'on' && !this.isCurrent(now)) {
      this.streak = 0
      this.updateTracking(this.trackedOnce ? 'lost' : 'searching')
      if (this.trackedOnce) this.game = new MagicMirror()
    }
    const rejected = this.filters.reduce((sum, track) => sum + track.rejected, 0)
    const rejectedFrames = rejected - this.rejectedAtPublish
    this.rejectedAtPublish = rejected
    useLab.setState({
      metrics: {
        cameraFps: this.cameraCount / elapsed,
        inferenceFps: this.inferenceCount / elapsed,
        renderFps: this.renderCount / elapsed,
        inferenceMs: this.inferenceMs,
        latencyMs: this.isCurrent(now) ? this.latencyMs : null,
        confidence: this.confidence,
        humanDetected: this.humanDetected,
        ...this.diagnostics.read(),
        rejectedFrames,
        plantedFeet: this.isCurrent(now) && this.ground.lift === 0 ? this.ground.count : 0,
      },
      event: state.event && now - state.event.time < 2100 ? state.event : null,
    })
    this.intervalAt = now
    this.cameraCount = this.inferenceCount = this.renderCount = 0
  }

  resetPose() {
    this.target = neutralPose()
    this.lateral = 0
    this.lastTrackedAt = -Infinity
    this.filters = makeTracks()
    this.boneSeen.clear()
    this.streak = 0
    this.ground = new Grounding()
    this.diagnostics = new MotionDiagnostics()
    this.rejectedAtPublish = 0
    this.rootFilter = new OneEuro()
    this.pendingRender = null
    this.game = new MagicMirror()
    this.generation++
    useLab.setState({ event: null })
  }

  recalibrate() {
    this.calibration = new Calibration()
    this.resetPose()
    this.trackedOnce = false
    if (useLab.getState().camera === 'on') this.updateTracking('searching')
  }

  clearCamera() {
    this.recalibrate()
    this.face.clear()
    this.lastSample = null
    this.cameraCount = this.inferenceCount = 0
    this.inferenceMs = this.latencyMs = this.confidence = null
    this.humanDetected = false
    useLab.setState((state) => ({
      tracking: 'idle', delegate: null, onMainThread: false,
      metrics: { ...emptyMetrics, renderFps: state.metrics.renderFps },
    }))
  }

  private updateTracking(tracking: ReturnType<typeof useLab.getState>['tracking']) {
    if (useLab.getState().tracking !== tracking) useLab.setState({ tracking })
  }
}
