import { addExpressions } from './zoraExpressions'
import { BufferGeometry, Float32BufferAttribute, MathUtils, Vector3 } from 'three'

// Each cross section specifies the artwork row, half-width and depth in pixels.
// Each half has a separate UV seam so the two views can wrap around a solid mesh.
type Section = [row: number, width: number, depth: number]
type Profile = Section[]
type Surface = {
  profile: Profile
  front: number | ((row: number) => number)
  back?: number | ((row: number) => number)
  scale: [number, number, number]
  pivot: number
  relief?: (x: number, row: number) => number
}

function sectionAt(profile: Profile, y: number) {
  const next = profile.findIndex(([row]) => row >= y)
  if (next <= 0) return profile[next === 0 ? 0 : profile.length - 1]
  const [row, width, depth] = profile[next - 1]
  const [end, w, d] = profile[next]
  const t = (y - row) / (end - row)
  return [y, MathUtils.lerp(width, w, t), MathUtils.lerp(depth, d, t)]
}

export function sculpt({ profile, front, back = front, scale, pivot, relief }: Surface) {
  const vertices: number[] = []
  const indices: number[] = []
  const uv: number[] = []
  const slices = relief ? 80 : 36
  const first = profile[0][0]
  const last = profile[profile.length - 1][0]
  const rows = Math.ceil((last - first) / (relief ? 3 : 5))
  for (const side of [1, -1]) {
    for (let i = 0; i <= rows; i++) {
      const y = MathUtils.lerp(first, last, i / rows)
      const [, width, depth] = sectionAt(profile, y)
      for (let j = 0; j <= slices; j++) {
        const angle = Math.PI * (j / slices - 0.5)
        const x = width * Math.sin(angle)
        const z = Math.cos(angle) * (depth + (side === 1 && relief ? relief(x, y) : 0))
        vertices.push(x * scale[0], (pivot - y) * scale[1], side * z * scale[2])
        const center = side === 1 ? front : back
        const u = typeof center === 'number' ? center : center(y)
        uv.push((u + x * side) / 1672, 1 - y / 941)
        if (i && j) {
          const a = vertices.length / 3 - 1
          const b = a - slices - 1
          if (side === 1) indices.push(b - 1, a - 1, a, b - 1, a, b)
          else indices.push(b, a, b - 1, a, a - 1, b - 1)
        }
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

const skull: Profile = [
  [85, 0, 0], [89, 37, 34], [100, 65, 66], [117, 88, 86], [144, 108, 109],
  [182, 124, 124], [215, 131, 130], [227, 148, 132], [241, 165, 135],
  [265, 178, 133], [287, 177, 129], [306, 167, 120], [326, 150, 112],
  [343, 127, 100], [355, 98, 79], [365, 62, 52], [371, 0, 0],
]

function faceDepth(x: number, row: number) {
  const bump = (center: number, y: number, w: number, h: number) =>
    Math.exp(-(((Math.abs(x) - center) / w) ** 2 + ((row - y) / h) ** 2))
  return 32 * bump(20, 263, 57, 35) + 19 * bump(0, 249, 31, 16)
    + 13 * bump(58, 210, 31, 32) + 11 * bump(0, 325, 64, 22)
}

const headScale = 0.00266
const headPivot = 362
export const head = sculpt({
  profile: skull, front: 330, back: 1354, pivot: headPivot, relief: faceDepth,
  scale: [headScale, headScale, headScale],
})

addExpressions(head, headScale, (x, y) => {
  const [, width, depth] = sectionAt(skull, y)
  if (!width) return 0
  return Math.sqrt(Math.max(0, 1 - (x / width) ** 2)) * (depth + faceDepth(x, y))
})

// Upper and lower lids meet at a curved lash. The lash follows the upper lid
// while a narrow strip of dark vertices keeps it distinct when fully closed.
export function makeLid(side: number) {
  const geometry = new BufferGeometry()
  const indices: number[] = []
  const colors: number[] = []
  const count = 32
  const start: number[] = []
  const closed: number[] = []
  const rows = [
    { at: 0, color: [1, 0.78, 0.61] },
    { at: 0.28, color: [1, 0.72, 0.53] },
    { at: 0.55, color: [1, 0.65, 0.44] },
    { at: 0.8, color: [0.94, 0.58, 0.38] },
    { at: 1, color: [0.84, 0.46, 0.26] },
    { at: 1, color: [0.06, 0.012, 0.005] },
    { at: 1, color: [0.06, 0.012, 0.005] },
    { at: 1, color: [1, 0.68, 0.47] },
    { at: 0.65, color: [1, 0.78, 0.59] },
    { at: 0.3, color: [1, 0.82, 0.68] },
    { at: 0, color: [1, 0.84, 0.72] },
  ]
  for (const [row, { at, color }] of rows.entries()) {
    for (let j = 0; j <= count; j++) {
      const t = j / count * 2 - 1
      const arc = Math.sqrt(1 - t * t)
      const x = (side > 0 ? 63 : -60) + 34 * t
      const top = 211 - arc * 35
      const bottom = 211 + arc * 35
      const seam = 211 + 10 * arc - 16 * arc ** 3
      for (const fraction of [0, 1]) {
        const upper = row <= 6
        const y = MathUtils.lerp(upper ? top : bottom, seam, at * fraction)
          + (row === 6 ? 5.5 * arc : 0)
        const [, w, d] = sectionAt(skull, y)
        const z = Math.sqrt(1 - (x / w) ** 2) * (d + faceDepth(x, y)) + (upper ? 6 : 4)
        const target = fraction ? closed : start
        target.push(x * headScale, (headPivot - y) * headScale, z * headScale)
      }
      colors.push(...color)
      if (j && row && row !== 7) {
        const a = row * (count + 1) + j
        const b = a - count - 1
        indices.push(b - 1, a - 1, a, b - 1, a, b)
      }
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(start, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.morphAttributes.position = [new Float32BufferAttribute(closed, 3)]
  geometry.setIndex(indices)
  return geometry
}

export const ears = [197, 453].map((front) => sculpt({
  profile: [[85, 0, 0], [90, 27, 17], [107, 46, 32], [138, 56, 39],
    [162, 50, 35], [185, 33, 26], [196, 0, 0]],
  front, back: front === 197 ? 1228 : 1484, pivot: 140, scale: [0.00295, 0.00295, 0.0027],
}))

export const shirt = sculpt({
  profile: [[366, 0, 0], [375, 76, 56], [391, 91, 70], [430, 95, 81],
    [490, 103, 87], [547, 115, 91], [566, 118, 90], [575, 100, 77], [580, 0, 0]],
  front: 333, back: 1350, pivot: 510, scale: [0.00293, 0.00323, 0.00294],
})

export const shorts = sculpt({
  profile: [[579, 0, 0], [586, 102, 79], [605, 113, 82], [635, 114, 80],
    [650, 104, 73], [666, 69, 53], [671, 0, 0]],
  front: 332, back: 1350, pivot: 620, scale: [0.00287, 0.003, 0.0029],
})

// Follow the slant of the limbs in the turnaround while the mesh itself
// stays aligned to the local joint axis. This keeps fur anchored during bends.
export const forearm = sculpt({
  profile: [[482, 0, 0], [490, 21, 20], [505, 29, 28], [523, 30, 30],
    [555, 27, 28], [577, 26, 26], [589, 0, 0]],
  front: (y) => 180 - 0.33 * (y - 496), pivot: 503, scale: [0.0034, 0.0043, 0.0034],
})

export const paw = sculpt({
  profile: [[551, 0, 0], [559, 21, 20], [574, 31, 25], [592, 35, 29],
    [614, 32, 26], [632, 25, 20], [643, 12, 14], [647, 0, 0]],
  front: (y) => 161 + Math.max(0, y - 614) * 0.24, pivot: 578, scale: [0.00346, 0.00291, 0.0033],
})

export const knee = sculpt({
  profile: [[708, 0, 0], [710, 36, 36], [714, 48, 48], [718, 50, 50],
    [727, 49, 49], [734, 33, 33], [738, 0, 0]],
  front: 261, pivot: 726, scale: [0.00282, 0.0093, 0.00282],
})

export const elbow = sculpt({
  profile: [[541, 0, 0], [545, 17, 17], [552, 24, 24], [562, 26, 26],
    [575, 24, 24], [582, 16, 16], [586, 0, 0]],
  front: 163, pivot: 562, scale: [0.00377, 0.0048, 0.00377],
})

export const shin = sculpt({
  profile: [[709, 0, 0], [716, 35, 36], [727, 49, 48], [748, 51, 51],
    [771, 48, 47], [794, 49, 49], [817, 53, 51], [825, 0, 0]],
  front: (y) => 262 - 0.15 * (y - 710), pivot: 723, scale: [0.00279, 0.00392, 0.00285],
})

export const trouserLeg = sculpt({
  profile: [[586, 0, 0], [596, 47, 49], [619, 57, 57], [654, 60, 58],
    [672, 61, 59], [690, 62, 61], [698, 58, 55], [705, 0, 0]],
  front: (y) => 275 - 0.087 * (y - 593), pivot: 628, scale: [0.00291, 0.00342, 0.00316],
})

export const foot = sculpt({
  profile: [[807, 0, 0], [814, 46, 49], [826, 64, 70], [846, 76, 86],
    [870, 79, 89], [890, 75, 87], [901, 64, 81], [906, 46, 65], [908, 0, 0]],
  front: 228, pivot: 846, scale: [0.0024, 0.0025, 0.00266],
})

// Small swept locks at the crown taper along the bend instead of rotating as a rigid cap.
export function forelock(bend: number, height: number) {
  const vertices: number[] = []
  const indices: number[] = []
  const rings = 12
  const sides = 12
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    const direction = new Vector3(bend * (0.3 + 1.4 * t), height * (1.8 - 1.6 * t), 0).normalize()
    const radius = 0.048 * (1 - t ** 1.6)
    for (let j = 0; j <= sides; j++) {
      const angle = j / sides * 2 * Math.PI
      const offset = radius * Math.cos(angle)
      vertices.push(bend * (0.3 * t + 0.7 * t * t) + direction.y * offset,
        height * (1.8 * t - 0.8 * t * t) - direction.x * offset, radius * Math.sin(angle))
      if (i && j) {
        const a = i * (sides + 1) + j
        const b = a - sides - 1
        indices.push(b - 1, a - 1, a, b - 1, a, b)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
