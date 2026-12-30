import type { Category } from '@mediapipe/tasks-vision'

export type Expression = {
  blinkLeft: number
  blinkRight: number
  browLeft: number
  browRight: number
  smile: number
  jaw: number
  round: number
  frown: number
}

const clamp = (value: number) => Math.max(0, Math.min(value, 1))

// Map the continuous blendshape scores to rig controls. Suppress small offsets at rest.
export function expressionFromScores(categories: Pick<Category, 'categoryName' | 'score'>[]): Expression {
  const scores = new Map(categories.map(({ categoryName, score }) => [categoryName, score]))
  const read = (key: string, threshold = 0, max = 1) => {
    const score = scores.get(key)
    return score && Number.isFinite(score) ? clamp((score - threshold) / (max - threshold)) : 0
  }
  const pair = (key: string) => (read(key + 'Left') + read(key + 'Right')) / 2
  const brow = (side: 'Left' | 'Right') => {
    const raised = read('browInnerUp', 0.13, 0.7) * 0.55 + read('browOuterUp' + side, 0.16, 0.73) * 0.65
    return clamp(raised) - 0.75 * read('browDown' + side, 0.2, 0.9)
  }
  const smile = clamp((pair('mouthSmile') - 0.07) / 0.73)
  return {
    blinkLeft: read('eyeBlinkLeft', 0.23, 0.74),
    blinkRight: read('eyeBlinkRight', 0.23, 0.74),
    browLeft: brow('Left'),
    browRight: brow('Right'),
    smile,
    jaw: clamp(read('jawOpen', 0.035, 0.59) - read('mouthClose') * 0.6),
    round: Math.max(read('mouthPucker', 0.26, 0.8), read('mouthFunnel', 0.1, 0.6)) * (1 - smile),
    frown: clamp((pair('mouthFrown') - 0.075) / 0.45) * (1 - smile),
  }
}

export const restingFace: Expression = {
  blinkLeft: 0, blinkRight: 0, browLeft: 0, browRight: 0,
  smile: 1, jaw: 0.82, round: 0, frown: 0,
}
const channels = Object.keys(restingFace) as (keyof Expression)[]
const lids = ['blinkLeft', 'blinkRight'] as const

function settleLid(next: number, current: number) {
  if (next >= 0.82) return 1
  if (next <= 0.24) return 0
  if (current > 0.62) return Math.max(0.68, next)
  return next > 0.58 ? next : 0
}

export class ExpressionDriver {
  readonly current = { ...restingFace }
  private sample: Expression | null = null
  private lastSeen = -Infinity

  accept(expression: Expression | null, time: number) {
    if (!expression || time <= this.lastSeen) return
    const previous = this.isLive(time) ? this.sample : null
    const next = { ...expression }
    for (const key of lids) next[key] = settleLid(next[key], previous?.[key] ?? 0)
    if (previous) {
      for (const key of channels) {
        if (key === 'blinkLeft' || key === 'blinkRight') continue
        const delta = next[key] - previous[key]
        if (Math.abs(delta) < 0.042) next[key] = previous[key]
        else next[key] = previous[key] + delta * (Math.abs(delta) > 0.26 ? 0.76 : 0.42)
      }
    }
    this.sample = next
    this.lastSeen = time
  }

  isLive(now: number) { return now - this.lastSeen < 290 }

  update(now: number, dt: number, mirrored: boolean, idleBlink: number) {
    const live = this.isLive(now)
    const target = live && this.sample ? this.sample : restingFace
    for (const key of channels) {
      let value = target[key]
      const blink = key === 'blinkLeft' || key === 'blinkRight'
      if (blink) {
        if (!live) value = idleBlink
        else if (mirrored) value = key === 'blinkLeft' ? target.blinkRight : target.blinkLeft
      }
      if (mirrored && key === 'browLeft') value = target.browRight
      if (mirrored && key === 'browRight') value = target.browLeft
      const response = blink ? (value > this.current[key] ? 68 : 46) : live ? 20 : 6
      this.current[key] += (value - this.current[key]) * (1 - Math.exp(-response * dt))
    }
    return this.current
  }

  clear() {
    this.sample = null
    this.lastSeen = -Infinity
    Object.assign(this.current, restingFace)
  }
}
