import { Vector3 } from 'three'
import { type Landmark, visibility } from '../../tracking/types'

const opposite = [0, 4, 5, 6, 1, 2, 3, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15, 18, 17, 20, 19, 22, 21, 24, 23, 26, 25, 28, 27, 30, 29, 32, 31]

export function readWorldJoint(world: Landmark[], index: number, mirrored: boolean): Vector3 | null {
  const point = world[mirrored ? opposite[index] : index]
  if (!point || visibility(point) < 0.5 || ![point.x, point.y, point.z].every(Number.isFinite)) return null
  return new Vector3(mirrored ? -point.x : point.x, -point.y, -point.z)
}

export function center(a: Vector3 | null, b: Vector3 | null) {
  return a && b ? a.clone().add(b).multiplyScalar(0.5) : null
}
