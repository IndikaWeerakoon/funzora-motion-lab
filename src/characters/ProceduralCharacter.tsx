import { useRef } from 'react'
import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Group, Mesh, Quaternion, Vector3 } from 'three'
import type { MotionEngine } from '../motion/MotionEngine'
import { rig } from './rig'
import { BopFace } from './BopFace'
import { AnimatedRig, BoneGroup, Sole } from './AnimatedRig'

type Vec = [number, number, number]
const grape = '#7849e8'
const deep = '#4a299a'
const lilac = '#b59bfb'
const ice = '#f2ecff'
const azure = '#6bdedc'
const candy = '#ff92c0'
const sunshine = '#ffd061'
const visor = '#2e195a'

function Ball({ at = [0, 0, 0], size, color, emissive = false }: {
  at?: Vec; size: number | Vec; color: string; emissive?: boolean
}) {
  return <mesh position={at} scale={size} castShadow receiveShadow>
    <sphereGeometry args={[1, 32, 20]} />
    <meshStandardMaterial color={color} roughness={0.32} metalness={0.06}
      emissive={emissive ? color : '#000000'} emissiveIntensity={0.35} />
  </mesh>
}

function Shell({ at = [0, 0, 0], size, color, radius = 0.07, emissive = false }: {
  at?: Vec; size: Vec; color: string; radius?: number; emissive?: boolean
}) {
  return <RoundedBox args={size} position={at} radius={radius} smoothness={4} castShadow receiveShadow>
    <meshStandardMaterial color={color} roughness={0.32} metalness={0.05}
      emissive={emissive ? color : '#000000'} emissiveIntensity={0.28} />
  </RoundedBox>
}

function Segment({ end, width, color }: { end: Vec; width: number; color: string }) {
  const direction = new Vector3(...end)
  const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), direction.clone().normalize())
  return <group position={direction.clone().multiplyScalar(0.51)} quaternion={rotation}>
    <Shell size={[width, direction.length() * 0.91, width]} color={color} radius={width * 0.42} />
  </group>
}

function Badge() {
  return <group position={[0, 0.23, 0.243]}>
    <Ball size={[0.144, 0.144, 0.024]} color={deep} />
    <Ball at={[0, 0, 0.02]} size={[0.118, 0.118, 0.018]} color={grape} />
    <mesh position={[0, 0, 0.042]} rotation={[0, 0, Math.PI / 4]}>
      <octahedronGeometry args={[0.076]} />
      <meshStandardMaterial color={sunshine} emissive={sunshine} emissiveIntensity={0.25} roughness={0.28} />
    </mesh>
  </group>
}

export function Bop({ engine }: { engine: MotionEngine }) {
  return <AnimatedRig engine={engine}>
    <BoneGroup bone="hips">
      <Shell at={[0, 0.036, 0]} size={[0.54, 0.27, 0.34]} color={deep} radius={0.12} />
      <Shell at={[0, 0.117, 0.027]} size={[0.55, 0.143, 0.345]} color={grape} radius={0.06} />
      <Shell at={[0, 0.095, 0.204]} size={[0.145, 0.095, 0.038]} color={sunshine} radius={0.03} />
      <BoneGroup bone="chest">
        <Shell at={[0, 0.183, -0.025]} size={[0.72, 0.51, 0.44]} color={grape} radius={0.20} />
        <Shell at={[0, 0.208, 0.171]} size={[0.53, 0.37, 0.153]} color={ice} radius={0.14} />
        <Badge />
        <Shell at={[0, 0.417, 0]} size={[0.32, 0.09, 0.28]} color={lilac} radius={0.04} />
        <Ball at={[0, 0.46, 0]} size={[0.115, 0.085, 0.11]} color={deep} />
        <BoneGroup bone="head">
          <Shell at={[0, 0.256, -0.012]} size={[0.814, 0.58, 0.59]} color={grape} radius={0.245} />
          <Shell at={[0, 0.258, 0.229]} size={[0.684, 0.45, 0.202]} color={lilac} radius={0.16} />
          <Shell at={[0, 0.255, 0.307]} size={[0.61, 0.368, 0.095]} color={visor} radius={0.135} />
          <BopFace engine={engine} />
          <Ball at={[-0.214, 0.205, 0.347]} size={[0.038, 0.018, 0.007]} color={candy} emissive />
          <Ball at={[0.214, 0.205, 0.347]} size={[0.038, 0.018, 0.007]} color={candy} emissive />
          {([-1, 1] as const).map((side) => <group key={side} position={[side * 0.401, 0.26, -0.02]}>
            <Ball size={[0.095, 0.122, 0.11]} color={deep} />
            <Ball at={[side * 0.053, 0, 0.012]} size={[0.054, 0.089, 0.08]} color={side === 1 ? sunshine : candy} />
          </group>)}
          <mesh position={[0.025, 0.581, -0.033]} rotation={[0, 0, -0.22]} castShadow>
            <cylinderGeometry args={[0.022, 0.027, 0.17, 16]} />
            <meshStandardMaterial color={lilac} roughness={0.3} />
          </mesh>
          <Ball at={[0.045, 0.672, -0.033]} size={0.063} color={sunshine} emissive />
        </BoneGroup>
        {(['left', 'right'] as const).map((side) => (
          <BoneGroup key={side} bone={`${side}Arm`}>
            <Ball size={[0.154, 0.147, 0.145]} color={side === 'left' ? candy : sunshine} />
            <Segment end={rig[`${side}Forearm`].offset} width={0.188} color={grape} />
            <BoneGroup bone={`${side}Forearm`}>
              <Ball size={0.098} color={deep} />
              <Segment end={rig[`${side}Hand`].offset} width={0.19} color={ice} />
              <Shell at={[0.018, -0.247, 0]} size={[0.178, 0.078, 0.175]} color={azure} radius={0.035} />
              <BoneGroup bone={`${side}Hand`}>
                <Shell at={[0, -0.053, 0.009]} size={[0.155, 0.169, 0.112]} color={grape} radius={0.052} />
                <Ball at={[side === 'left' ? -0.068 : 0.068, -0.035, 0.025]} size={[0.039, 0.059, 0.035]} color={lilac} />
              </BoneGroup>
            </BoneGroup>
          </BoneGroup>
        ))}
      </BoneGroup>
      {(['left', 'right'] as const).map((side, index) => (
        <BoneGroup key={side} bone={`${side}Thigh`}>
          <Ball size={0.112} color={deep} />
          <Segment end={rig[`${side}Shin`].offset} width={0.225} color={grape} />
          <BoneGroup bone={`${side}Shin`}>
            <Ball size={0.111} color={deep} />
            <Ball at={[0, 0, 0.094]} size={[0.085, 0.085, 0.026]} color={side === 'left' ? sunshine : candy} />
            <Segment end={rig[`${side}Foot`].offset} width={0.215} color={lilac} />
            <BoneGroup bone={`${side}Foot`}>
              <Shell at={[0, -0.038, 0.081]} size={[0.278, 0.213, 0.384]} color={ice} radius={0.077} />
              <Shell at={[0, -0.121, 0.083]} size={[0.292, 0.063, 0.397]} color={azure} radius={0.03} />
              <Shell at={[0, 0.035, 0.111]} size={[0.174, 0.068, 0.105]} color={grape} radius={0.03} />
              <Sole index={index} />
            </BoneGroup>
          </BoneGroup>
        </BoneGroup>
      ))}
    </BoneGroup>
  </AnimatedRig>
}

export function StageDecor() {
  const props = useRef<Group>(null)
  const ring = useRef<Mesh>(null)
  const reducedMotion = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useFrame(({ clock }) => {
    if (reducedMotion.current) return
    const time = clock.elapsedTime
    props.current?.children.forEach((child, index) => {
      child.position.y = (index === 0 ? 1.52 : 1.29) + Math.sin(time * 1.4 + index * 2) * 0.12
      child.rotation.y = time * (index === 0 ? 0.52 : -0.4)
    })
    if (ring.current) ring.current.rotation.z = time * 0.2
  })

  return <>
    <mesh position={[0, -0.108, 0]} receiveShadow>
      <cylinderGeometry args={[1.63, 1.68, 0.21, 100]} />
      <meshStandardMaterial color="#a78cf0" roughness={0.57} metalness={0.08} />
    </mesh>
    <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[1.63, 100]} />
      <meshStandardMaterial color="#c5b3fa" roughness={0.55} />
    </mesh>
    <mesh position={[0, 0.009, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[1.48, 1.497, 96]} />
      <meshBasicMaterial color="#f6ecff" transparent opacity={0.9} />
    </mesh>
    <mesh ref={ring} position={[0, -0.023, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <torusGeometry args={[1.627, 0.019, 8, 100]} />
      <meshBasicMaterial color="#e6d8ff" />
    </mesh>
    <mesh position={[0, -0.225, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[200, 200]} />
      <shadowMaterial transparent opacity={0.19} />
    </mesh>
    <group ref={props}>
      <mesh position={[-1.52, 1.52, -0.55]} rotation={[0.2, 0, 0.18]}>
        <torusGeometry args={[0.146, 0.047, 20, 44]} />
        <meshStandardMaterial color={sunshine} roughness={0.28} />
      </mesh>
      <mesh position={[1.52, 1.29, -0.53]} rotation={[0.2, 0.3, 0.36]}>
        <octahedronGeometry args={[0.168]} />
        <meshStandardMaterial color={candy} roughness={0.25} metalness={0.12} />
      </mesh>
    </group>
  </>
}
