import { MathUtils, Vector3 } from 'three'
import type { Bone, RigPose } from '../characters/rig'
import { joint } from '../tracking/types'

const monitored: Bone[] = ['hips', 'chest', 'head', 'leftArm', 'rightArm', 'leftThigh', 'rightThigh']
const anchors = [joint.leftShoulder, joint.rightShoulder, joint.leftElbow, joint.rightElbow,
  joint.leftHip, joint.rightHip, joint.leftKnee, joint.rightKnee]

export class MotionDiagnostics {
  private previousRaw: RigPose | null = null
  private previousStable: RigPose | null = null
  private previousPoints: Array<Vector3 | null> = []
  private rawSquares = 0
  private stableSquares = 0
  private comparisons = 0
  private footError = 0
  private footSamples = 0

  observe(raw: RigPose, stable: RigPose, point: (index: number) => Vector3 | null) {
    const points = anchors.map(point)
    const displacements = points.flatMap((p, i) =>
      p && this.previousPoints[i] ? [p.distanceTo(this.previousPoints[i]!)] : []).sort((a, b) => a - b)
    if (this.previousRaw && this.previousStable && displacements.length >= 6
        && displacements[Math.floor(displacements.length * 0.75)] < 0.028) {
      for (const bone of monitored) {
        this.rawSquares += raw[bone].angleTo(this.previousRaw[bone]) ** 2
        this.stableSquares += stable[bone].angleTo(this.previousStable[bone]) ** 2
        this.comparisons++
      }
    }
    this.previousPoints = points
    this.previousRaw = raw
    this.previousStable = stable
  }

  foot(distance: number) {
    this.footError += distance ** 2
    this.footSamples++
  }

  read() {
    const result = {
      rawJitter: this.comparisons ? MathUtils.radToDeg(Math.sqrt(this.rawSquares / this.comparisons)) : null,
      poseJitter: this.comparisons ? MathUtils.radToDeg(Math.sqrt(this.stableSquares / this.comparisons)) : null,
      footSlip: this.footSamples ? 100 * Math.sqrt(this.footError / this.footSamples) : null,
    }
    this.rawSquares = this.stableSquares = this.comparisons = this.footError = this.footSamples = 0
    return result
  }
}
