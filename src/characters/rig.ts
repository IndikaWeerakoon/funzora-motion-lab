import { MathUtils, type Object3D, type Quaternion } from 'three'

type Offset = [number, number, number]

export type Bone =
  | 'hips' | 'chest' | 'head'
  | 'leftArm' | 'leftForearm' | 'leftHand'
  | 'rightArm' | 'rightForearm' | 'rightHand'
  | 'leftThigh' | 'leftShin' | 'leftFoot'
  | 'rightThigh' | 'rightShin' | 'rightFoot'

type BoneSpec = { parent: Bone | null; offset: Offset; limit: number }

const spec = (parent: Bone | null, offset: Offset, degrees: number): BoneSpec =>
  ({ parent, offset, limit: MathUtils.degToRad(degrees) })

// Bind offsets in stage units. Left and right refer to the character's anatomy.
export const rig: Record<Bone, BoneSpec> = {
  hips: spec(null, [0, 0, 0], 165),
  chest: spec('hips', [0, 0.22, 0], 50),
  head: spec('chest', [0, 0.48, 0], 65),
  leftArm: spec('chest', [0.37, 0.34, 0], 175),
  leftForearm: spec('leftArm', [0.11, -0.32, 0], 151),
  leftHand: spec('leftForearm', [0.055, -0.31, 0], 65),
  rightArm: spec('chest', [-0.37, 0.34, 0], 175),
  rightForearm: spec('rightArm', [-0.11, -0.32, 0], 151),
  rightHand: spec('rightForearm', [-0.055, -0.31, 0], 65),
  leftThigh: spec('hips', [0.175, -0.075, 0], 125),
  leftShin: spec('leftThigh', [0.032, -0.36, 0], 146),
  leftFoot: spec('leftShin', [0.015, -0.36, 0], 70),
  rightThigh: spec('hips', [-0.175, -0.075, 0], 125),
  rightShin: spec('rightThigh', [-0.032, -0.36, 0], 146),
  rightFoot: spec('rightShin', [-0.015, -0.36, 0], 70),
}

export const bones = Object.keys(rig) as Bone[]
export type RigPose = Record<Bone, Quaternion>

export type CharacterAdapter = {
  root: Object3D
  joints: Record<Bone, Object3D>
  groundContacts: Object3D[]
}
