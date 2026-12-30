import type { Vector3 } from 'three'
import { joint } from '../tracking/types'

export const gestureLabels = { clap: 'Magic clap!', wave: 'Hello there!', jump: 'Big jump!', squat: 'Nice squat!', hands: 'Hands up!' }
export type Gesture = keyof typeof gestureLabels

export class GestureRecognizer {
  private lastEvent = -Infinity
  private handsApart = false
  private wasRaised = false
  private wasJumping = false
  private wasSquatting = false
  private waveSide: 'left' | 'right' | null = null
  private waveDirection = 0
  private waveTurns = 0
  private lastTurn = -Infinity

  update(point: (index: number) => Vector3 | null, lift: number, time: number): Gesture | null {
    const leftWrist = point(joint.leftWrist)
    const rightWrist = point(joint.rightWrist)
    const leftShoulder = point(joint.leftShoulder)
    const rightShoulder = point(joint.rightShoulder)
    if (!leftShoulder || !rightShoulder) return null
    const width = leftShoulder.distanceTo(rightShoulder)
    if (width < 0.09) return null

    let clap = false
    if (leftWrist && rightWrist) {
      const gap = leftWrist.distanceTo(rightWrist) / width
      const handsInFront = (leftWrist.z + rightWrist.z - leftShoulder.z - rightShoulder.z) / 2 > width * 0.18
      const higherHip = Math.max(point(joint.leftHip)?.y ?? -1, point(joint.rightHip)?.y ?? -1)
      if (gap > 0.72) this.handsApart = true
      if (gap < 0.38) {
        clap = this.handsApart && handsInFront && Math.min(leftWrist.y, rightWrist.y) > higherHip
        this.handsApart = false
      }
    } else {
      this.handsApart = false
    }

    const raised = !!(leftWrist && rightWrist &&
      leftWrist.y > leftShoulder.y + width * 0.45 && rightWrist.y > rightShoulder.y + width * 0.45)
    const jumping = lift > 0.17
    const kneeBend = (side: 'left' | 'right') => {
      const hip = point(joint[`${side}Hip`])
      const knee = point(joint[`${side}Knee`])
      const ankle = point(joint[`${side}Ankle`])
      if (!hip || !knee || !ankle) return false
      return hip.clone().sub(knee).angleTo(ankle.clone().sub(knee)) < 2.15
    }
    const squatting = !jumping && kneeBend('left') && kneeBend('right')
    const waving = this.wave(point, width, time)
    const event = clap ? 'clap' : jumping && !this.wasJumping ? 'jump'
      : squatting && !this.wasSquatting ? 'squat' : raised && !this.wasRaised ? 'hands' : waving ? 'wave' : null
    this.wasRaised = raised
    this.wasJumping = jumping
    this.wasSquatting = squatting
    if (!event || time - this.lastEvent < (event === 'clap' ? 270 : 850)) return null
    this.lastEvent = time
    return event
  }

  private wave(point: (index: number) => Vector3 | null, width: number, time: number) {
    for (const side of ['left', 'right'] as const) {
      const wrist = point(joint[`${side}Wrist`])
      const elbow = point(joint[`${side}Elbow`])
      if (!wrist || !elbow || wrist.y - elbow.y < width * 0.35) continue
      if (side !== this.waveSide || time - this.lastTurn > 800) {
        this.waveDirection = 0
        this.waveTurns = 0
      }
      this.waveSide = side
      const offset = (wrist.x - elbow.x) / width
      const sign = offset > 0.15 ? 1 : offset < -0.15 ? -1 : 0
      if (sign && sign !== this.waveDirection) {
        if (this.waveDirection) this.waveTurns++
        this.waveDirection = sign
        this.lastTurn = time
      }
      if (this.waveTurns >= 2) {
        this.waveTurns = 0
        return true
      }
      return false
    }
    this.waveSide = null
    return false
  }
}
