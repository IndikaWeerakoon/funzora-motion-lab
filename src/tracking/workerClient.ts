import type { Delegate, WorkerRequest, WorkerResponse } from './types'

const send = (worker: Worker, message: WorkerRequest, transfer: Transferable[] = []) =>
  worker.postMessage(message, transfer)

export class WorkerClient {
  readonly worker: Worker
  delegate: Delegate | null = null
  private hasCompletedFrame = false
  private pending: ((reason: Error) => void) | null = null

  constructor(base: string, kind: 'pose' | 'face' = 'pose') {
    this.worker = new Worker(new URL(`workers/${kind}.js`, base), { name: `funzora-${kind}` })
  }

  private request(message: WorkerRequest, signal: AbortSignal) {
    return new Promise<WorkerResponse>((resolve, reject) => {
      const finish = () => {
        clearTimeout(timer)
        this.worker.onmessage = this.worker.onerror = this.worker.onmessageerror = null
        signal.removeEventListener('abort', onAbort)
        this.pending = null
      }
      const fail = (error: Error) => { finish(); reject(error) }
      const onAbort = () => fail(new DOMException('Camera stopped', 'AbortError'))
      const timer = window.setTimeout(() => fail(new Error('Tracking worker timed out')), message.type === 'init' || !this.hasCompletedFrame ? 25000 : 5000)
      this.pending = fail
      signal.addEventListener('abort', onAbort, { once: true })
      this.worker.onerror = (event) => {
        event.preventDefault()
        fail(new Error(event.message || 'Tracking worker failed to load'))
      }
      this.worker.onmessageerror = () => fail(new Error('Could not read the tracking worker response'))
      this.worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
        finish()
        if (data.type === 'error') reject(new Error(data.message))
        else resolve(data)
      }
      try {
        signal.throwIfAborted()
        send(this.worker, message, message.type === 'frame' ? [message.bitmap] : [])
      } catch (error) {
        if (message.type === 'frame') message.bitmap.close()
        fail(error instanceof Error ? error : new Error(String(error)))
      }
    })
  }

  async start(base: string, signal: AbortSignal, holistic = false) {
    const response = await this.request({ type: 'init', base, holistic }, signal)
    if (response.type !== 'ready') throw new Error('Unexpected tracking worker response')
    this.delegate = response.delegate
  }

  private async infer(bitmap: ImageBitmap, capturedAt: number, signal: AbortSignal) {
    if (signal.aborted) {
      bitmap.close()
      return null
    }
    const response = await this.request({ type: 'frame', bitmap, capturedAt }, signal)
    this.hasCompletedFrame = true
    return response
  }

  async detectFace(bitmap: ImageBitmap, capturedAt: number, signal: AbortSignal) {
    const response = await this.infer(bitmap, capturedAt, signal)
    if (!response) return null
    if (response.type !== 'face') throw new Error('Unexpected expression response')
    return response.expression
  }

  async detect(video: HTMLVideoElement, capturedAt: number, signal: AbortSignal) {
    const response = await this.infer(await createImageBitmap(video), capturedAt, signal)
    if (!response) return null
    if (response.type !== 'pose') throw new Error('Unexpected tracking worker response')
    this.delegate = response.delegate
    return response.sample
  }

  close() {
    this.pending?.(new DOMException('Camera stopped', 'AbortError'))
    this.worker.terminate()
  }
}
