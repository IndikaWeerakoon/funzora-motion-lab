import { useLayoutEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { MathUtils, Object3D, SkinnedMesh } from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { MotionEngine } from '../motion/MotionEngine'
import { AnimatedRig, useCharacterRig } from './AnimatedRig'
import { bones } from './rig'

function LionSkin({ engine }: { engine: MotionEngine }) {
  const adapter = useCharacterRig()
  const { scene } = useGLTF(import.meta.env.BASE_URL + 'characters/leo.glb')
  const model = useMemo(() => {
    const root = clone(scene)
    const mesh = root.getObjectByName('Leo') as SkinnedMesh
    mesh.frustumCulled = false
    mesh.castShadow = true
    const tail = root.getObjectByName('tail')!
    return { root, mesh, tail }
  }, [scene])

  useLayoutEffect(() => {
    for (const name of bones) adapter.joints[name] = model.root.getObjectByName(name)!
    const contacts: Object3D[] = []
    for (const foot of [adapter.joints.leftFoot, adapter.joints.rightFoot]) {
      for (const x of [-0.18, 0.18]) for (const z of [-0.19, 0.39]) {
        const point = new Object3D()
        point.position.set(x, -0.215, z)
        foot.add(point)
        contacts.push(point)
      }
    }
    adapter.groundContacts = contacts
    return () => { for (const point of contacts) point.removeFromParent() }
  }, [adapter, model])

  useFrame(({ clock }, delta) => {
    const f = engine.face.current
    const weights = model.mesh.morphTargetInfluences!
    const indices = model.mesh.morphTargetDictionary!
    for (const key of ['blinkLeft', 'blinkRight', 'browLeft', 'browRight', 'round'] as const)
      weights[indices[key]] = f[key]
    weights[indices.close] = 0.97 - f.jaw
    weights[indices.relax] = 0.72 * (1 - f.smile) + 0.28 * f.frown
    const swing = 0.19 * Math.sin(clock.elapsedTime * 2.1) - adapter.joints.hips.rotation.y * 0.36
    model.tail.rotation.z = MathUtils.damp(model.tail.rotation.z, swing, 6, delta)
  })
  return <primitive object={model.root} />
}

export function Leo({ engine }: { engine: MotionEngine }) {
  return <AnimatedRig engine={engine} lion><LionSkin engine={engine} /></AnimatedRig>
}
