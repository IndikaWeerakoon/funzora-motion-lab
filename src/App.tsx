import { memo, useEffect, useRef, useState } from 'react'
import {
  Camera, ChevronLeft, Expand, Grid2X2, Maximize, Minimize, ScanLine,
  ShieldCheck, Smile, Sparkles, Square, Video,
} from 'lucide-react'
import { useCamera } from './camera/useCamera'
import { Brand } from './components/Brand'
import { Controls } from './components/Controls'
import { Performance } from './components/Performance'
import { gestureLabels } from './gestures/recognizer'
import { MotionEngine } from './motion/MotionEngine'
import { CharacterStage } from './rendering/CharacterStage'
import { SkeletonView } from './rendering/SkeletonView'
import { useLab } from './store/labStore'

const Stage = memo(CharacterStage)

const trackingLabels = {
  idle: 'Standby',
  searching: 'Looking for a player',
  calibrating: 'Calibrating',
  tracking: 'Tracking live',
  lost: 'Tracking lost',
}

function Status({ label, active = false, alert = false }: { label: string; active?: boolean; alert?: boolean }) {
  return <span className="status" aria-live="polite" data-active={active} data-alert={alert}><i />{label}</span>
}

function ExpressionControl() {
  const enabled = useLab((state) => state.expressions)
  const face = useLab((state) => state.face)
  const label = { idle: 'Expressions', starting: 'Loading face…', searching: 'Looking for face',
    live: 'Face live', unavailable: 'Face unavailable' }[face]
  return <button type="button" aria-pressed={enabled} aria-label="Facial expressions"
    title={enabled ? 'Turn off facial expressions' : 'Mirror facial expressions'}
    className="expression-control" data-status={face}
    onClick={() => useLab.setState({ expressions: !enabled })}>
    <Smile size={16} aria-hidden="true" />
    <span>{enabled ? label : 'Face off'}</span>
  </button>
}

export default function App() {
  const [engine] = useState(() => new MotionEngine())
  const camera = useCamera(engine)
  const holistic = useLab((state) => state.holistic)
  const palms = useLab((state) => state.palms)
  const character = useLab((state) => state.character)
  const cameraStatus = useLab((state) => state.camera)
  const face = useLab((state) => state.face)
  const tracking = useLab((state) => state.tracking)
  const mirrored = useLab((state) => state.mirrored)
  const debug = useLab((state) => state.debug)
  const characterOnly = useLab((state) => state.characterOnly)
  const event = useLab((state) => state.event)
  const error = useLab((state) => state.error)
  const characterButton = useRef<HTMLButtonElement>(null)
  const labButton = useRef<HTMLButtonElement>(null)
  const previousMode = useRef(characterOnly)
  const [fullscreen, setFullscreen] = useState(false)
  const [fullscreenError, setFullscreenError] = useState('')
  const busy = cameraStatus === 'requesting' || cameraStatus === 'starting'
  const cameraOpen = cameraStatus === 'on' || cameraStatus === 'starting'
  const running = cameraOpen || busy
  const cameraLabel = cameraStatus === 'requesting' ? 'Awaiting permission' : cameraOpen ? 'Camera on' : 'Camera off'

  useEffect(() => {
    const timer = setInterval(() => engine.publish(performance.now()), 475)
    const onFullscreen = () => setFullscreen(!!document.fullscreenElement)
    const onKey = (key: KeyboardEvent) => {
      if (key.key === 'Escape' && !document.fullscreenElement) useLab.setState({ characterOnly: false })
    }
    document.addEventListener('fullscreenchange', onFullscreen)
    document.addEventListener('keydown', onKey)
    return () => {
      clearInterval(timer)
      document.removeEventListener('fullscreenchange', onFullscreen)
      document.removeEventListener('keydown', onKey)
    }
  }, [engine])

  useEffect(() => {
    if (previousMode.current !== characterOnly) {
      previousMode.current = characterOnly
      const button = characterOnly ? labButton : characterButton
      button.current?.focus()
    }
  }, [characterOnly])

  async function toggleFullscreen() {
    setFullscreenError('')
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setFullscreenError('Fullscreen is unavailable in this window.')
    }
  }

  return <div className={characterOnly ? 'app character-only' : 'app'}>
    <Brand />
    <main className="lab">
      <section className="intro" aria-labelledby="lab-title">
        <div>
          <span className="eyebrow"><Sparkles size={15} aria-hidden="true" /> Magic Mirror</span>
          <h1 id="lab-title">Motion <span>Lab</span></h1>
          <p>Move your body and bring a Funzora friend to life.</p>
        </div>
        <div className="intro-actions">
          <button ref={characterButton} className="button outline-button" type="button" onClick={() => useLab.setState({ characterOnly: true })}>
            <Expand size={17} aria-hidden="true" /> Character only
          </button>
          <button className="button outline-button" type="button" onClick={toggleFullscreen}>
            {fullscreen ? <Minimize size={17} aria-hidden="true" /> : <Maximize size={17} aria-hidden="true" />}
            {fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          </button>
        </div>
      </section>
      {fullscreenError && <p className="notice fullscreen-notice" role="alert">{fullscreenError}</p>}
      <div className="character-toolbar">
        <button ref={labButton} className="button outline-button" type="button" onClick={() => useLab.setState({ characterOnly: false })}>
          <ChevronLeft size={17} aria-hidden="true" /> Lab view
        </button>
        <div className="character-toolbar-actions">
          <Status label={cameraLabel} active={cameraOpen} />
          <button className="button outline-button" type="button" onClick={() => running ? camera.stop() : void camera.start()}>
            {running ? <Square size={15} aria-hidden="true" /> : <Video size={16} aria-hidden="true" />}
            {running ? 'Stop camera' : 'Start camera'}
          </button>
          <button className="button outline-button" type="button" onClick={toggleFullscreen}>
            {fullscreen ? <Minimize size={16} aria-hidden="true" /> : <Maximize size={16} aria-hidden="true" />}
            <span className="fullscreen-text">{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>
      <section className="workspace" aria-label="Motion monitors and character stage">
        <article className="panel camera-panel" aria-hidden={characterOnly}>
          <header className="panel-header">
            <h2><span className="panel-icon"><Video size={17} aria-hidden="true" /></span> Camera</h2>
            <Status label={cameraLabel} active={cameraOpen} alert={cameraStatus === 'error'} />
          </header>
          <div className="panel-display camera-display">
            <video ref={camera.videoRef} muted playsInline autoPlay
              className={`${mirrored ? 'mirrored' : ''} ${cameraOpen ? 'visible-video' : ''}`} aria-label="Local webcam preview" />
            {cameraOpen && <span className="preview-live"><i /> LIVE</span>}
            <div className="viewfinder" aria-hidden="true"><i /><i /><i /><i /></div>
            {!cameraOpen && <div className="camera-placeholder">
              <span className="camera-icon"><Camera size={29} strokeWidth={1.65} aria-hidden="true" /></span>
              <strong>{busy ? 'Waiting for permission' : 'Camera is off'}</strong>
              <span>{busy ? 'Allow access in your browser to continue.' : 'Start your camera to begin tracking.'}</span>
            </div>}
          </div>
          <footer className="panel-footer">
            <button className={`button ${running ? 'stop-button' : 'primary-button'}`} type="button" tabIndex={characterOnly ? -1 : 0}
              onClick={() => running ? camera.stop() : void camera.start()}>
              {running ? <Square size={15} aria-hidden="true" /> : <Video size={17} aria-hidden="true" />}
              {running ? 'Stop camera' : 'Start camera'}
            </button>
          </footer>
        </article>
        <article className="panel skeleton-panel" aria-hidden={characterOnly}>
          <header className="panel-header">
            <h2><span className="panel-icon blue"><ScanLine size={17} aria-hidden="true" /></span> Skeleton</h2>
            <Status label={tracking === 'tracking' ? 'Live' : tracking === 'lost' ? 'Lost' : tracking === 'calibrating' ? 'Calibrating' : 'Standby'}
              active={tracking === 'tracking'} alert={tracking === 'lost'} />
          </header>
          <div className="panel-display skeleton-display">
            <SkeletonView engine={engine} videoRef={camera.videoRef} />
          </div>
          <footer className="panel-footer skeleton-footer"><Grid2X2 size={15} aria-hidden="true" /> 33 body landmarks{holistic && cameraStatus === 'on' && ' · Hands ' + palms + '/2'}</footer>
        </article>
        <article className="panel character-panel">
          <header className="panel-header">
            <h2><span className="panel-icon pink"><Sparkles size={17} aria-hidden="true" /></span> 3D Character</h2>
            <Status label={trackingLabels[tracking]} active={tracking === 'tracking'} alert={tracking === 'lost'} />
          </header>
          <div className="panel-display character-display">
            <Stage engine={engine} />
            <div className="character-picker" role="group" aria-label="Choose a character">
              {(['Leo', 'Zora', 'Bop'] as const).map((name) =>
                <button type="button" key={name} aria-pressed={name === character}
                  onClick={() => useLab.setState({ character: name })}>{name}</button>)}
            </div>
            <ExpressionControl />
            {event && <div className="gesture-badge" key={event.time}><Sparkles size={19} aria-hidden="true" /> {gestureLabels[event.gesture]}</div>}
          </div>
          <footer className="panel-footer stage-footer"><Sparkles size={15} aria-hidden="true" />
            {cameraStatus === 'starting' ? 'Loading local pose tracking…' :
              face === 'unavailable' ? 'Facial expressions are unavailable. Body tracking can still run.' :
              face === 'live' && tracking !== 'tracking' ? 'Try a smile or a wink. Step back to mirror your whole body.' :
              tracking === 'calibrating' ? 'Stand comfortably and hold still for a moment.' :
              tracking === 'lost' ? `Step back into view so ${character} can find you.` :
              face === 'searching' ? 'Face the camera in good light and try moving a little closer.' :
              face === 'live' ? 'Try a wink, a big smile or a surprised face.' :
              tracking === 'tracking' ? 'Try waving, jumping or clapping for a surprise.' :
              'Once the camera is on, step back so your whole body fits.'}
          </footer>
        </article>
      </section>
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="lab-details">
        <Controls camera={camera} engine={engine} />
        {debug && <Performance />}
        <footer className="site-footer"><ShieldCheck size={15} aria-hidden="true" /> Camera footage is processed on this device and is never recorded or uploaded.</footer>
      </div>
    </main>
  </div>
}
