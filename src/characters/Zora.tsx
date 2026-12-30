import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import {
  BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, Group, MathUtils,
  Mesh, Quaternion, SRGBColorSpace, TubeGeometry, Vector3,
} from 'three'
import type { MotionEngine } from '../motion/MotionEngine'
import { setZoraExpression } from './zoraExpressions'
import { JointSkin } from './JointSkin'
import { AnimatedRig, BoneGroup, Sole, useCharacterRig, type Vec } from './AnimatedRig'
import { ears, elbow, foot, forearm, forelock, head, knee, makeLid, paw, shin, shirt, shorts, trouserLeg } from './zoraGeometry'
import { rig } from './rig'

const fur = '#ff9b21'
const cocoa = '#542014'
const purple = '#672098'
const white = '#fff7f4'
const colors = ['#fb3574', '#ffd43c', '#19c9de', '#6920ab']
const sides = ['left', 'right'] as const
const down = new Vector3(0, -1, 0)
const alignLimb = (end: Vec) => new Quaternion().setFromUnitVectors(down, new Vector3(...end).normalize())
const locks = [-0.18, -0.115, -0.048, 0.073, 0.16].map((bend) => forelock(bend, 0.205 - Math.abs(bend) * 0.53))
const lids = [makeLid(-1), makeLid(1)]

function Surface({ geometry, meshRef }: { geometry: BufferGeometry; meshRef?: React.Ref<Mesh> }) {
  const atlas = useTexture(`${import.meta.env.BASE_URL}characters/zora.png`)
  atlas.colorSpace = SRGBColorSpace
  return <mesh args={[geometry]} ref={meshRef} castShadow>
    <meshStandardMaterial map={atlas} roughness={0.94} emissiveMap={atlas} emissive="white" emissiveIntensity={0.25} />
  </mesh>
}

function Oval({ at, size, color = fur }: { at: Vec; size: Vec | number; color?: string }) {
  return <mesh position={at} scale={size} castShadow receiveShadow>
    <sphereGeometry args={[1, 24, 18]} />
    <meshStandardMaterial color={color} roughness={0.86} />
  </mesh>
}

function ZoraHead({ engine }: { engine: MotionEngine }) {
  const faceMesh = useRef<Mesh>(null)
  const fringe = useRef<Group>(null)
  const eyelids = useRef<Mesh[]>([])
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useFrame(({ clock }) => {
    const face = engine.face.current
    const weights = faceMesh.current?.morphTargetInfluences
    if (weights) setZoraExpression(weights, face)
    for (const [index, lid] of eyelids.current.entries()) {
      const blink = index === 0 ? face.blinkRight : face.blinkLeft
      lid.visible = blink > 0.038
      if (lid.morphTargetInfluences) lid.morphTargetInfluences[0] = blink
    }
    if (!still && fringe.current) fringe.current.rotation.z = Math.sin(clock.elapsedTime * 3.2) * 0.055
  })
  return <group rotation={[-0.065, 0, 0]}>
    <Surface geometry={head} meshRef={faceMesh} />
    {ears.map((ear, i) => <group key={i} position={[i ? 0.331 : -0.331, 0.57, -0.073]} rotation={[0, i ? 0.18 : -0.18, 0]}>
      <Surface geometry={ear} />
    </group>)}
    {lids.map((lid, i) => <mesh key={i} args={[lid]} ref={(node) => { if (node) eyelids.current[i] = node }} visible={false}>
      <meshBasicMaterial vertexColors />
    </mesh>)}
    <group ref={fringe} position={[0, 0.703, 0]}>
      {locks.map((geometry, i) => <mesh key={i} geometry={geometry} position={[0, 0, i % 2 * 0.033]} castShadow>
        <meshStandardMaterial color={i % 2 ? '#ffad29' : '#f78b12'} roughness={0.86} />
      </mesh>)}
    </group>
  </group>
}

function Limb({ end, children }: { end: Vec; children: ReactNode }) {
  const rotation = useMemo(() => alignLimb(end), [end])
  return <group quaternion={rotation}>{children}</group>
}

function Band({ y, length, radius, bottom = radius, color = fur }: {
  y: number; length: number; radius: number; bottom?: number; color?: string
}) {
  return <mesh position={[0, -y - length / 2, 0]} castShadow receiveShadow>
    <cylinderGeometry args={[radius, bottom, length, 32]} />
    <meshStandardMaterial color={color} roughness={0.88} />
  </mesh>
}

function Arm({ side }: { side: typeof sides[number] }) {
  const { joints } = useCharacterRig()
  const axis = useMemo(() => alignLimb(rig[`${side}Forearm`].offset), [side])
  return <BoneGroup bone={`${side}Arm`}>
    <Limb end={rig[`${side}Forearm`].offset}>
      <Oval at={[0, -0.025, 0]} size={[0.132, 0.128, 0.132]} color={white} />
      <Band y={0.02} length={0.17} radius={0.132} bottom={0.129} color={white} />
      {colors.map((color, i) => <Band key={color} color={color} y={0.188 + i * 0.015} length={0.015} radius={0.135} />)}
      <Band y={0.243} length={0.102} radius={0.105} bottom={0.098} />
      <Band y={0.283} length={0.03} radius={0.107} color={cocoa} />
      <JointSkin geometry={elbow} at={[0, -0.339, 0]} axis={axis} width={0.068}
        child={() => joints[`${side}Forearm`]} />
    </Limb>
    <BoneGroup bone={`${side}Forearm`}>
      <Limb end={rig[`${side}Hand`].offset}>
        <group scale-x={side === 'right' ? 1 : -1}><Surface geometry={forearm} /></group>
      </Limb>
      <BoneGroup bone={`${side}Hand`}>
        <group scale-x={side === 'right' ? 1 : -1}><Surface geometry={paw} /></group>
      </BoneGroup>
    </BoneGroup>
  </BoneGroup>
}

function Leg({ side, index }: { side: typeof sides[number]; index: number }) {
  const { joints } = useCharacterRig()
  const axis = useMemo(() => alignLimb(rig[`${side}Shin`].offset), [side])
  return <BoneGroup bone={`${side}Thigh`}>
    <Limb end={rig[`${side}Shin`].offset}>
      <group scale-x={side === 'right' ? 1 : -1}><Surface geometry={trouserLeg} /></group>
      <JointSkin geometry={knee} at={[0, -0.361, 0]} axis={axis} width={0.099}
        child={() => joints[`${side}Shin`]} />
    </Limb>
    <BoneGroup bone={`${side}Shin`}>
      <Limb end={rig[`${side}Foot`].offset}>
        <group scale-x={side === 'right' ? 1 : -1}><Surface geometry={shin} /></group>
      </Limb>
      <BoneGroup bone={`${side}Foot`}>
        <group position={[0, 0, 0.084]} scale-x={index === 0 ? -1 : 1}><Surface geometry={foot} /></group>
        <Sole index={index} />
      </BoneGroup>
    </BoneGroup>
  </BoneGroup>
}

function Tail({ engine }: { engine: MotionEngine }) {
  const group = useRef<Group>(null)
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const end = useRef<Group>(null)
  const tubeRef = useRef<Mesh>(null)
  const follow = useRef({ lateral: 0, lift: 0, bend: 0, yaw: 0 })
  const tail = useMemo(() => {
    const path = new CatmullRomCurve3([
      new Vector3(0, 0, 0), new Vector3(-0.27, -0.21, -0.14), new Vector3(-0.58, -0.15, -0.2),
      new Vector3(-0.73, 0.1, -0.19), new Vector3(-0.66, 0.32, -0.13),
    ])
    const tube = new TubeGeometry(path, 72, 0.09, 18, false)
    const { uv } = tube.attributes
    const tints: number[] = []
    const curve = tube.attributes.position.clone()
    const vertex = new Vector3()
    const pivot = path.getPointAt(0.33)
    const axis = new Vector3(0, 0, 1)
    for (let i = 0; i < uv.count; i++) {
      const t = uv.getX(i)
      const stripe = t > 0.9 || Math.sin(t * Math.PI * 8 - 2.5) > 0.44
      vertex.fromBufferAttribute(tube.attributes.position, i)
      // The tail base stays attached. The tip curls after each change in direction.
      vertex.sub(pivot).applyAxisAngle(axis, -0.53 * MathUtils.smoothstep(t, 0.33, 1)).add(pivot)
      curve.setXYZ(i, vertex.x, vertex.y, vertex.z)
      const tint = new Color(stripe ? cocoa : fur)
      tints.push(tint.r, tint.g, tint.b)
    }
    tube.morphAttributes.position = [curve]
    tube.setAttribute('color', new Float32BufferAttribute(tints, 3))
    const tip = path.getPointAt(1)
    const curled = tip.clone().sub(pivot).applyAxisAngle(axis, -0.53).add(pivot)
    return { tube, tip, curled }
  }, [])
  useFrame(({ clock }, delta) => {
    if (!group.current || still) return
    const t = clock.elapsedTime
    const rotation = group.current.rotation
    const active = engine.isCurrent(performance.now())
    const lift = active ? engine.lift : 0
    const lateral = active ? engine.lateral : 0
    const motion = follow.current
    const dt = Math.min(delta, 0.08)
    const sideSpeed = (lateral - motion.lateral) / Math.max(dt, 0.008)
    const liftSpeed = (lift - motion.lift) / Math.max(dt, 0.008)
    motion.lateral = lateral
    motion.lift = lift
    motion.bend = MathUtils.damp(motion.bend, MathUtils.clamp(-liftSpeed * 0.17, -0.37, 0.26), 6, dt)
    motion.yaw = MathUtils.damp(motion.yaw, MathUtils.clamp(-sideSpeed * 0.21, -0.42, 0.42), 5, dt)
    const curl = active ? 0.42 - motion.bend * 0.78 : 0.5 + 0.4 * Math.sin(t * 2.5 - 1.1)
    if (tubeRef.current?.morphTargetInfluences) tubeRef.current.morphTargetInfluences[0] = curl
    end.current?.position.lerpVectors(tail.tip, tail.curled, curl)
    rotation.z = MathUtils.damp(rotation.z, motion.bend + Math.sin(t * 2.5) * (active ? 0.032 : 0.17), 6, delta)
    rotation.y = MathUtils.damp(rotation.y, motion.yaw - 0.25 + Math.sin(t * 1.5) * (active ? 0.035 : 0.25), 4, delta)
  })
  return <group ref={group} position={[0, 0.026, -0.176]}>
    <mesh args={[tail.tube]} ref={tubeRef} castShadow><meshStandardMaterial vertexColors roughness={0.92} /></mesh>
    <group ref={end} position={tail.tip.clone()}><Oval at={[0, 0, 0]} color={cocoa} size={0.09} /></group>
  </group>
}

export function Zora({ engine }: { engine: MotionEngine }) {
  return <AnimatedRig engine={engine}>
    <BoneGroup bone="hips">
      <Tail engine={engine} />
      <Surface geometry={shorts} />
      <Oval at={[0, 0.092, 0]} size={[0.292, 0.158, 0.214]} color={purple} />
      <BoneGroup bone="chest">
        <Surface geometry={shirt} />
        {[-1, 1].map((sign) => <Oval key={sign} at={[sign * 0.307, 0.335, 0]} size={[0.135, 0.118, 0.132]} color={white} />)}
        <Oval at={[0, 0.461, 0]} size={[0.143, 0.155, 0.14]} />
        <BoneGroup bone="head"><ZoraHead engine={engine} /></BoneGroup>
        {sides.map((side) => <Arm side={side} key={side} />)}
      </BoneGroup>
      {sides.map((side, index) => <Leg side={side} index={index} key={side} />)}
    </BoneGroup>
  </AnimatedRig>
}
