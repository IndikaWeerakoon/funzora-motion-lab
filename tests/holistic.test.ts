import { describe, expect, it } from 'vitest'
import { refinePalm } from '../src/tracking/holistic'
import { readFileSync } from 'node:fs'
import { bones } from '../src/characters/rig'

const points = (n: number) => Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, visibility: 1 }))

describe('Holistic wrist direction', () => {
  it('anchors the palm at the correct wrist and ignores fingertip curl', () => {
    const world = points(33)
    world[15].x = 0.42
    const hand = points(21)
    hand[0].x = hand[9].x = -0.03
    hand[9].y = 0.08
    hand[8].z = -0.06
    expect(refinePalm(world, 15, hand)).toBe(true)
    expect(world[19].x).toBe(0.42)
    expect(world[19].y).toBeCloseTo(0.12)
    expect(world[19].z).toBe(0)
    expect(world[20].y).toBe(0)
  })

  it('preserves the pose estimate when hand data is unreliable', () => {
    const world = points(33)
    const original = world[20]
    expect(refinePalm(world, 16)).toBe(false)
    const hand = points(21)
    expect(refinePalm(world, 16, hand)).toBe(false)
    hand[9].y = 0.09
    world[16].visibility = 0.1
    expect(refinePalm(world, 16, hand)).toBe(false)
    expect(world[20]).toBe(original)
  })
})

it('ships Leo with the motion rig, tail and expression targets', () => {
  const file = readFileSync('public/characters/leo.glb')
  const glb = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)))
  const names = glb.skins[0].joints.map((i: number) => glb.nodes[i].name)
  expect(names).toEqual(expect.arrayContaining([...bones, 'tail']))
  expect(glb.meshes[0].extras.targetNames).toEqual(expect.arrayContaining([
    'blinkLeft', 'blinkRight', 'browLeft', 'browRight', 'close', 'relax', 'round',
  ]))
})

it('keeps Leo’s sleeve vertices and triangles independent from the jacket', () => {
  const file = readFileSync('public/characters/leo.glb')
  const end = 20 + file.readUInt32LE(12)
  const glb = JSON.parse(file.toString('utf8', 20, end))
  const mesh = glb.meshes[0].primitives[0]
  const names = glb.skins[0].joints.map((i: number) => glb.nodes[i].name)
  const offset = (id: number) => {
    const a = glb.accessors[id]
    const view = glb.bufferViews[a.bufferView]
    const base = end + 8 + view.byteOffset + (a.byteOffset ?? 0)
    return (index: number) => base + index * (view.byteStride ?? 4)
  }
  const joint = offset(mesh.attributes.JOINTS_0)
  const weight = offset(mesh.attributes.WEIGHTS_0)
  const index = offset(mesh.indices)
  const group = new Uint8Array(glb.accessors[mesh.attributes.POSITION].count)
  for (let v = 0; v < group.length; v++) {
    for (let i = 0; i < 4; i++) {
      if (file.readFloatLE(weight(v) + 4 * i) <= 0) continue
      const bone = names[file.readUInt16LE(joint(v) + 2 * i)]
      group[v] |= /Arm|Forearm|Hand/.test(bone) ? (bone.startsWith('left') ? 2 : 4) : 1
    }
  }
  expect([...new Set(group)].sort()).toEqual([1, 2, 4])
  let bridges = 0
  for (let i = 0; i < glb.accessors[mesh.indices].count; i += 3) {
    const a = group[file.readUInt32LE(index(i))]
    if (a !== group[file.readUInt32LE(index(i + 1))] || a !== group[file.readUInt32LE(index(i + 2))]) bridges++
  }
  expect(bridges).toBe(0)
})
