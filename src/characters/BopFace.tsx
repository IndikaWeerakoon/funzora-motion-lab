import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh } from 'three'
import type { MotionEngine } from '../motion/MotionEngine'

const segments = 32

function makeMouth() {
  const geometry = new BufferGeometry()
  const indices: number[] = []
  for (let i = 0; i < segments; i++) {
    const a = i * 2
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array((segments + 1) * 6), 3))
  geometry.setIndex(indices)
  return geometry
}

export function BopFace({ engine }: { engine: MotionEngine }) {
  const eyes = useRef<Group[]>([])
  const brows = useRef<Mesh[]>([])
  const mouth = useMemo(makeMouth, [])
  useFrame(() => {
    const face = engine.face.current
    const { jaw, smile, frown, round } = face
    for (const [i, eye] of eyes.current.entries()) {
      const blink = i === 0 ? face.blinkRight : face.blinkLeft
      const brow = i === 0 ? face.browRight : face.browLeft
      eye.scale.y = (1 - 0.93 * blink) * (0.95 - 0.13 * smile + brow * 0.1)
      brows.current[i].position.y = 0.367 + 0.026 * brow
      brows.current[i].rotation.z = (i === 0 ? 1 : -1) * (0.12 + 0.44 * brow)
    }

    const points = mouth.attributes.position
    const width = (0.059 + 0.044 * smile) * (1 - 0.56 * round)
    const curve = 0.006 + 0.031 * smile - 0.036 * frown
    for (let i = 0; i <= segments; i++) {
      const x = i / segments * 2 - 1
      const arc = Math.sqrt(1 - x * x)
      const y = 0.17 + curve * (x * x - 0.55)
      const halfHeight = (0.011 + 0.031 * jaw + 0.005 * round) * arc
      points.setXYZ(2 * i, width * x, y + halfHeight, 0.36)
      points.setXYZ(2 * i + 1, width * x, y - halfHeight, 0.36)
    }
    points.needsUpdate = true
  })

  return <>
    {[-1, 1].map((side, index) => <group key={side} position={[side * 0.131, 0, 0.354]}>
      <group position={[0, 0.277, 0]} ref={(node) => { if (node) eyes.current[index] = node }}>
        <mesh scale={[0.055, 0.074, 0.018]}>
          <sphereGeometry args={[1, 32, 20]} />
          <meshBasicMaterial color="#70ede7" />
        </mesh>
        <mesh position={[-0.015, 0.026, 0.016]} scale={[0.016, 0.022, 0.008]}>
          <sphereGeometry args={[1, 16, 10]} />
          <meshBasicMaterial color="#f6feff" />
        </mesh>
      </group>
      <mesh ref={(node) => { if (node) brows.current[index] = node }} scale={[0.049, 0.009, 0.008]}>
        <sphereGeometry args={[1, 16, 10]} />
        <meshBasicMaterial color="#bcafff" />
      </mesh>
    </group>)}
    <mesh geometry={mouth} frustumCulled={false}>
      <meshBasicMaterial color="#f5eeff" side={DoubleSide} />
    </mesh>
  </>
}
