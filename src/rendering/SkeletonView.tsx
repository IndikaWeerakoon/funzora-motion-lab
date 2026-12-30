import { useEffect, useRef, type RefObject } from 'react'
import type { MotionEngine } from '../motion/MotionEngine'
import { useLab } from '../store/labStore'
import { type NormalizedLandmark, visibility } from '../tracking/types'

const links = [
  [7, 2], [2, 0], [0, 5], [5, 8], [11, 12],
  [11, 13], [13, 15], [12, 14], [14, 16],
  [15, 17], [15, 19], [15, 21], [16, 18], [16, 20], [16, 22],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
  [27, 29], [29, 31], [31, 27], [28, 30], [30, 32], [32, 28],
]

const guide: Record<number, [number, number]> = {
  0: [0, -0.32], 2: [0.035, -0.35], 5: [-0.035, -0.35], 7: [0.074, -0.33], 8: [-0.074, -0.33],
  11: [0.133, -0.223], 12: [-0.133, -0.223], 13: [0.224, -0.078], 14: [-0.224, -0.078],
  15: [0.268, 0.062], 16: [-0.268, 0.062], 23: [0.087, 0.042], 24: [-0.087, 0.042],
  25: [0.108, 0.197], 26: [-0.108, 0.197], 27: [0.113, 0.348], 28: [-0.113, 0.348],
  31: [0.16, 0.368], 32: [-0.16, 0.368],
}

export function SkeletonView({ engine, videoRef }: {
  engine: MotionEngine; videoRef: RefObject<HTMLVideoElement | null>
}) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    let frame = 0
    let width = 0
    let height = 0
    const observer = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width
      height = entry.contentRect.height
      const dpr = Math.min(devicePixelRatio, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
    })
    observer.observe(canvas)
    let lastSample: NormalizedLandmark[] | undefined
    let lastWidth = -1
    let lastHeight = -1
    let lastMirrored: boolean | undefined
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      if (!width || !height || useLab.getState().characterOnly) return
      const { mirrored } = useLab.getState()
      const sample = engine.isCurrent(now) ? engine.lastSample?.image : undefined
      if (lastSample === sample && lastWidth === width && lastHeight === height && lastMirrored === mirrored) return
      lastSample = sample
      lastWidth = width
      lastHeight = height
      lastMirrored = mirrored
      context.clearRect(0, 0, width, height)
      const video = videoRef.current
      const ratio = video?.videoWidth && video?.videoHeight ? video.videoWidth / video.videoHeight : 4 / 3
      const boxWidth = Math.min(width, height * ratio)
      const boxHeight = boxWidth / ratio
      const demoSize = Math.min(width * 1.09, height * 0.8)
      function point(index: number) {
        if (!sample?.length) {
          const demo = guide[index]
          return demo ? [width / 2 + demo[0] * demoSize, height / 2 + demo[1] * demoSize] : null
        }
        const pixel = sample[index]
        if (visibility(pixel) < 0.5) return null
        return [(width - boxWidth) / 2 + (mirrored ? 1 - pixel.x : pixel.x) * boxWidth,
          (height - boxHeight) / 2 + pixel.y * boxHeight]
      }
      const live = !!sample?.length
      context.lineCap = 'round'
      context.lineWidth = live ? 2.2 : 1.9
      context.strokeStyle = live ? '#a78eff' : '#7955c1'
      for (const [a, b] of links) {
        const start = point(a)
        const end = point(b)
        if (!start || !end) continue
        context.beginPath()
        context.moveTo(start[0], start[1])
        context.lineTo(end[0], end[1])
        context.stroke()
      }

      for (let i = 0; i < 33; i++) {
        const p = point(i)
        if (!p) continue
        const radius = i >= 11 && i <= 16 || i >= 23 && i <= 28 ? 3.8 : 2.4
        context.beginPath()
        context.arc(p[0], p[1], radius + 2.4, 0, Math.PI * 2)
        context.fillStyle = live ? '#9f82ff55' : '#966df93a'
        context.fill()
        context.beginPath()
        context.arc(p[0], p[1], radius, 0, Math.PI * 2)
        context.fillStyle = live ? '#9bece2' : '#b198f5'
        context.fill()
      }
    }
    frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); observer.disconnect() }
  }, [engine, videoRef])

  return <canvas ref={ref} className="skeleton-canvas" role="img" aria-label="Pose landmark and skeleton visualisation" />
}
