import { describe, expect, it } from 'vitest'
import { Group, Vector3 } from 'three'
import { FootPlacement } from '../src/characters/FootPlacement'
import { bones, rig, type CharacterAdapter } from '../src/characters/rig'
import { MotionEngine } from '../src/motion/MotionEngine'
import { LandmarkTrack } from '../src/motion/filters/LandmarkTrack'
import { Grounding } from '../src/motion/grounding'
import { solveChain } from '../src/motion/retargeting/twoBone'
import { ExpressionDriver, restingFace } from '../src/motion/expressions'
import { joint } from '../src/tracking/types'

const neutral = { x: 0.5, y: 0.51, torso: 0.21, floor: 0.87 }
function frame(left: number, right: number) {
  const image = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 }))
  image[joint.leftAnkle] = { x: 0.58, y: left, z: 0, visibility: 1 }
  image[joint.rightAnkle] = { x: 0.42, y: right, z: 0, visibility: 1 }
  return image
}

function stand(ground: Grounding) {
  for (let time = 0; time < 160; time += 33) {
    ground.observe(frame(0.866, 0.875), neutral, neutral, false, time)
  }
}

function mockRig(): CharacterAdapter {
  const root = new Group()
  const joints = {} as CharacterAdapter['joints']
  for (const bone of bones) {
    const node = new Group()
    node.position.fromArray(rig[bone].offset)
    const parent = rig[bone].parent
    const owner = parent ? joints[parent] : root
    owner.add(node)
    joints[bone] = node
  }
  const feet = [joints.leftFoot, joints.rightFoot].map((foot) => {
    const sole = new Group()
    sole.position.set(0, -0.151, 0.07)
    foot.add(sole)
    return sole
  })
  return { root, joints, groundContacts: feet }
}

describe('stabilized motion', () => {
  it('removes stationary noise and rejects an isolated landmark jump', () => {
    const track = new LandmarkTrack(0.008, 3)
    for (let i = 0; i < 40; i++) track.push(new Vector3(Math.sin(i) * 0.007, 1, 0), 33 * i, 0.6)
    const time = 40 * 33
    expect(track.get(time)?.x).toBeCloseTo(0, 3)
    track.push(new Vector3(1.8, 1, 0), time, 0.6)
    expect(track.get(time)?.x).toBeCloseTo(0, 3)
    expect(track.rejected).toBe(1)
    track.push(new Vector3(1.81, 1, 0), time + 33, 0.6)
    expect(track.get(time + 33)?.x).toBeGreaterThan(0.2)
    expect(track.get(time + 500)).toBeNull()
  })

  it('preserves both bone lengths and puts the knee on the selected side', () => {
    const origin = new Vector3()
    const front = new Vector3(0, 0, 1)
    for (const height of [-2, -0.7, -0.08, 0]) {
      const result = solveChain(origin, new Vector3(0, height, 0), front, front, 0.36, 0.38, 2.4)
      expect(result.joint.length()).toBeCloseTo(0.36, 7)
      expect(result.joint.distanceTo(result.end)).toBeCloseTo(0.38, 7)
      expect(result.joint.z).toBeGreaterThan(0)
      expect(result.end.length()).toBeLessThan(0.74)
    }
  })

  it('keeps world-space anchors through noise, hip shift and a squat', () => {
    const engine = new MotionEngine()
    const adapter = mockRig()
    const placement = new FootPlacement()
    stand(engine.ground)
    expect(engine.ground.count).toBe(2)
    for (let i = 0; i < 30; i++) placement.step(adapter, engine, 0, true, 1 / 60)
    const left = adapter.joints.leftFoot.getWorldPosition(new Vector3())
    const right = adapter.joints.rightFoot.getWorldPosition(new Vector3())
    const startHeight = adapter.root.position.y
    for (let i = 0; i < 60; i++) {
      const y = 0.88 + Math.sin(i * 0.3) * 0.004
      engine.ground.observe(frame(y, y + 0.005), { ...neutral, y: 0.6 }, neutral, false, 170 + i * 33)
      placement.step(adapter, engine, 0.16, true, 1 / 60)
    }
    expect(adapter.root.position.y).toBeLessThan(startHeight - 0.22)
    expect(adapter.joints.leftFoot.getWorldPosition(new Vector3()).distanceTo(left)).toBeLessThan(0.005)
    expect(adapter.joints.rightFoot.getWorldPosition(new Vector3()).distanceTo(right)).toBeLessThan(0.005)
  })

  it('keeps the supporting foot during a kick and follows gravity once both feet leave', () => {
    const ground = new Grounding()
    stand(ground)
    for (const time of [170, 205, 240]) {
      ground.observe(frame(0.76, 0.87), { ...neutral, y: 0.49, floor: 0.87 }, neutral, false, time)
    }
    expect(ground.count).toBe(1)
    expect(ground.lift).toBe(0)
    ground.observe(frame(0.75, 0.80), { ...neutral, y: 0.47, floor: 0.80 }, neutral, false, 274)
    ground.observe(frame(0.73, 0.77), { ...neutral, y: 0.445, floor: 0.77 }, neutral, false, 308)
    expect(ground.count).toBe(0)
    expect(ground.lift).toBeGreaterThan(0)
    ground.advance(0.1)
    const rising = ground.lift
    ground.advance(0.06)
    expect(ground.lift).toBeGreaterThan(rising)
    for (let i = 0; i < 80; i++) ground.advance(1 / 120)
    expect(ground.lift).toBe(0)
    expect(ground.landing).toBeGreaterThan(0)
  })

  it('keeps a wink through borderline scores and ignores small facial motion', () => {
    const face = new ExpressionDriver()
    const base = { ...restingFace, smile: 0.4 }
    face.accept({ ...base, blinkLeft: 0.92 }, 0)
    face.accept({ ...base, smile: 0.42, blinkLeft: 0.45, blinkRight: 0.45 }, 40)
    const closed = { ...face.update(40, 0.16, false, 0) }
    expect(closed.blinkLeft).toBeGreaterThan(0.67)
    expect(closed.blinkRight).toBe(0)
    face.accept({ ...base, blinkLeft: 0.1 }, 80)
    const opened = face.update(80, 0.12, false, 0)
    expect(opened.blinkLeft).toBeLessThan(0.01)
    expect(opened.smile).toBeCloseTo(0.4, 2)
  })
})

