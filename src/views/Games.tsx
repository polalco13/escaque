import { Search, Swords } from 'lucide-react'
import { resetAll, useStore } from '../lib/store'
import type { View } from '../App'

const RESULT = { win: 'Victoria', loss: 'Derrota', draw: 'Tablas' } as const

export function Games({ go }: { go: (v: View) => void }) {
  const s = useStore()
  const games = [...s.games].reverse()
  return (
    <div className="page narrow">
      <header className="page-head">
        <p className="eyebrow">Historial</p>
        <h1>Tus partidas</h1>
      </header>
      {games.length ? (
        <ul className="game-list">
          {games.map((g) => (
            <li key={g.id} className="card">
              <span className={`result-pill ${g.result}`}>{RESULT[g.result]}</span>
              <div>
                <p>
                  Contra nivel {g.botLevel} (≈{g.botElo}) con {g.color === 'w' ? 'blancas' : 'negras'}
                </p>
                <p className="muted">
                  {new Date(g.ts).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} · {g.reason}
                  {g.analysis?.accuracy != null ? ` · precisión ${Math.round(g.analysis.accuracy)}%` : ''}
                </p>
              </div>
              <button className="btn" onClick={() => go({ name: 'review', gameId: g.id })}>
                <Search size={18} strokeWidth={1.5} /> {g.analysis ? 'Ver análisis' : 'Analizar'}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card empty">
          <p className="muted">Todavía no has jugado ninguna partida.</p>
          <button className="btn primary" onClick={() => go({ name: 'play' })}>
            <Swords size={18} strokeWidth={1.5} /> Jugar la primera
          </button>
        </div>
      )}
      <button
        className="btn ghost danger"
        onClick={() => confirm('¿Borrar todo tu progreso? No se puede deshacer.') && resetAll()}
      >
        Borrar mi progreso
      </button>
    </div>
  )
}
