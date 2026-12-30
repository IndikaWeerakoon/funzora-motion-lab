import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, InstancedMesh, Object3D } from 'three'
import { useLab } from '../store/labStore'

const colors = ['#ffca55', '#b44aff', '#25cfd6', '#ff77b8', '#fff3d2']
const count = 34

export function MagicBurst() {
  const mesh = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const reducedMotion = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useFrame(() => {
    if (!mesh.current) return
    const event = useLab.getState().event
    const elapsed = event ? (performance.now() - event.time) / 1000 : Infinity
    mesh.current.visible = event?.gesture === 'clap' && elapsed < 1.15 && !reducedMotion.current
    if (!mesh.current.visible) return

    for (let index = 0; index < count; index++) {
      const angle = index * 2.39996
      const radius = elapsed * (0.8 + (index % 7) * 0.21)
      const scale = (0.12 + (index % 3) * 0.032) * Math.max(0, 1 - elapsed / 1.15)
      dummy.position.set(Math.cos(angle) * radius, 1.12 + Math.sin(angle) * radius + elapsed * 0.38, 0.55 + (index % 5) * 0.15)
      dummy.rotation.set(index + elapsed * 4, -elapsed * 3, angle)
      dummy.scale.setScalar(scale)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(index, dummy.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={(node) => {
    mesh.current = node
    for (let i = 0; node && i < count; i++) node.setColorAt(i, new Color(colors[i % colors.length]))
  }} args={[undefined, undefined, count]} frustumCulled={false} visible={false}>
    <octahedronGeometry args={[1]} />
    <meshBasicMaterial />
  </instancedMesh>
}
