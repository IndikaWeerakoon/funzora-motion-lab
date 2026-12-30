import { useLayoutEffect, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { Bone, BufferGeometry, Float32BufferAttribute, Quaternion, Skeleton, SkinnedMesh,
  Uint16BufferAttribute, type Object3D } from 'three'
import type { Vec } from './AnimatedRig'

export function JointSkin({ geometry, at, axis, child, width }: {
  geometry: BufferGeometry
  at: Vec
  axis: Quaternion
  child: () => Object3D | undefined
  width: number
}) {
  const atlas = useTexture(`${import.meta.env.BASE_URL}characters/zora.png`)
  const [skin] = useState(() => {
    const meshGeometry = geometry.clone()
    const { position } = meshGeometry.attributes
    const indices: number[] = []
    const weights: number[] = []
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i)
      const t = Math.min(1, Math.max(0, 0.5 - y / (2 * width)))
      const lower = t * t * (3 - 2 * t)
      indices.push(0, 1, 0, 0)
      weights.push(1 - lower, lower, 0, 0)
    }
    meshGeometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4))
    meshGeometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
    const upper = new Bone()
    const lower = new Bone()
    upper.add(lower)
    const mesh = new SkinnedMesh(meshGeometry)
    mesh.add(upper)
    const skeleton = new Skeleton([upper, lower])
    return { mesh, lower, skeleton }
  })
  useLayoutEffect(() => {
    skin.mesh.updateWorldMatrix(true, true)
    skin.mesh.bind(skin.skeleton)
    return () => {
      skin.skeleton.dispose()
      skin.mesh.geometry.dispose()
    }
  }, [skin])
  useFrame(() => {
    const rotation = child()?.quaternion
    if (rotation) skin.lower.quaternion.copy(axis).invert().multiply(rotation).multiply(axis)
  })
  return <primitive object={skin.mesh} position={at} castShadow frustumCulled={false}>
    <meshStandardMaterial map={atlas} roughness={0.94} emissiveMap={atlas} emissive="white" emissiveIntensity={0.25} />
  </primitive>
}
