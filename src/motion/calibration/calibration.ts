import { joint, type NormalizedLandmark, visibility } from '../../tracking/types'

function midpoint(points: NormalizedLandmark[], a: number, b: number) {
  if (visibility(points[a]) < 0.55 || visibility(points[b]) < 0.55
    || !Number.isFinite(points[a].x + points[a].y + points[b].x + points[b].y)) return null
  return { x: (points[a].x + points[b].x) / 2, y: (points[a].y + points[b].y) / 2 }
}

export function measureBody(image: NormalizedLandmark[]) {
  const hips = midpoint(image, joint.leftHip, joint.rightHip)
  const shoulders = midpoint(image, joint.leftShoulder, joint.rightShoulder)
  if (!hips || !shoulders) return null
  const torso = Math.hypot(hips.y - shoulders.y, hips.x - shoulders.x)
  if (torso < 0.045) return null
  const left = image[joint.leftAnkle]
  const right = image[joint.rightAnkle]
  const feet = [left, right].filter((point) =>
    visibility(point) >= 0.65 && point.y > hips.y && point.y < 0.99 && point.x >= 0 && point.x <= 1).map((point) => point.y)
  return { x: hips.x, y: hips.y, torso, floor: feet.length ? Math.max(...feet) : null }
}

export type BodyMeasurement = NonNullable<ReturnType<typeof measureBody>>

export class Calibration {
  neutral: BodyMeasurement | null = null
  private samples: BodyMeasurement[] = []

  update(measurement: BodyMeasurement) {
    if (this.neutral) {
      if (this.neutral.floor === null && measurement.floor !== null) this.neutral.floor = measurement.floor
      return this.neutral
    }
    this.samples.push(measurement)
    if (this.samples.length < 10) return null
    const median = (values: number[]) => {
      const sorted = values.sort((a, b) => a - b)
      const middle = Math.floor(sorted.length / 2)
      return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
    }
    const center = (key: 'x' | 'y' | 'torso') => median(this.samples.map((sample) => sample[key]))
    const floors = this.samples.flatMap((sample) => sample.floor === null ? [] : [sample.floor])
    this.neutral = {
      x: center('x'), y: center('y'), torso: center('torso'),
      floor: floors.length ? median(floors) : null,
    }
    this.samples = []
    return this.neutral
  }

  clearPending() {
    if (!this.neutral) this.samples = []
  }
}
