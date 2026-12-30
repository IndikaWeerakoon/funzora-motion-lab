import { MathUtils, Quaternion, Vector3 } from 'three'
import { sides } from '../motion/grounding'
import { kneePole, solveChain, swingToward } from '../motion/retargeting/twoBone'
import type { MotionEngine } from '../motion/MotionEngine'
import { rig, type CharacterAdapter } from './rig'

const forward = new Vector3(0, 0, 1)
const up = new Vector3(0, 1, 0)
function legProfile(lion: boolean) {
  const upper = lion ? new Vector3(0.027, -0.327, 0) : new Vector3(...rig.leftShin.offset)
  const lower = lion ? new Vector3(0.018, -0.339, 0) : new Vector3(...rig.leftFoot.offset)
  const rightUpper = upper.clone().setX(-upper.x)
  const rightLower = lower.clone().setX(-lower.x)
  const thighLength = upper.length()
  const shinLength = lower.length()
  return { upper, lower, rightUpper, rightLower, thighLength, shinLength,
    reach: thighLength + shinLength - 0.008, soleHeight: lion ? 0.219 : 0.156,
    standingHeight: lion ? 0.979 : 0.945 }
}

function plant() {
  return { position: new Vector3(), heading: new Quaternion(), weight: 0, locked: false }
}

export class FootPlacement {
  private feet = { left: plant(), right: plant() }
  private profile
  private height: number

  constructor(lion = false) {
    this.profile = legProfile(lion)
    this.height = this.profile.standingHeight
  }

  step(adapter: CharacterAdapter, engine: MotionEngine, x: number, active: boolean, dt: number) {
    const { standingHeight, soleHeight, upper, lower, rightUpper, rightLower, thighLength, shinLength, reach } = this.profile
    const { root, joints, groundContacts } = adapter
    const ground = engine.ground
    ground.advance(dt)
    const airborne = ground.lift > 0
    const crouch = active && !airborne ? ground.crouch : 0
    const height = standingHeight - crouch - ground.landing
    this.height = airborne ? MathUtils.damp(this.height, standingHeight, 30, dt)
      : MathUtils.damp(this.height, height, 18, dt)
    root.position.set(x, this.height + ground.lift, 0)
    root.updateMatrixWorld(true)

    for (const side of sides) {
      const plant = this.feet[side]
      const foot = joints[`${side}Foot`]
      const locked = active && !airborne && ground.feet[side].planted
      if (locked && !plant.locked) {
        foot.getWorldPosition(plant.position).setY(soleHeight)
        const heading = forward.clone().applyQuaternion(foot.getWorldQuaternion(new Quaternion()))
        plant.heading.setFromAxisAngle(up, Math.atan2(heading.x, heading.z))
      }
      plant.locked = locked
      plant.weight = MathUtils.damp(plant.weight, locked ? 1 : 0, locked ? 36 : 43, dt)
    }

    // Lower the pelvis enough for a planted foot to remain within reach.
    let y = root.position.y
    for (const side of sides) {
      const plant = this.feet[side]
      if (!plant.locked || plant.weight < 0.05) continue
      const hip = joints[`${side}Thigh`].getWorldPosition(new Vector3()).sub(root.position)
      const dx = root.position.x + hip.x - plant.position.x
      const dz = root.position.z + hip.z - plant.position.z
      const range = Math.sqrt(Math.max(0.035, reach ** 2 - dx ** 2 - dz ** 2))
      y = Math.min(y, MathUtils.lerp(root.position.y, plant.position.y + range - hip.y, plant.weight))
    }
    root.position.y = y
    root.updateMatrixWorld(true)

    for (const side of sides) {
      const plant = this.feet[side]
      const weight = airborne ? 0 : plant.weight
      if (weight < 0.01) continue
      const thigh = joints[`${side}Thigh`]
      const shin = joints[`${side}Shin`]
      const foot = joints[`${side}Foot`]
      const hip = thigh.getWorldPosition(new Vector3())
      const knee = shin.getWorldPosition(new Vector3())
      const ankle = foot.getWorldPosition(new Vector3())
      const footAngle = foot.getWorldQuaternion(new Quaternion()).slerp(plant.heading, weight)
      const target = ankle.clone().lerp(plant.position, weight)
      const hipsAngle = joints.hips.getWorldQuaternion(new Quaternion())
      const front = forward.clone().applyQuaternion(hipsAngle)
      const pole = kneePole(hip, knee, target, front)
      const chain = solveChain(hip, target, pole, front, thighLength, shinLength, 2.43)
      const thighAngle = swingToward(thigh.getWorldQuaternion(new Quaternion()), side === 'left' ? upper : rightUpper, chain.joint.sub(hip))
      const shinAngle = swingToward(shin.getWorldQuaternion(new Quaternion()), side === 'left' ? lower : rightLower,
        chain.end.sub(shin.position.clone().applyQuaternion(thighAngle).add(hip)))
      thigh.quaternion.copy(hipsAngle.invert().multiply(thighAngle))
      shin.quaternion.copy(thighAngle.clone().invert().multiply(shinAngle))
      foot.quaternion.copy(shinAngle.invert().multiply(footAngle))
    }

    // Resolve penetration after IK. The contact shadow stays on the stage.
    const contact = new Vector3()
    let floor = Infinity
    for (const corner of groundContacts) floor = Math.min(floor, corner.getWorldPosition(contact).y)
    if (floor < 0.003) root.position.y += 0.003 - floor
    for (const side of sides) {
      const plant = this.feet[side]
      if (plant.locked && plant.weight > 0.9) {
        engine.diagnostics.foot(joints[`${side}Foot`].getWorldPosition(contact).distanceTo(plant.position))
      }
    }
  }
}
