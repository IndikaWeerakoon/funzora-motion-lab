import { Activity, AudioLines, Clock3, Gauge, PersonStanding, ScanLine, Timer, Video } from 'lucide-react'
import { useLab } from '../store/labStore'

export function Performance() {
  const stats = useLab((state) => state.metrics)
  const status = useLab((state) => state.tracking)
  const delegate = useLab((state) => state.delegate)
  const onMainThread = useLab((state) => state.onMainThread)
  const camera = useLab((state) => state.camera)
  const fps = (value: number) => value ? Math.round(value).toString() : '—'
  const ms = (value: number | null) => value === null ? '—' : Math.round(value).toString()
  const decimal = (value: number | null) => value === null ? '—' : value.toFixed(2)
  const items = [
    { name: 'Camera FPS', icon: Video, value: fps(stats.cameraFps), unit: 'fps' },
    { name: 'AI inference FPS', icon: AudioLines, value: fps(stats.inferenceFps), unit: 'fps' },
    { name: 'Rendering FPS', icon: Gauge, value: fps(stats.renderFps), unit: 'fps' },
    { name: 'Inference duration', icon: Timer, value: ms(stats.inferenceMs), unit: 'ms' },
    { name: 'Processing latency', icon: Clock3, value: ms(stats.latencyMs), unit: 'ms' },
    { name: 'Tracking confidence', icon: ScanLine, value: stats.confidence === null ? '—' : Math.round(stats.confidence * 100), unit: '%' },
    { name: 'Human detection', icon: PersonStanding, value: camera === 'on' ? (stats.humanDetected ? 'Detected' : 'Searching') : 'Idle' },
    { name: 'Tracking lost', icon: Activity, value: camera === 'on' ? (status === 'lost' ? 'Yes' : 'No') : '—' },
  ]
  const stability = [
    { name: 'Raw joint jitter', icon: Activity, value: decimal(stats.rawJitter), unit: '° RMS' },
    { name: 'Filtered joint jitter', icon: Activity, value: decimal(stats.poseJitter), unit: '° RMS' },
    { name: 'Foot lock error', icon: ScanLine, value: decimal(stats.footSlip), unit: 'stage cm' },
    { name: 'Planted feet', icon: PersonStanding, value: camera === 'on' ? stats.plantedFeet.toString() : '—' },
    { name: 'Rejected landmarks', icon: ScanLine, value: camera === 'on' ? stats.rejectedFrames.toString() : '—' },

  ]

  return <section className="performance" aria-labelledby="metrics-title">
    <div className="performance-title">
      <h2 id="metrics-title"><Activity size={19} aria-hidden="true" /> Performance</h2>
      <span className="backend"><i className={delegate ? 'active-dot' : 'status-dot'} />{delegate
        ? `${delegate} · ${onMainThread ? 'Main thread' : 'Worker'}` : 'Pose engine offline'}</span>
    </div>
    {[items, stability].map((group, index) => <dl className={index ? 'metrics stability' : 'metrics'}
      key={index} aria-label={index ? 'Motion stability' : 'Tracking performance'}>
      {group.map(({ name, icon: Icon, value, unit }) => <div className="metric" key={name}>
        <dt><Icon size={14} aria-hidden="true" /> {name}</dt>
        <dd>{value}{unit && value !== '—' && <span>{unit}</span>}</dd>
      </div>)}
    </dl>)}
  </section>
}
