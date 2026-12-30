import { describe, expect, it } from 'vitest'
import { ExpressionDriver, expressionFromScores, restingFace } from '../src/motion/expressions'
import { faceRegion } from '../src/tracking/faceStream'
import { setZoraExpression } from '../src/characters/zoraExpressions'

const scores = (entries: Record<string, number>) => expressionFromScores(
  Object.entries(entries).map(([categoryName, score]) => ({ categoryName, score })),
)

describe('facial expressions', () => {
  it('maps named scores and ignores small and invalid values', () => {
    const result = scores({ jawOpen: 0.99, mouthSmileLeft: 0.86, mouthSmileRight: 0.75,
      eyeBlinkRight: 0.15, mouthPucker: 0.5, browInnerUp: Number.NaN })
    expect(result).toMatchObject({ jaw: 1, smile: 1, round: 0, blinkRight: 0, browLeft: 0 })
    expect(scores({ mouthFunnel: 0.99, jawOpen: 0.62 })).toMatchObject({ round: 1, jaw: 1 })
  })

  it.each([true, false])('mirrors winks and brows together (mirror %s)', (mirror) => {
    const driver = new ExpressionDriver()
    driver.accept(scores({ eyeBlinkLeft: 0.95, browOuterUpLeft: 0.95 }), 20)
    const result = driver.update(30, 0.12, mirror, 0)
    expect(result[mirror ? 'blinkRight' : 'blinkLeft']).toBeGreaterThan(0.99)
    expect(result[mirror ? 'browRight' : 'browLeft']).toBeGreaterThan(0.5)
    expect(result[mirror ? 'blinkLeft' : 'blinkRight']).toBe(0)
  })

  it('holds through a missed frame, relaxes after loss, and clears on stop', () => {
    const driver = new ExpressionDriver()
    driver.accept(scores({ eyeBlinkRight: 0.99, mouthFrownLeft: 1 }), 0)
    driver.accept(null, 80)
    expect(driver.update(90, 0.08, false, 0).blinkRight).toBeGreaterThan(0.95)
    expect(driver.isLive(330)).toBe(false)
    expect(driver.update(330, 0.2, false, 0).blinkRight).toBeLessThan(0.01)
    driver.clear()
    expect(driver.current).toEqual(restingFace)
  })

  it('keeps the mouth blend bounded and the brow channels independent', () => {
    const weights: number[] = []
    for (const jaw of [0, 0.4, 1]) {
      setZoraExpression(weights, { ...restingFace, jaw, round: 0.5, frown: 0.3, browRight: -0.5, browLeft: 0.75 })
      expect(weights.slice(0, 6).reduce((sum, v) => sum + v, 0)).toBeLessThanOrEqual(1)
      expect(weights.slice(6)).toEqual([-0.5, 0.75])
    }
  })

  it('bounds the head crop and falls back to full frame without a reliable pose', () => {
    const points = Array.from({ length: 33 }, () => ({ x: 0.98, y: 0.04, z: 0, visibility: 1 }))
    points[2].x = 0.94
    const region = faceRegion(points, 640, 480)!
    expect(region.x + region.size).toBe(640)
    expect(region.y).toBe(0)
    points[2].visibility = 0.2
    expect(faceRegion(points, 640, 480)).toBeNull()
    expect(faceRegion([], 640, 480)).toBeNull()
  })
})
