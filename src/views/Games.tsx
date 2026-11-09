import { useEffect, useRef, useState } from 'react'
import { ExternalLink, Loader2, Search, Sparkles, Swords } from 'lucide-react'
import { analyseGame } from '../lib/analysis'
import { Engine } from '../lib/engine'
import { PLATFORM_NAME, SPEED_NAME, type Speed } from '../lib/platforms'
import { getState, isBotGame, resetAll, update, useStore, type GameRecord } from '../lib/store'
import { ImportCard } from './Friends'
import type { View } from '../App'

const RESULT = { win: 'Victoria', loss: 'Derrota', draw: 'Tablas' } as const
const BATCH = 10

function title(g: GameRecord) {
  if (isBotGame(g)) return `Contra el bot nivel ${g.botLevel} (≈${g.botElo})`
  return `Contra ${g.opponent}${g.opponentRating ? ` (${g.opponentRating})` : ''}`
}

function where(g: GameRecord) {
  if (isBotGame(g)) return g.assisted ? 'Escaque · con ayudas' : 'Escaque'
  const speed = g.speed && g.speed in SPEED_NAME ? SPEED_NAME[g.speed as Speed] : g.speed
  return `${PLATFORM_NAME[g.source as 'lichess' | 'chesscom']}${speed ? ` · ${speed}` : ''}`
}

export function Games({ go }: { go: (v: View) => void }) {
  const s = useStore()
  const games = [...s.games].sort((a, b) => b.ts - a.ts)
  const pending = games.filter((g) => !g.analysis).slice(0, BATCH)
  const [batch, setBatch] = useState<{ done: number; total: number; part: number } | null>(null)
  const engine = useRef<Engine | null>(null)
  const [skippedMsg, setSkippedMsg] = useState('')

  useEffect(
    () => () => {
      engine.current?.terminate()
      engine.current = null
    },
    [],
  )

  const analyseAll = async () => {
    const queue = pending.map((g) => g.id)
    engine.current = new Engine()
    const mine = engine.current
    setBatch({ done: 0, total: queue.length, part: 0 })
    let skipped = 0
    try {
      for (let i = 0; i < queue.length; i++) {
        const g = getState().games.find((x) => x.id === queue[i])
        if (!g || g.analysis) continue
        try {
          const a = await analyseGame(g.pgn, g.color, mine, (d, t) =>
            setBatch({ done: i, total: queue.length, part: d / t }),
          )
          if (engine.current !== mine) return // has salido de la página
          update((st) => ({ ...st, games: st.games.map((x) => (x.id === g.id ? { ...x, analysis: a } : x)) }))
        } catch {
          skipped++ // PGN que no sabemos leer (p. ej. una posición inicial distinta): seguimos con la siguiente
        }
      }
    } finally {
      if (engine.current === mine) {
        mine.terminate()
        engine.current = null
        setBatch(null)
        setSkippedMsg(skipped ? `${skipped} ${skipped === 1 ? 'partida no se ha podido' : 'partidas no se han podido'} analizar.` : '')
      }
    }
  }

  return (
    <div className="page narrow">
      <header className="page-head">
        <p className="eyebrow">Historial</p>
        <h1>Tus partidas</h1>
      </header>

      {s.me.length > 0 && <ImportCard go={go} compact />}

      {pending.length > 0 && (
        <section className="card stack">
          {batch ? (
            <>
              <p className="muted">
                Analizando partida {batch.done + 1} de {batch.total}…
              </p>
              <div className="bar">
                <span style={{ width: `${((batch.done + batch.part) / batch.total) * 100}%` }} />
              </div>
              <p className="fine">Quédate en esta página hasta que acabe.</p>
            </>
          ) : (
            <div className="row-between">
              <p className="muted">
                {pending.length} {pending.length === 1 ? 'partida sin analizar' : 'partidas sin analizar'}
              </p>
              <button className="btn" onClick={analyseAll}>
                <Sparkles size={18} strokeWidth={1.5} /> {pending.length === 1 ? 'Analizarla' : 'Analizar todas'}
              </button>
            </div>
          )}
        </section>
      )}

      {skippedMsg && <p className="error">{skippedMsg}</p>}

      {games.length ? (
        <ul className="game-list">
          {games.map((g) => (
            <li key={g.id} className="card">
              <span className={`result-pill ${g.result}`}>{RESULT[g.result]}</span>
              <div>
                <p>
                  {title(g)} con {g.color === 'w' ? 'blancas' : 'negras'}
                </p>
                <p className="muted">
                  {new Date(g.ts).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} · {where(g)} ·{' '}
                  {g.reason}
                  {g.analysis?.accuracy != null ? ` · precisión ${Math.round(g.analysis.accuracy)}%` : ''}
                </p>
              </div>
              <div className="row">
                {g.url && (
                  <a className="icon-btn" href={g.url} target="_blank" rel="noreferrer" aria-label="Abrir la partida original">
                    <ExternalLink size={18} strokeWidth={1.5} />
                  </a>
                )}
                <button
                  className="btn"
                  onClick={() => go({ name: 'review', gameId: g.id })}
                  disabled={!!batch}
                  aria-label={g.analysis ? 'Ver análisis' : 'Analizar'}
                >
                  {batch && !g.analysis ? (
                    <Loader2 size={18} strokeWidth={1.5} className="spin" />
                  ) : (
                    <Search size={18} strokeWidth={1.5} />
                  )}{' '}
                  <span className="label">{g.analysis ? 'Ver análisis' : 'Analizar'}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card empty">
          <p className="muted">Todavía no tienes partidas.</p>
          <div className="row">
            <button className="btn primary" onClick={() => go({ name: 'play' })}>
              <Swords size={18} strokeWidth={1.5} /> Jugar contra el bot
            </button>
            <button className="btn" onClick={() => go({ name: 'friends' })}>
              Importar de Lichess o Chess.com
            </button>
          </div>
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
