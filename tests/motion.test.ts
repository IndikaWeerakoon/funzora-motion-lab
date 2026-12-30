import { describe, expect, it } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import { bones, rig, type Bone, type RigPose } from '../src/characters/rig'
import { GestureRecognizer } from '../src/gestures/recognizer'
import { Calibration, measureBody } from '../src/motion/calibration/calibration'
import { OneEuro } from '../src/motion/filters/OneEuro'
import { readWorldJoint } from '../src/motion/mapping/coordinates'
import { solvePose } from '../src/motion/retargeting/solvePose'
import { joint, type Landmark } from '../src/tracking/types'

function pose() {
  const points: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 }))
  const set = (index: number, x: number, y: number, z = 0, visibility = 1) => {
    points[index] = { x, y, z, visibility }
  }
  set(joint.leftShoulder, 0.20, -0.40)
  set(joint.rightShoulder, -0.20, -0.40)
  set(joint.leftHip, 0.15, 0)
  set(joint.rightHip, -0.15, 0)
  set(joint.leftElbow, 0.25, -0.61)
  set(joint.leftWrist, 0.28, -0.81)
  set(joint.rightElbow, -0.25, -0.19)
  set(joint.rightWrist, -0.28, 0.01)
  return { points, set }
}

function boneDirection(local: RigPose, bone: Bone, end: Bone): Vector3 {
  const worldRotation = (name: Bone): Quaternion => {
    const parent = rig[name].parent
    return parent ? worldRotation(parent).multiply(local[name]) : local[name].clone()
  }
  return new Vector3(...rig[end].offset).normalize().applyQuaternion(worldRotation(bone))
}

describe('motion retargeting', () => {
  it.each([false, true])('raises the matching arm through the parent-relative chain (mirrored: %s)', (mirrored) => {
    const { points } = pose()
    const local = solvePose((index) => readWorldJoint(points, index, mirrored))
    const raised = mirrored ? 'right' : 'left'
    const lowered = mirrored ? 'left' : 'right'
    expect(boneDirection(local, `${raised}Arm`, `${raised}Forearm`).y).toBeGreaterThan(0.9)
    expect(boneDirection(local, `${raised}Forearm`, `${raised}Hand`).y).toBeGreaterThan(0.9)
    expect(boneDirection(local, `${lowered}Arm`, `${lowered}Forearm`).y).toBeLessThan(-0.9)
  })

  it('keeps shoulder twist stable as the arm passes directly overhead', () => {
    const { points, set } = pose()
    const read = (index: number) => readWorldJoint(points, index, false)
    set(joint.leftElbow, 0.09, -0.72, -0.002)
    const before = solvePose(read)
    set(joint.leftElbow, 0.09, -0.72, 0.002)
    const after = solvePose(read)
    expect(before.leftArm.angleTo(after.leftArm)).toBeLessThan(0.2)
    expect(boneDirection(after, 'leftArm', 'leftForearm').y).toBeGreaterThan(0.88)
  })

  it('levels the planted foot and preserves the pitch of a lifted foot', () => {
    const { points, set } = pose()
    set(joint.leftHeel, 0.16, 0.82, 0)
    set(joint.leftToe, 0.16, 0.89, -0.17)
    set(joint.rightHeel, -0.16, 0.6, 0)
    set(joint.rightToe, -0.16, 0.65, -0.17)
    const local = solvePose((index) => readWorldJoint(points, index, false))
    const forward = new Vector3(0, 0, 1)
    expect(forward.clone().applyQuaternion(local.leftFoot).y).toBeCloseTo(0, 5)
    expect(forward.clone().applyQuaternion(local.rightFoot).y).toBeLessThan(-0.2)
  })

  it('keeps the head level looking forward and follows a tilted head', () => {
    const { points, set } = pose()
    set(joint.rightEar, -0.07, -0.54)
    set(joint.leftEar, 0.07, -0.54)
    set(joint.rightEye, -0.027, -0.553, -0.06)
    set(joint.leftEye, 0.027, -0.553, -0.06)
    set(joint.nose, 0, -0.54, -0.087)
    const read = (index: number) => readWorldJoint(points, index, false)
    expect(new Quaternion().angleTo(solvePose(read).head)).toBeLessThan(0.15)
    set(joint.leftEar, 0.07, -0.59)
    const tilted = new Vector3(1, 0, 0).applyQuaternion(solvePose(read).head)
    expect(tilted.y).toBeGreaterThan(0.25)
  })

  it('ignores low-visibility limbs and keeps finite, constrained rotations', () => {
    const { points, set } = pose()
    set(joint.leftElbow, 1000, -900, 0, 0.24)
    const local = solvePose((index) => readWorldJoint(points, index, false))
    expect(local.leftArm.angleTo(new Quaternion())).toBe(0)
    for (const bone of bones) {
      expect(local[bone].toArray().every(Number.isFinite)).toBe(true)
      expect(local[bone].angleTo(new Quaternion())).toBeLessThanOrEqual(rig[bone].limit + 1e-8)
    }
  })
})

describe('motion conditioning', () => {
  it('calibrates from recent body samples and accepts feet that come into view later', () => {
    const { points, set } = pose()
    set(joint.leftShoulder, 0.6, 0.25)
    set(joint.rightShoulder, 0.4, 0.25)
    set(joint.leftHip, 0.58, 0.49)
    set(joint.rightHip, 0.42, 0.49)
    const calibration = new Calibration()
    const measurement = measureBody(points)!
    for (let i = 0; i < 9; i++) expect(calibration.update(measurement)).toBeNull()
    calibration.clearPending()
    expect(calibration.update(measurement)).toBeNull()
    for (let i = 0; i < 9; i++) calibration.update(measurement)
    expect(calibration.neutral?.torso).toBeCloseTo(0.24)
    expect(calibration.neutral?.floor).toBeNull()
    set(joint.leftAnkle, 0.57, 0.92)
    expect(calibration.update(measureBody(points)!)?.floor).toBe(0.92)
  })

  it('dampens movement and reinitializes after a tracking gap', () => {
    const filter = new OneEuro()
    filter.update(new Vector3(), 0, 0.75)
    const next = filter.update(new Vector3(1, 0, 0), 32, 0.75).x
    expect(next).toBeGreaterThan(0)
    expect(next).toBeLessThan(1)
    expect(filter.update(new Vector3(-1, 0, 0), 500, 0.75).x).toBe(-1)
  })
})

describe('gesture recognition', () => {
  it('requires a previously open pair of hands for a clap, then fires once', () => {
    const { points, set } = pose()
    const gesture = new GestureRecognizer()
    const read = (index: number) => readWorldJoint(points, index, false)
    set(joint.leftWrist, 0.015, -0.34, -0.25)
    set(joint.rightWrist, -0.015, -0.34, -0.25)
    expect(gesture.update(read, 0, 0)).toBeNull()
    set(joint.leftWrist, 0.32, -0.34, -0.25)
    expect(gesture.update(read, 0, 20)).toBeNull()
    set(joint.leftWrist, 0.015, -0.34, -0.25)
    expect(gesture.update(read, 0, 40)).toBe('clap')
    expect(gesture.update(read, 0, 410)).toBeNull()
  })
})
