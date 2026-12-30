import { MathUtils, Quaternion, Vector3 } from 'three'

// The pole selects the side of the bend. Restrict extension and flexion
// by limiting the endpoint distance before solving the triangle.
export function solveChain(origin: Vector3, end: Vector3, pole: Vector3, fallback: Vector3,
  upper: number, lower: number, maxFlex: number, minFlex = 0.055) {
  const axis = end.clone().sub(origin)
  const length = axis.length()
  if (length < 1e-5) axis.set(0, -1, 0)
  else axis.divideScalar(length)
  const reach = (angle: number) => Math.sqrt(upper ** 2 + lower ** 2 + 2 * upper * lower * Math.cos(angle))
  const distance = MathUtils.clamp(length, reach(maxFlex), reach(minFlex))
  const along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance)
  const height = Math.sqrt(Math.max(0, upper ** 2 - along ** 2))
  const bend = pole.clone().sub(origin)
  bend.addScaledVector(axis, -bend.dot(axis))
  if (bend.lengthSq() < 1e-5) bend.copy(fallback).addScaledVector(axis, -fallback.dot(axis))
  if (bend.lengthSq() < 1e-5) {
    bend.set(Math.abs(axis.x) < 0.8 ? 1 : 0, Math.abs(axis.x) < 0.8 ? 0 : 1, 0)
    bend.addScaledVector(axis, -bend.dot(axis))
  }
  return {
    joint: origin.clone().addScaledVector(axis, along).addScaledVector(bend.normalize(), height),
    end: origin.clone().addScaledVector(axis, distance),
  }
}

export function swingToward(rotation: Quaternion, bindDirection: Vector3, desired: Vector3) {
  const current = bindDirection.clone().normalize().applyQuaternion(rotation)
  return new Quaternion().setFromUnitVectors(current, desired.normalize()).multiply(rotation)
}

export function kneePole(hip: Vector3, knee: Vector3, ankle: Vector3, forward: Vector3) {
  const axis = ankle.clone().sub(hip).normalize()
  const bend = knee.clone().sub(hip)
  bend.addScaledVector(axis, -bend.dot(axis))
  const measured = MathUtils.smoothstep(bend.dot(forward), 0.015, 0.075)
  return hip.clone().add(forward.clone().multiplyScalar(0.1).lerp(bend, measured))
}
