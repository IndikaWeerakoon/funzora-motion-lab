import { useCallback, useEffect, useRef, useState } from 'react'
import type { MotionEngine } from '../motion/MotionEngine'
import { useLab } from '../store/labStore'
import { startFaceStream } from '../tracking/faceStream'
import { WorkerClient } from '../tracking/workerClient'
import type { createTracker } from '../tracking/landmarker'

type CameraSession = {
  controller: AbortController
  stream?: MediaStream
  stopFrames?: () => void
  face?: ReturnType<typeof startFaceStream>
  worker?: WorkerClient
  main?: Awaited<ReturnType<typeof createTracker>>
}

function cameraError(error: unknown) {
  switch (error instanceof Error ? error.name : '') {
    case 'NotAllowedError': return 'Camera access was blocked. Allow camera access in your browser and macOS, then try again.'
    case 'NotFoundError': return 'No camera was found. Connect a camera and try again.'
    case 'NotReadableError': return 'The camera couldn’t start. Close other apps using it and try again.'
    case 'OverconstrainedError': return 'This camera is unavailable. Choose another camera and try again.'
    default: return error instanceof Error ? error.message : 'The camera could not start.'
  }
}

export function useCamera(engine: MotionEngine) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const active = useRef<CameraSession | null>(null)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [deviceId, setDeviceId] = useState('')

  const refreshDevices = useCallback(async () => {
    const media = navigator.mediaDevices
    if (media) setDevices((await media.enumerateDevices().catch(() => []))
      .filter((device) => device.kind === 'videoinput' && device.deviceId))
  }, [])

  const stop = useCallback(() => {
    const session = active.current
    active.current = null
    if (session) {
      session.controller.abort()
      session.stopFrames?.()
      session.worker?.close()
      session.face?.close()
      session.main?.close()
      session.stream?.getTracks().forEach((track) => track.stop())
    }
    if (videoRef.current) videoRef.current.srcObject = null
    engine.clearCamera()
    useLab.setState({ camera: 'off', palms: 0, face: 'idle', error: '' })
  }, [engine])

  useEffect(() => {
    void refreshDevices()
    navigator.mediaDevices?.addEventListener('devicechange', refreshDevices)
    window.addEventListener('pagehide', stop)
    return () => {
      navigator.mediaDevices?.removeEventListener('devicechange', refreshDevices)
      window.removeEventListener('pagehide', stop)
      stop()
    }
  }, [refreshDevices, stop])

  const start = async (selected = deviceId) => {
    stop()
    const video = videoRef.current
    if (!video || !navigator.mediaDevices) {
      useLab.setState({ camera: 'error', error: 'Open this app on localhost in a browser with webcam support.' })
      return
    }
    const session: CameraSession = { controller: new AbortController() }
    active.current = session
    const { signal } = session.controller
    const base = new URL(import.meta.env.BASE_URL, window.location.href).href

    const fail = (message: string) => {
      if (signal.aborted) return
      stop()
      useLab.setState({ camera: 'error', error: message })
    }

    let holistic = useLab.getState().holistic
    const useMainThread = async () => {
      session.worker?.close()
      session.worker = undefined
      const { createTracker } = await import('../tracking/landmarker')
      signal.throwIfAborted()
      const tracker = await createTracker(base, true)
      if (signal.aborted) {
        tracker.close()
        signal.throwIfAborted()
      }
      holistic = false
      useLab.setState({ holistic })
      session.main = tracker
      useLab.setState({ delegate: tracker.delegate, onMainThread: true })
    }

    try {
      useLab.setState({ camera: 'requesting' })
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          deviceId: selected ? { exact: selected } : undefined,
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 60 },
        },
      })
      if (signal.aborted) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      session.stream = stream
      stream.getVideoTracks()[0]?.addEventListener('ended', () => fail('The camera disconnected.'), { once: true })
      video.srcObject = stream
      useLab.setState({ camera: 'starting' })
      await video.play()
      if (signal.aborted) return
      void refreshDevices()

      try {
        if (!window.OffscreenCanvas || !window.createImageBitmap) throw new Error('Worker image processing is unavailable')
        session.worker = new WorkerClient(base)
        await session.worker.start(base, signal, holistic)
        if (signal.aborted) return
        useLab.setState({ delegate: session.worker.delegate })
      } catch (error) {
        if (signal.aborted) return
        console.warn('Pose worker could not start. Using the local CPU fallback.', error)
        await useMainThread()
      }

      if (signal.aborted) return
      useLab.setState({ camera: 'on', tracking: 'searching' })
      const configureFace = (enabled: boolean) => {
        session.face?.close()
        if (holistic) {
          engine.face.clear()
          useLab.setState({ face: enabled ? 'searching' : 'idle' })
          return
        }
        session.face = enabled ? startFaceStream(base, video, engine) : undefined
        if (!enabled) useLab.setState({ face: 'idle' })
      }
      configureFace(useLab.getState().expressions)
      const unsubscribe = useLab.subscribe((state, previous) => {
        if (state.expressions !== previous.expressions) configureFace(state.expressions)
      })
      signal.addEventListener('abort', unsubscribe, { once: true })
      let busy = false
      let lastVideoTime = -1
      let frameHandle = 0
      const nativeCallback = typeof video.requestVideoFrameCallback === 'function'
      const schedule = () => {
        frameHandle = nativeCallback ? video.requestVideoFrameCallback(onFrame) : requestAnimationFrame(onFrame)
      }
      const detect = async (capturedAt: number) => {
        try {
          if (session.worker) {
            try {
              const sample = await session.worker.detect(video, capturedAt, signal)
              if (sample && !signal.aborted) {
                const delegate = session.worker.delegate
                if (delegate !== useLab.getState().delegate) useLab.setState({ delegate })
                if (holistic && sample.palms !== useLab.getState().palms)
                  useLab.setState({ palms: sample.palms ?? 0 })
                if (holistic && useLab.getState().expressions) {
                  const now = performance.now()
                  if (now - capturedAt < 350) engine.face.accept(sample.expression ?? null, now)
                  const face = engine.face.isLive(now) ? 'live' : 'searching'
                  if (face !== useLab.getState().face) useLab.setState({ face })
                }
                engine.accept(sample)
              }
            } catch (error) {
              if (!signal.aborted) {
                console.warn('Pose worker stopped. Using the local CPU fallback.', error)
                const restartFace = holistic
                await useMainThread()
                if (restartFace) configureFace(useLab.getState().expressions)
              }
            }
          } else if (session.main) {
            const sample = await session.main.detect(video, capturedAt)
            if (sample && !signal.aborted) engine.accept(sample)
          }
        } catch {
          fail('Local pose tracking failed. Check that WebGL is enabled, then restart the camera.')
        } finally {
          busy = false
        }
      }
      const onFrame = (_now: number, metadata?: VideoFrameCallbackMetadata) => {
        if (signal.aborted) return
        schedule()
        if (video.readyState < 2 || video.currentTime === lastVideoTime) return
        lastVideoTime = video.currentTime
        engine.cameraFrame()
        const capturedAt = metadata?.captureTime ?? metadata?.presentationTime ?? performance.now()
        void session.face?.detect(capturedAt)
        if (busy) return
        busy = true
        void detect(capturedAt)
      }
      session.stopFrames = () => nativeCallback ? video.cancelVideoFrameCallback(frameHandle) : cancelAnimationFrame(frameHandle)
      schedule()
    } catch (error) {
      fail(session.stream
        ? 'The camera opened, but the local pose engine could not start. Reload in Chrome and check that WebGL is enabled.'
        : cameraError(error))
    }
  }

  const selectCamera = (id: string) => {
    setDeviceId(id)
    if (active.current) void start(id)
  }

  return { videoRef, devices, deviceId, selectCamera, start, stop }
}
