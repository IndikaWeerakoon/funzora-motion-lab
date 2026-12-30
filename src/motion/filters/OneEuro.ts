import { Vector3 } from 'three'

function alpha(cutoff: number, dt: number) {
  const tau = 1 / (2 * Math.PI * cutoff)
  return dt / (dt + tau)
}

export class OneEuro {
  private value = new Vector3()
  private previousRaw = new Vector3()
  private speed = new Vector3()
  private derivative = new Vector3()
  private time = -Infinity

  update(next: Vector3, time: number, smoothing: number): Vector3 {
    if (time - this.time > 250 || time <= this.time) {
      this.time = time
      this.previousRaw.copy(next)
      this.speed.set(0, 0, 0)
      return this.value.copy(next)
    }
    const dt = (time - this.time) / 1000
    this.time = time
    this.derivative.copy(next).sub(this.previousRaw).multiplyScalar(1 / dt)
    this.previousRaw.copy(next)
    this.speed.lerp(this.derivative, alpha(1.5, dt))
    const cutoff = 7 - smoothing * 5.9 + (1.5 - smoothing * 0.95) * this.speed.length()
    return this.value.lerp(next, alpha(cutoff, dt))
  }
}
