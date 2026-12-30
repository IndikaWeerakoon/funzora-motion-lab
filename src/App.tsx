import { memo, useEffect, useRef, useState } from 'react'
import {
  Box, Camera, ChevronLeft, Expand, Grid2X2, Maximize, Minimize, ScanLine,
  ShieldCheck, Smile, Sparkles, Square, Video,
} from 'lucide-react'
import { useCamera } from './camera/useCamera'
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

  const cameraButton = <button className={`button ${running ? 'stop-button' : 'primary-button'}`} type="button"
    onClick={() => running ? camera.stop() : void camera.start()}>
    {running ? <Square size={15} aria-hidden="true" /> : <Video size={17} aria-hidden="true" />}
    {running ? 'Stop camera' : 'Start camera'}
  </button>
  const avatars = [
    { name: 'Leo', kind: 'Lion', preview: 'leo-preview.webp' },
    { name: 'Zora', kind: 'Tiger', preview: 'zora-preview.webp' },
    { name: 'Bop', kind: 'Robot', preview: 'bop-preview.webp' },
  ] as const

  return <div className={characterOnly ? 'app character-only' : 'app'}>
    <header className="topbar">
      {characterOnly ? <button ref={labButton} className="button" type="button" onClick={() => useLab.setState({ characterOnly: false })}>
        <ChevronLeft size={17} /> Lab view
      </button> : <div className="identity">
        <img src={`${import.meta.env.BASE_URL}favicon.png`} alt="" />
        <h1><span>Funzora</span> Motion Lab</h1>
      </div>}
      <div className="topbar-actions">
        <span className="privacy"><ShieldCheck size={15} /> On-device processing</span>
        {characterOnly ? cameraButton : <button ref={characterButton} className="button" type="button" onClick={() => useLab.setState({ characterOnly: true })}>
          <Expand size={16} /> Character only
        </button>}
        <button className="button" type="button" onClick={toggleFullscreen}>
          {fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
          {fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        </button>
      </div>
    </header>
    {(error || fullscreenError) && <p className="notice" role="alert">{error || fullscreenError}</p>}
    <main className="workspace">
      <aside className="tracking-sidebar surface" aria-label="Tracking" hidden={characterOnly}>
        <header className="surface-header"><h2><ScanLine size={17} /> Tracking</h2></header>
        <div className="tracking-content">
          <div className="section-label"><h3>Camera</h3><Status label={cameraLabel} active={cameraOpen} alert={cameraStatus === 'error'} /></div>
          <div className="camera-display">
            <video ref={camera.videoRef} muted playsInline autoPlay
              className={`${mirrored ? 'mirrored' : ''} ${cameraOpen ? 'visible-video' : ''}`} aria-label="Local webcam preview" />
            {cameraOpen && <span className="preview-live"><i /> LIVE</span>}
            {!cameraOpen && <div className="camera-placeholder">
              <Camera size={24} strokeWidth={1.5} aria-hidden="true" />
              <span>{busy ? 'Waiting for permission' : 'Preview off'}</span>
            </div>}
          </div>
          <div className="section-label"><h3>Skeleton</h3><span>33 landmarks{holistic && cameraOpen && ` · Hands ${palms}/2`}</span></div>
          <div className="skeleton-display"><SkeletonView engine={engine} videoRef={camera.videoRef} /></div>
          <Controls camera={camera} engine={engine} />
          {debug && <Performance />}
        </div>
        <div className="camera-action">{cameraButton}</div>
      </aside>

      <section className="stage surface" aria-label="3D character stage">
        <header className="surface-header">
          <h2><Box size={17} /> Viewport <span className="stage-character">{character}</span></h2>
          <Status label={trackingLabels[tracking]} active={tracking === 'tracking'} alert={tracking === 'lost'} />
        </header>
        <div className="character-display">
          <Stage engine={engine} />
          <div className="viewport-toolbar"><ExpressionControl /></div>
          {event && <div className="gesture-badge" key={event.time}><Sparkles size={19} /> {gestureLabels[event.gesture]}</div>}
        </div>
        <div className="stage-footer"><span><i /> {cameraLabel}</span><span>
          {tracking === 'calibrating' ? 'Stand still with your feet visible' :
            tracking === 'lost' ? 'Step back into view' :
            face === 'unavailable' ? 'Facial expressions unavailable' :
            cameraOpen && tracking !== 'tracking' ? 'Keep your whole body in frame' : 'Magic Mirror'}
        </span></div>
      </section>

      <aside className="library surface" aria-label="Character library" hidden={characterOnly}>
        <header className="surface-header"><h2><Grid2X2 size={17} /> Characters</h2><span className="library-count">{avatars.length}</span></header>
        <div className="avatar-list">
          {avatars.map(({ name, kind, preview }) => <button type="button" className="avatar-card" key={name}
            aria-pressed={name === character} onClick={() => useLab.setState({ character: name })}>
            <img src={`${import.meta.env.BASE_URL}characters/${preview}`} alt="" />
            <span className="avatar-meta"><strong>{name}</strong><span>{kind}</span></span>
          </button>)}
        </div>
      </aside>
    </main>
  </div>
}
