import { Bug, ChevronDown, FlipHorizontal2, RotateCcw, ScanLine, SlidersHorizontal, Video } from 'lucide-react'
import { useLab } from '../store/labStore'
import type { MotionEngine } from '../motion/MotionEngine'
import type { useCamera } from '../camera/useCamera'

export function Controls({ camera, engine }: { camera: ReturnType<typeof useCamera>; engine: MotionEngine }) {
  const holistic = useLab((state) => state.holistic)
  const mirrored = useLab((state) => state.mirrored)
  const smoothing = useLab((state) => state.smoothing)
  const debug = useLab((state) => state.debug)
  const status = useLab((state) => state.camera)
  return <section className="controls" aria-label="Motion controls">
    <div className="control-group">
      <label className="control-title" htmlFor="camera-device"><Video size={16} aria-hidden="true" /> Camera source</label>
      <div className="select-wrap">
        <select id="camera-device" value={camera.deviceId} onChange={(event) => camera.selectCamera(event.target.value)}>
          <option value="">Default camera</option>
          {camera.devices.map((device, index) =>
            <option key={device.deviceId} value={device.deviceId}>{device.label || `Camera ${index + 1}`}</option>)}
        </select>
        <ChevronDown size={15} aria-hidden="true" />
      </div>
    </div>
    <div className="control-group">
      <label className="control-title" htmlFor="tracker"><ScanLine size={16} /> Tracker</label>
      <div className="select-wrap">
        <select id="tracker" value={holistic ? 'holistic' : 'lite'}
          disabled={status !== 'off' && status !== 'error'}
          title="Stop the camera to change tracker"
          onChange={event => useLab.setState({ holistic: event.target.value === 'holistic' })}>
          <option value="holistic">Holistic</option>
          <option value="lite">Pose + Face</option>
        </select>
        <ChevronDown size={15} aria-hidden="true" />
      </div>
    </div>
    <div className="control-group">
      <label className="control-title" htmlFor="smoothing"><SlidersHorizontal size={16} aria-hidden="true" /> Motion smoothing</label>
      <div className="range-wrap">
        <input id="smoothing" type="range" min="0" max="100" value={Math.round(smoothing * 100)}
          onChange={(event) => useLab.setState({ smoothing: Number(event.target.value) / 100 })} />
        <output htmlFor="smoothing">{Math.round(smoothing * 100)}%</output>
      </div>
    </div>
    <div className="control-actions">
      <button className="button toggle-button" type="button" aria-pressed={mirrored} onClick={() => {
        useLab.setState({ mirrored: !mirrored })
        engine.resetPose()
      }}><FlipHorizontal2 size={16} aria-hidden="true" /> Mirror <span className="toggle-light" /></button>
      <button className="button subtle-button" type="button" disabled={status !== 'on'} onClick={() => engine.recalibrate()}>
        <ScanLine size={16} aria-hidden="true" /> Recalibrate
      </button>
      <button className="button subtle-button" type="button" onClick={() => engine.resetPose()}>
        <RotateCcw size={15} aria-hidden="true" /> Reset character
      </button>
      <button className="button toggle-button" type="button" aria-pressed={debug} onClick={() => useLab.setState({ debug: !debug })}>
        <Bug size={16} aria-hidden="true" /> Debug <span className="toggle-light" />
      </button>
    </div>
  </section>
}
