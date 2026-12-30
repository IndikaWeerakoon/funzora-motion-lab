import { createContext, useContext, useRef, useState, type ReactNode } from 'react'
import { Shadow } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Euler, Group, MathUtils, Quaternion, Vector3 } from 'three'
import { useLab } from '../store/labStore'
import type { MotionEngine } from '../motion/MotionEngine'
import { bones, rig, type Bone, type CharacterAdapter } from './rig'
import { FootPlacement } from './FootPlacement'
import { neutralPose } from '../motion/retargeting/solvePose'

const AdapterContext = createContext<CharacterAdapter | null>(null)
export type Vec = [number, number, number]

export function useCharacterRig() {
  return useContext(AdapterContext)!
}

export function BoneGroup({ bone, children }: { bone: Bone; children: ReactNode }) {
  const adapter = useCharacterRig()
  return <group name={bone} position={rig[bone].offset} ref={(node) => {
    if (node) adapter.joints[bone] = node
  }}>{children}</group>
}

const solePoints: Vec[] = [
  [-0.11, -0.151, -0.081], [0.11, -0.151, -0.081],
  [-0.11, -0.151, 0.245], [0.11, -0.151, 0.245],
]

export function Sole({ index }: { index: number }) {
  const adapter = useCharacterRig()
  return solePoints.map((position, corner) =>
    <object3D key={corner} position={position} ref={(node) => {
      if (node) adapter.groundContacts[index * 4 + corner] = node
    }} />)
}

export function blinkAmount(time: number) {
  const cycle = time % 10.8
  const distance = Math.min(Math.abs(cycle - 2.9), Math.abs(cycle - 6.8), Math.abs(cycle - 7.13))
  return 1 - MathUtils.smoothstep(distance, 0.012, 0.105)
}

const euler = new Euler()
const rest = new Quaternion()
const hand = new Vector3()
const contact = new Vector3()

function idleAnimation() {
  const pose = neutralPose()
  return (time: number, greet: boolean) => {
    const breath = Math.sin(time * 2.05)
    const sway = Math.sin(time * 1.28)
    const cycle = time % 13
    const wave = greet ? MathUtils.smoothstep(cycle, 0.55, 1.36) * (1 - MathUtils.smoothstep(cycle, 3.1, 3.95)) : 0
    const swing = Math.sin((cycle - 1.4) * 8)
    pose.chest.setFromEuler(euler.set(0.025 * breath, 0.07 * sway, 0.03 * sway + wave * 0.045))
    pose.head.setFromEuler(euler.set(-0.065 - breath * 0.023, -0.044 * sway, 0.05 * Math.sin(time * 1.76) + wave * 0.095))
    pose.rightArm.setFromEuler(euler.set(-0.075 - wave * 0.24, 0, -0.04 - wave * 1.34))
    pose.rightForearm.setFromEuler(euler.set(-0.17, 0, 0.065 - wave * (1.23 + swing * 0.32)))
    pose.rightHand.setFromEuler(euler.set(0, 0, -wave * 0.22 * swing))
    pose.leftArm.setFromEuler(euler.set(-0.025 + 0.065 * sway, 0, 0.045 + breath * 0.025))
    pose.leftForearm.setFromEuler(euler.set(-0.16, 0, -0.045))
    return pose
  }
}

export function AnimatedRig({ engine, children, lion = false }: { lion?: boolean; engine: MotionEngine; children: ReactNode }) {
  const [adapter] = useState<CharacterAdapter>(() => ({
    root: new Group(), joints: {} as CharacterAdapter['joints'], groundContacts: [],
  }))
  const shadows = useRef<Group[]>([])
  const [idle] = useState(idleAnimation)
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const x = useRef(0)
  const [initialFeet] = useState(() => new FootPlacement(lion))
  const feet = useRef(initialFeet)
  const trackMix = useRef(0)
  const [rigOutput] = useState(neutralPose)
  const [framePose] = useState(neutralPose)
  const idleTime = useRef(0)
  const generation = useRef(engine.generation)

  useFrame(({ clock }, delta) => {
    const now = performance.now()
    const dt = Math.min(delta, 0.08)
    const tracking = engine.isCurrent(now)
    const { smoothing, camera, mirrored } = useLab.getState()
    engine.face.update(now, dt, mirrored, still ? 0 : blinkAmount(clock.elapsedTime))
    const { joints } = adapter
    if (bones.some((bone) => !joints[bone])) return
    if (generation.current !== engine.generation) {
      generation.current = engine.generation
      idleTime.current = 0
      feet.current = new FootPlacement(lion)
    }
    if (!tracking) idleTime.current += dt
    const idlePose = idle(idleTime.current, camera === 'off')
    trackMix.current = MathUtils.damp(trackMix.current, tracking ? 1 : 0, tracking ? 15 : 7, dt)
    const blend = 1 - Math.exp(-(tracking ? 33 - smoothing * 17 : 8) * dt)
    for (const bone of bones) {
      const output = rigOutput[bone]
      const target = framePose[bone].copy(still ? rest : idlePose[bone]).slerp(engine.target[bone], trackMix.current)
      const angle = output.angleTo(target)
      if (angle > 0.009) {
        const rate = bone === 'head' || bone === 'hips' ? 5.5 : 11
        output.rotateTowards(target, Math.min(rate * dt, (angle - 0.008) * blend))
      }
      joints[bone].quaternion.copy(output)
    }

    // Raise the shoulder girdle with the upper arm, leaving room for the mascot's cheeks.
    for (const side of ['left', 'right'] as const) {
      const arm = joints[`${side}Arm`]
      const elbow = joints[`${side}Forearm`]
      const reach = hand.copy(elbow.position).normalize().applyQuaternion(arm.quaternion)
      const overhead = MathUtils.smoothstep(reach.y, -0.15, 0.96)
      const sign = side === 'left' ? 1 : -1
      if (lion) {
        arm.position.set(sign * (0.339 + 0.049 * overhead), 0.333, 0.012 + 0.118 * overhead)
        continue
      }
      arm.position.set(sign * (0.357 + 0.096 * overhead), 0.34 + 0.056 * overhead, 0.055 * overhead)
    }

    joints.chest.position.y = (lion ? 0.207 : rig.chest.offset[1]) + (tracking || still ? 0 : 0.009 * Math.sin(idleTime.current * 2.05))
    x.current = MathUtils.lerp(x.current, tracking ? engine.lateral : 0, blend)
    feet.current.step(adapter, engine, x.current, tracking, dt)
    for (const [index, side] of (['left', 'right'] as const).entries()) {
      const position = joints[`${side}Foot`].getWorldPosition(contact)
      const shadow = shadows.current[index]
      const contactWeight = 1 - MathUtils.smoothstep(position.y, 0.16, 0.47)
      shadow.position.set(position.x, 0.012, position.z + 0.06)
      shadow.scale.setScalar(contactWeight)
    }
    engine.renderFrame(now)
  }, -1)

  return <AdapterContext.Provider value={adapter}>
    <group ref={(node) => { if (node) adapter.root = node }} position={[0, 0.95, 0]}>
      {children}
    </group>
    {[0, 1].map((index) =>
      <group key={index} ref={(node) => { if (node) shadows.current[index] = node }}>
        <Shadow scale={[0.68, 0.73, 1]} color="#542779" opacity={0.47} />
      </group>)}
  </AdapterContext.Provider>
}
