import { ScanLine, ShieldCheck } from 'lucide-react'

export function Brand() {
  return <header className="site-header">
    <div className="header-inner">
      <div className="brand">
        <img src={`${import.meta.env.BASE_URL}funzora.webp`} width="162" height="54" alt="Funzora" />
        <span className="tagline">More than just play.</span>
        <div className="brand-divider" />
        <span className="lab-label"><ScanLine size={16} aria-hidden="true" /> Motion Lab</span>
      </div>
      <div className="private"><ShieldCheck size={15} aria-hidden="true" /> On-device processing</div>
    </div>
  </header>
}
