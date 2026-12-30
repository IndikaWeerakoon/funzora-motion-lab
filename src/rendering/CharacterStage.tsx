import { Component, type ReactNode, useLayoutEffect, useRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrthographicCamera } from 'three'
import { Bop } from '../characters/ProceduralCharacter'
import { Leo } from '../characters/Leo'
import { Zora } from '../characters/Zora'
import { useLab } from '../store/labStore'
import { MagicBurst } from '../effects/MagicBurst'
import type { MotionEngine } from '../motion/MotionEngine'

class StageBoundary extends Component<{ children: ReactNode }, { unavailable: boolean }> {
  state = { unavailable: false }
  static getDerivedStateFromError() { return { unavailable: true } }
  render() {
    return this.state.unavailable
      ? <div className="stage-fallback" role="alert">3D needs WebGL 2. Enable hardware acceleration and reload.</div>
      : this.props.children
  }
}

function CameraFit() {
  const { camera, size } = useThree()
  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return
    // Keep the stage fixed while the player moves. Reserve room for a jump and a sidestep.
    camera.zoom = Math.min(size.width / 4.2, size.height / 3.78)
    camera.position.set(0, 2.05, 7)
    camera.lookAt(0, 1.48, 0)
    camera.updateProjectionMatrix()
  }, [camera, size])
  return null
}

function ContextMonitor() {
  const element = useThree((state) => state.gl.domElement)
  const frame = useRef(0)
  useLayoutEffect(() => {
    element.setAttribute('aria-label', 'Animated 3D character')
    element.setAttribute('role', 'img')
    const lost = (event: Event) => {
      event.preventDefault()
      element.closest('.stage-canvas')?.classList.add('context-lost')
    }
    const restored = () => {
      frame.current = requestAnimationFrame(() => element.closest('.stage-canvas')?.classList.remove('context-lost'))
    }
    element.addEventListener('webglcontextlost', lost)
    element.addEventListener('webglcontextrestored', restored)
    return () => {
      cancelAnimationFrame(frame.current)
      element.removeEventListener('webglcontextlost', lost)
      element.removeEventListener('webglcontextrestored', restored)
    }
  }, [element])
  return null
}

export function CharacterStage({ engine }: { engine: MotionEngine }) {
  const character = useLab((state) => state.character)
  return <div className="stage-canvas">
    <StageBoundary>
      <Canvas orthographic shadows="percentage" dpr={[1, 1.65]} gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        fallback={<div className="stage-fallback" role="alert">WebGL is unavailable in this browser.</div>}>
        <CameraFit />
        <ContextMonitor />
        <hemisphereLight color="#fbf8ff" groundColor="#c6adeb" intensity={1.45} />
        <directionalLight position={[-3, 6, 4]} color="#fff2e3" intensity={2.05} castShadow
          shadow-mapSize={[1024, 1024]} shadow-camera-left={-3.2} shadow-camera-right={3.2}
          shadow-camera-top={3.2} shadow-camera-bottom={-3.2} shadow-normalBias={0.024} />
        <directionalLight position={[3, 3.7, -3]} color="#c9b4ff" intensity={2.2} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} receiveShadow>
          <planeGeometry args={[200, 200]} />
          <shadowMaterial transparent opacity={0.4} />
        </mesh>
        {character === 'Leo' ? <Leo engine={engine} /> : character === 'Zora' ? <Zora engine={engine} /> : <Bop engine={engine} />}
        <MagicBurst />
      </Canvas>
    </StageBoundary>
    <div className="stage-fallback context-message" role="status">Restoring the 3D stage…</div>
  </div>
}
