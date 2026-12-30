import { Vector3 } from 'three'
import { OneEuro } from './OneEuro'

export class LandmarkTrack {
  private readonly filter = new OneEuro()
  private readonly raw = new Vector3()
  private readonly filtered = new Vector3()
  private readonly stable = new Vector3()
  private readonly candidate = new Vector3()
  private seen = -Infinity
  private spike = false
  rejected = 0

  constructor(private readonly deadZone: number, private readonly speedLimit: number) {}

  push(point: Vector3, time: number, smoothing: number) {
    const elapsed = time - this.seen
    if (elapsed <= 0) return
    if (elapsed <= 230 && this.raw.distanceTo(point) > this.speedLimit * elapsed / 1000 + 0.018) {
      if (!this.spike || this.candidate.distanceTo(point) > 0.09) {
        this.candidate.copy(point)
        this.spike = true
        this.rejected++
        return
      }
    }
    this.spike = false
    this.seen = time
    this.raw.copy(point)
    this.filtered.copy(this.filter.update(point, time, smoothing))
    const distance = this.stable.distanceTo(this.filtered)
    if (elapsed > 230) this.stable.copy(this.filtered)
    else {
      const radius = this.deadZone * (0.45 + smoothing)
      if (distance > radius) this.stable.lerp(this.filtered, 1 - radius / distance)
    }
  }

  get(time: number) { return time - this.seen < 245 ? this.stable : null }
}
