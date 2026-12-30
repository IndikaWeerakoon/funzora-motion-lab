import { MathUtils } from 'three'
import { joint, visibility, type NormalizedLandmark } from '../tracking/types'
import type { BodyMeasurement } from './calibration/calibration'

export const sides = ['left', 'right'] as const

class FootContact {
  planted = false
  observed = -Infinity
  private transition = -Infinity
  private lastX = 0
  private speed = 0
  private anchorX = 0

  observe(point: NormalizedLandmark | undefined, floor: number, torso: number, now: number) {
    if (!point || visibility(point) < 0.64 || !Number.isFinite(point.x + point.y)
      || point.y > 0.99 || point.y < 0 || point.x < 0 || point.x > 1) {
      this.expire(now)
      return
    }
    const dt = (now - this.observed) / 1000
    if (dt <= 0) return
    this.speed = dt < 0.21
      ? MathUtils.lerp(this.speed, Math.abs(point.x - this.lastX) / torso / dt, 0.45) : 0
    this.lastX = point.x
    this.observed = now

    const height = (floor - point.y) / torso
    const changed = this.planted
      ? height > 0.155 || (this.speed > 0.88 && Math.abs(point.x - this.anchorX) / torso > 0.12)
      : height < 0.093 && this.speed < 0.69
    if (!changed) {
      this.transition = -Infinity
      return
    }
    if (!Number.isFinite(this.transition)) this.transition = now
    if (now - this.transition < (this.planted ? 32 : 55)) return
    this.planted = !this.planted
    if (this.planted) this.anchorX = point.x
    this.transition = -Infinity
  }

  expire(now: number) {
    if (now - this.observed > 220) {
      this.planted = false
      this.transition = -Infinity
    }
  }
}

const gravity = 9.8
export class Grounding {
  readonly feet = { left: new FootContact(), right: new FootContact() }
  lift = 0
  landing = 0
  crouch = 0
  private velocity = 0
  private armed = false
  private justGrounded = -Infinity
  private previousHip: number | null = null
  private hipSpeed = 0
  private lastSample = -Infinity

  get count() { return Number(this.feet.left.planted) + Number(this.feet.right.planted) }

  observe(image: NormalizedLandmark[], body: BodyMeasurement, neutral: BodyMeasurement,
    mirrored: boolean, time: number) {
    if (neutral.floor === null) return
    const before = this.count
    for (const side of sides) {
      const source = mirrored ? (side === 'left' ? 'right' : 'left') : side
      this.feet[side].observe(image[joint[`${source}Ankle`]], neutral.floor, neutral.torso, time)
    }

    const hip = (neutral.y - body.y) / neutral.torso
    const elapsed = (time - this.lastSample) / 1000
    if (this.previousHip !== null && elapsed > 0 && elapsed < 0.18) {
      this.hipSpeed = MathUtils.lerp(this.hipSpeed, (hip - this.previousHip) / elapsed, 0.52)
    } else this.hipSpeed = 0
    this.previousHip = hip
    this.lastSample = time
    this.crouch = MathUtils.clamp((-hip - 0.045) * 0.73, 0, 0.47)

    if (before || this.count) this.justGrounded = time
    if (this.count && this.velocity === 0 && this.lift === 0) this.armed = true
    const twoFeetUp = body.floor !== null && (neutral.floor - body.floor) / neutral.torso > 0.15
      && sides.every((side) => this.feet[side].observed === time)
    if (this.armed && !this.count && twoFeetUp && time - this.justGrounded < 160
        && hip > 0.07 && this.hipSpeed > 0.44) {
      this.velocity = MathUtils.clamp(1.9 + this.hipSpeed * 0.19, 2.0, 3.25)
      this.lift = 0.025
      this.armed = false
    }
  }

  advance(dt: number) {
    this.landing *= Math.exp(-13 * dt)
    if (this.lift === 0 && this.velocity === 0) return
    this.lift += this.velocity * dt - 0.5 * gravity * dt ** 2
    this.velocity -= gravity * dt
    if (this.lift <= 0) {
      this.landing = MathUtils.clamp(-this.velocity * 0.017, 0, 0.06)
      this.lift = 0
      this.velocity = 0
    }
  }
}
