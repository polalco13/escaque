import { ArrowLeft, Trash2, Volume2, VolumeX } from 'lucide-react'
import { SyncCard } from '../components/SyncCard'
import { resetAll } from '../lib/store'
import { setSoundEnabled, useSoundEnabled } from '../lib/sound'

/** Lo que no es entrenar: sonido, progreso en la nube y borrar el progreso. */
export function Settings({ onBack }: { onBack: () => void }) {
  const sound = useSoundEnabled()
  return (
    <div className="page narrow">
      <header className="page-head">
        <button className="btn ghost back" onClick={onBack}>
          <ArrowLeft size={18} strokeWidth={1.5} /> Inicio
        </button>
        <h1>Ajustes</h1>
      </header>

      <section className="card setting-row">
        {sound ? <Volume2 size={22} strokeWidth={1.5} /> : <VolumeX size={22} strokeWidth={1.5} />}
        <div className="setting-main">
          <strong>Sonidos</strong>
          <span className="muted">Al mover, capturar, acertar y fallar. Respeta el modo silencio del iPhone.</span>
        </div>
        <button
          className="switch"
          role="switch"
          aria-checked={sound}
          aria-label="Sonidos"
          onClick={() => setSoundEnabled(!sound)}
        >
          <span />
        </button>
      </section>

      <SyncCard />

      <section className="card stack">
        <p className="eyebrow">Empezar de cero</p>
        <p className="muted">Borra tus puzzles, partidas, repasos y racha en este dispositivo (y en la nube, si está activada).</p>
        <button
          className="btn ghost danger"
          onClick={() => confirm('¿Borrar todo tu progreso? No se puede deshacer.') && resetAll()}
        >
          <Trash2 size={18} strokeWidth={1.5} /> Borrar mi progreso
        </button>
      </section>
    </div>
  )
}
