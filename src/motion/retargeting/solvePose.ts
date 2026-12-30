import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { bones, rig, type Bone, type RigPose } from '../../characters/rig'
import { joint } from '../../tracking/types'
import { center } from '../mapping/coordinates'
import { kneePole, solveChain } from './twoBone'

const identity = new Quaternion()
const vertical = new Vector3(0, 1, 0)
const forward = new Vector3(0, 0, 1)
const neutralHand = new Vector3(0, -1, 0)
const restDirections = Object.fromEntries(
  bones.map((bone) => [bone, new Vector3(...rig[bone].offset).normalize()]),
) as Record<Bone, Vector3>

export const neutralPose = () =>
  Object.fromEntries(bones.map((bone) => [bone, new Quaternion()])) as RigPose

function direction(from: Vector3 | null, to: Vector3 | null) {
  if (!from || !to) return null
  const delta = to.clone().sub(from)
  return delta.lengthSq() > 0.0001 ? delta.normalize() : null
}

function orientation(x: Vector3 | null, up: Vector3 | null, faceForward?: Vector3 | null) {
  if (!x || (!up && !faceForward)) return null
  const z = faceForward
    ? faceForward.clone().addScaledVector(x, -faceForward.dot(x))
    : new Vector3().crossVectors(x, up!)
  if (z.lengthSq() < 0.01) return null
  z.normalize()
  const y = new Vector3().crossVectors(z, x).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
}

export function solvePose(point: (index: number) => Vector3 | null,
  previous?: RigPose, hold: (bone: Bone) => boolean = () => true, observed?: (bone: Bone) => void) {
  const local = neutralPose()
  const world = neutralPose()

  function write(bone: Bone, target: Quaternion | null) {
    const { parent, limit } = rig[bone]
    const parentWorld = parent ? world[parent] : identity
    if (target) {
      observed?.(bone)
      local[bone].copy(parentWorld).invert().multiply(target).normalize()
      if (bone === 'head') {
        const rotation = new Euler().setFromQuaternion(local.head, 'YXZ')
        rotation.x = MathUtils.clamp(rotation.x, -0.60, 0.60)
        rotation.z = MathUtils.clamp(rotation.z, -0.54, 0.54)
        local.head.setFromEuler(rotation)
      }
      const angle = identity.angleTo(local[bone])
      if (angle > limit) local[bone].copy(identity.clone().slerp(local[bone], limit / angle))
    }
    if (!target && previous && hold(bone)) local[bone].copy(previous[bone])
    world[bone].multiplyQuaternions(parentWorld, local[bone])
  }

  function aim(bone: Bone, rest: Vector3, target: Vector3 | null) {
    if (!target) return write(bone, null)
    const parentWorld = world[rig[bone].parent!]
    const parentDirection = target.applyQuaternion(parentWorld.clone().invert())
    // Move through an outward reference to avoid the sudden twist when
    // a raised arm reaches the direction opposite its bind pose.
    if (bone === 'leftArm' || bone === 'rightArm') {
      const outward = new Vector3(bone === 'leftArm' ? 1 : -1, 0, 0)
      const extend = new Quaternion().setFromUnitVectors(rest, outward)
      const swing = new Quaternion().setFromUnitVectors(outward, parentDirection)
      write(bone, parentWorld.clone().multiply(swing).multiply(extend))
      return
    }
    const swing = new Quaternion().setFromUnitVectors(rest, parentDirection)
    write(bone, parentWorld.clone().multiply(swing))
  }

  const leftHip = point(joint.leftHip)
  const rightHip = point(joint.rightHip)
  const leftShoulder = point(joint.leftShoulder)
  const rightShoulder = point(joint.rightShoulder)
  const hipCenter = center(leftHip, rightHip)
  const shoulderCenter = center(leftShoulder, rightShoulder)
  const spine = direction(hipCenter, shoulderCenter)
  // Keep hip roll independent of chest lean when the legs and hips stay level.
  write('hips', orientation(direction(rightHip, leftHip), new Vector3(0, 1, 0)))
  write('chest', orientation(direction(rightShoulder, leftShoulder), spine))
  const leftEar = point(joint.leftEar)
  const rightEar = point(joint.rightEar)
  const earCenter = center(leftEar, rightEar)
  const eyeCenter = center(point(joint.leftEye), point(joint.rightEye))
  const faceCenter = center(eyeCenter, point(joint.nose)) ?? eyeCenter
  write('head', orientation(direction(rightEar, leftEar), null, direction(earCenter, faceCenter)))

  const floor = Math.min(point(joint.leftHeel)?.y ?? Infinity, point(joint.rightHeel)?.y ?? Infinity)
  for (const side of ['left', 'right'] as const) {
    const shoulder = point(joint[`${side}Shoulder`])
    const elbow = point(joint[`${side}Elbow`])
    const wrist = point(joint[`${side}Wrist`])
    const hip = point(joint[`${side}Hip`])
    const knee = point(joint[`${side}Knee`])
    const ankle = point(joint[`${side}Ankle`])

    const arm = retargetChain(shoulder, elbow, wrist, `${side}Forearm`, `${side}Hand`, 2.53, vertical)
    aim(`${side}Arm`, restDirections[`${side}Forearm`], direction(shoulder, arm?.joint ?? elbow))
    aim(`${side}Forearm`, restDirections[`${side}Hand`], direction(arm?.joint ?? elbow, arm?.end ?? wrist))
    aim(`${side}Hand`, neutralHand, direction(wrist, point(joint[`${side}Index`])))
    const front = forward.clone().applyQuaternion(world.hips)
    const leg = retargetChain(hip, knee, ankle, `${side}Shin`, `${side}Foot`, 2.43, front, true)
    aim(`${side}Thigh`, restDirections[`${side}Shin`], direction(hip, leg?.joint ?? knee))
    aim(`${side}Shin`, restDirections[`${side}Foot`], direction(leg?.joint ?? knee, leg?.end ?? ankle))
    const heel = point(joint[`${side}Heel`])
    const toe = point(joint[`${side}Toe`])
    const heading = direction(heel, toe)
    if (heel && heading) {
      // Suppress toe noise when supporting weight. Follow foot pitch in the air.
      const airborne = MathUtils.smoothstep(heel.y - floor, 0.025, 0.11)
      heading.y *= airborne
      const across = vertical.clone().cross(heading).normalize()
      write(`${side}Foot`, across.lengthSq() ? orientation(across, null, heading.normalize()) : null)
    } else {
      write(`${side}Foot`, null)
    }
  }

  return local
}

function retargetChain(from: Vector3 | null, middle: Vector3 | null, to: Vector3 | null,
  middleBone: Bone, endBone: Bone, limit: number, fallback: Vector3, knee = false) {
  if (!from || !middle || !to) return null
  const sourceLength = from.distanceTo(middle) + middle.distanceTo(to)
  if (sourceLength < 0.06) return null
  const upper = new Vector3(...rig[middleBone].offset).length()
  const lower = new Vector3(...rig[endBone].offset).length()
  const end = from.clone().lerp(to, (upper + lower) / sourceLength)
  // Near full extension, blend toward the character's forward axis before
  // landmark noise can flip the bend backwards.
  const pole = knee ? kneePole(from, middle, end, fallback) : middle
  return solveChain(from, end, pole, fallback, upper, lower, limit)
}
