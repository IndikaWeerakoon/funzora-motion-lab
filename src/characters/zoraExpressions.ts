import { Float32BufferAttribute, MathUtils, type BufferGeometry } from 'three'
import type { Expression } from '../motion/expressions'

// Coordinates in the front view of the Funzora turnaround. These are shape keys
// on the head itself so the jaw and muzzle still have depth in profile.
type MouthShape = { width: number; opening: number; cornerDrop: number; protrusion: number }
const mouths: MouthShape[] = [
  { width: 0.86, opening: 0.095, cornerDrop: 14, protrusion: 0 }, // closed
  { width: 1.04, opening: 0.28, cornerDrop: -4, protrusion: 4 }, // grin
  { width: 0.66, opening: 1.04, cornerDrop: 19, protrusion: 2 }, // open
  { width: 0.42, opening: 0.33, cornerDrop: 21, protrusion: 18 }, // pursed
  { width: 0.46, opening: 0.94, cornerDrop: 22, protrusion: 12 }, // rounded
  { width: 0.82, opening: 0.14, cornerDrop: 29, protrusion: 0 }, // frown
]

export function addExpressions(head: BufferGeometry, scale: number, depthAt: (x: number, row: number) => number) {
  const { uv } = head.attributes
  const shapes = Array.from({ length: mouths.length + 2 }, () => new Float32Array(uv.count * 3))
  for (let i = 0; i < uv.count; i++) {
    const x = uv.getX(i) * 1672
    if (x > 540) continue
    const y = (1 - uv.getY(i)) * 941
    const offset = i * 3
    const browDistance = Math.abs(x - 330)
    if (y > 108 && y < 183 && browDistance < 115) {
      const brow = MathUtils.smoothstep(y, 108, 137) * (1 - MathUtils.smoothstep(y, 160, 183))
        * MathUtils.smoothstep(browDistance, 16, 40) * (1 - MathUtils.smoothstep(browDistance, 93, 115))
      shapes[x < 330 ? 6 : 7][offset + 1] = scale * 15 * brow
    }

    const dx = x - 333
    const distance = Math.abs(dx)
    if (y < 247 || distance > 118) continue
    const edge = Math.min(1, distance / 72)
    const lip = 288 - 17 * edge ** 2
    const depth = head.attributes.position.getZ(i) / scale
    const weight = MathUtils.smoothstep(depth, 12, 84)
      * (1 - MathUtils.smoothstep(distance, 70, 118))
      * MathUtils.smoothstep(y, lip - 22, lip)
      * (1 - MathUtils.smoothstep(y, 344, 371))
    if (!weight) continue
    const surface = depthAt(x - 330, y)
    for (const [index, shape] of mouths.entries()) {
      const corner = shape.cornerDrop * edge ** 1.8
      const compression = (shape.opening - 1) * Math.max(0, y - lip)
      const dy = weight * (corner + compression)
      const stretch = weight * (shape.width - 1) * dx
      const shifted = depthAt(x - 330 + stretch, y + dy)
      const shapeKey = shapes[index]
      shapeKey[offset] = stretch * scale
      shapeKey[offset + 1] = -dy * scale
      shapeKey[offset + 2] = (shifted - surface + weight * shape.protrusion) * scale
    }
  }
  head.morphTargetsRelative = true
  head.morphAttributes.position = shapes.map((shape) => new Float32BufferAttribute(shape, 3))
}

export function setZoraExpression(weights: number[], face: Expression) {
  const { jaw, smile, frown, round } = face
  const regular = (1 - round) * (1 - frown)
  // The original character's broad, open smile is the base mesh.
  weights[0] = regular * (1 - smile) * (1 - jaw)
  weights[1] = regular * smile * (1 - jaw)
  weights[2] = regular * (1 - smile) * jaw
  weights[3] = round * (1 - jaw)
  weights[4] = round * jaw
  weights[5] = (1 - round) * frown * (1 - jaw)
  weights[6] = face.browRight
  weights[7] = face.browLeft
}
