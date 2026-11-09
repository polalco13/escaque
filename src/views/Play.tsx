import { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Flag, Loader2, RotateCcw, Search, Swords } from 'lucide-react'
import { Board } from '../components/Board'
import { RevealParent } from '../components/Reveal'
import { Engine } from '../lib/engine'
import { BOTS, suggestedBot, type Bot } from '../lib/levels'
import { rate } from '../lib/rating'
import { estimate, getState, isBotGame, update, useStore, type GameRecord } from '../lib/store'

type Props = { onReview: (id: string) => void }
type ColorChoice = 'w' | 'b' | 'random'

// La partida en curso se guarda para retomarla si sales de la pantalla o se cierra la app
// (en el móvil pasa a menudo: un toque en otra pestaña, o iOS cierra la app en segundo plano).
const LIVE_KEY = 'escaque:live'
type Live = { pgn: string; color: 'w' | 'b'; botLevel: number }

function loadLive(): Live | null {
  try {
    const raw = localStorage.getItem(LIVE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function saveLive(l: Live | null) {
  try {
    if (l) localStorage.setItem(LIVE_KEY, JSON.stringify(l))
    else localStorage.removeItem(LIVE_KEY)
  } catch {
    /* sin almacenamiento: la partida solo vive en memoria */
  }
}

export function Play({ onReview }: Props) {
  const s = useStore()
  const est = estimate(s)
  const suggestion = suggestedBot(est?.r)
  const [bot, setBot] = useState<Bot>(suggestion)
  const [colorChoice, setColorChoice] = useState<ColorChoice>('w')
  const [phase, setPhase] = useState<'setup' | 'playing' | 'over'>('setup')
  const [color, setColor] = useState<'w' | 'b'>('w')
  const [fen, setFen] = useState(new Chess().fen())
  const [lastMove, setLastMove] = useState<[string, string] | null>(null)
  const [thinking, setThinking] = useState(false)
  const [record, setRecord] = useState<GameRecord | null>(null)
  const game = useRef(new Chess())
  const engine = useRef<Engine | null>(null)
  const token = useRef(0)
  // Las funciones asíncronas leen el color y el bot de aquí, no de un render antiguo.
  const current = useRef({ color, bot })
  current.current = { color, bot }

  const persist = () => {
    const { color, bot } = current.current
    saveLive({ pgn: game.current.pgn(), color, botLevel: bot.level })
  }

  const configureEngine = (b: Bot) =>
    engine.current!.configure(
      b.uciElo ? { UCI_LimitStrength: true, UCI_Elo: b.uciElo } : { UCI_LimitStrength: false, 'Skill Level': b.skill ?? 0 },
    )

  useEffect(() => {
    engine.current = new Engine()
    // ¿Había una partida a medias? La retomamos donde estaba.
    const live = loadLive()
    const liveBot = live && BOTS.find((b) => b.level === live.botLevel)
    if (live && liveBot) {
      try {
        const g = new Chess()
        g.loadPgn(live.pgn)
        game.current = g
        current.current = { color: live.color, bot: liveBot }
        const last = g.history({ verbose: true }).at(-1)
        /* eslint-disable react-hooks/set-state-in-effect -- restaurar el estado guardado al montar */
        setBot(liveBot)
        setColor(live.color)
        setFen(g.fen())
        setLastMove(last ? [last.from, last.to] : null)
        setPhase('playing')
        /* eslint-enable react-hooks/set-state-in-effect */
        const t = token.current
        configureEngine(liveBot).then(() => {
          if (t === token.current && g.turn() !== live.color) botMove(live.color)
        })
      } catch {
        saveLive(null)
      }
    }
    return () => {
      token.current++
      engine.current?.terminate()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const finish = (result: GameRecord['result'], reason: string) => {
    token.current++
    setThinking(false)
    saveLive(null)
    const g = game.current
    const { color, bot } = current.current
    const s = getState()
    let rating = s.game
    if (!s.games.some(isBotGame) && (s.testDone || s.puzzles.length > 0)) rating = { ...rating, r: s.puzzle.r, rd: 300 }
    const score = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0
    const after = rate(rating, bot.elo, 80, score)
    g.setHeader('White', color === 'w' ? 'Tú' : `Bot nivel ${bot.level}`)
    g.setHeader('Black', color === 'b' ? 'Tú' : `Bot nivel ${bot.level}`)
    const rec: GameRecord = {
      id: crypto.randomUUID(),
      ts: Date.now(),
      source: 'bot',
      color,
      botLevel: bot.level,
      botElo: bot.elo,
      result,
      reason,
      pgn: g.pgn(),
      ratingBefore: Math.round(rating.r),
      ratingAfter: Math.round(after.r),
    }
    update((st) => ({ ...st, game: after, games: [...st.games, rec] }))
    setRecord(rec)
    setPhase('over')
  }

  const checkEnd = (myColor: 'w' | 'b') => {
    const g = game.current
    if (!g.isGameOver()) return false
    if (g.isCheckmate()) finish(g.turn() === myColor ? 'loss' : 'win', 'Jaque mate')
    else if (g.isStalemate()) finish('draw', 'Rey ahogado')
    else if (g.isThreefoldRepetition()) finish('draw', 'Triple repetición')
    else if (g.isInsufficientMaterial()) finish('draw', 'Material insuficiente')
    else finish('draw', 'Regla de los 50 movimientos')
    return true
  }

  const botMove = async (myColor: 'w' | 'b') => {
    const t = token.current
    const { bot } = current.current
    setThinking(true)
    const g = game.current
    const started = Date.now()
    let uci: string | null
    const legal = g.moves({ verbose: true })
    if (bot.random && Math.random() < bot.random) {
      const m = legal[Math.floor(Math.random() * legal.length)]
      uci = m.from + m.to + (m.promotion ?? '')
    } else {
      const go = bot.uciElo ? 'movetime 500' : `depth ${bot.depth}`
      uci = (await engine.current!.search(g.fen(), go)).best
    }
    // Una pausa mínima para que la jugada del bot no aparezca de golpe.
    await new Promise((r) => setTimeout(r, Math.max(0, 450 - (Date.now() - started))))
    if (t !== token.current) return
    setThinking(false)
    if (!uci) return
    try {
      const m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      setFen(g.fen())
      setLastMove([m.from, m.to])
    } catch {
      return
    }
    if (!checkEnd(myColor)) persist()
  }

  const start = async () => {
    const c = colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice
    const t = ++token.current
    game.current = new Chess()
    setColor(c)
    current.current.color = c
    setFen(game.current.fen())
    setLastMove(null)
    setRecord(null)
    setPhase('playing')
    current.current = { color: c, bot }
    persist()
    await configureEngine(bot)
    // Si mientras se configuraba el motor te has rendido o has empezado otra, no movemos.
    if (t !== token.current) return
    if (c === 'b') botMove(c)
  }

  const onMove = (from: string, to: string) => {
    const g = game.current
    if (thinking || g.turn() !== color) return false
    try {
      const m = g.move({ from, to, promotion: 'q' })
      setFen(g.fen())
      setLastMove([m.from, m.to])
    } catch {
      return false
    }
    if (!checkEnd(color)) {
      persist()
      botMove(color)
    }
    return true
  }

  const moves = game.current.history()
  const pairs: [string, string?][] = []
  for (let i = 0; i < moves.length; i += 2) pairs.push([moves[i], moves[i + 1]])

  if (phase === 'setup') {
    return (
      <div className="page narrow">
        <header className="page-head">
          <p className="eyebrow">Jugar</p>
          <h1>Elige rival</h1>
          <p className="muted">
            Te recomendamos el <strong>nivel {suggestion.level}</strong>: un poco por encima de tu nivel estimado. Ganar
            debería costarte.
          </p>
        </header>
        <div className="bot-grid">
          {BOTS.map((b) => (
            <button
              key={b.level}
              className={`bot ${b.level === bot.level ? 'is-active' : ''}`}
              onClick={() => setBot(b)}
            >
              <span className="bot-level">{b.level}</span>
              <span className="bot-elo">≈{b.elo}</span>
              {b.level === suggestion.level && <span className="bot-tag">Para ti</span>}
            </button>
          ))}
        </div>
        <div className="segmented" role="radiogroup" aria-label="Color">
          {(
            [
              ['w', 'Blancas'],
              ['random', 'Al azar'],
              ['b', 'Negras'],
            ] as const
          ).map(([v, label]) => (
            <button key={v} role="radio" aria-checked={colorChoice === v} onClick={() => setColorChoice(v)}>
              {label}
            </button>
          ))}
        </div>
        <button className="btn primary big" onClick={start}>
          <Swords size={20} strokeWidth={1.5} /> Empezar partida
        </button>
        <p className="fine">El Elo de cada nivel es aproximado: Stockfish no juega exactamente como una persona.</p>
      </div>
    )
  }

  const before = record?.ratingBefore ?? 0
  const after = record?.ratingAfter ?? 0
  const resultText = record
    ? record.result === 'win'
      ? 'Has ganado'
      : record.result === 'loss'
        ? 'Has perdido'
        : 'Tablas'
    : ''

  return (
    <div className="play">
      <div className="play-board">
        <div className="player-tag">
          <span className="dot" data-color={color === 'w' ? 'b' : 'w'} /> Bot nivel {bot.level} · ≈{bot.elo}
          {thinking && (
            <span className="thinking">
              <Loader2 size={16} strokeWidth={1.5} className="spin" /> pensando
            </span>
          )}
        </div>
        <Board
          fen={fen}
          orientation={color === 'w' ? 'white' : 'black'}
          onMove={onMove}
          interactive={phase === 'playing' && !thinking}
          lastMove={lastMove}
        />
        <div className="player-tag">
          <span className="dot" data-color={color} /> Tú
          {phase === 'playing' && !thinking && game.current.turn() === color && <span className="your-turn">te toca</span>}
        </div>
        {phase === 'playing' && <MoveStrip moves={moves} empty={color === 'w' ? 'Empiezas tú.' : 'Empieza el bot.'} />}
      </div>
      <aside className={`play-side card ${phase === 'playing' ? 'is-playing' : ''}`}>
        {phase === 'over' && record ? (
          <div className="result">
            <RevealParent />
            <p className="eyebrow">{record.reason}</p>
            <h2 className={`result-title ${record.result}`}>{resultText}</h2>
            <p className="muted">
              Rating contra el bot: {before} → <strong>{after}</strong>{' '}
              <span className={after >= before ? 'up' : 'down'}>
                ({after >= before ? '+' : ''}
                {after - before})
              </span>
            </p>
            <button className="btn primary" onClick={() => onReview(record.id)}>
              <Search size={18} strokeWidth={1.5} /> Analizar la partida
            </button>
            <button className="btn" onClick={() => setPhase('setup')}>
              <RotateCcw size={18} strokeWidth={1.5} /> Otra partida
            </button>
          </div>
        ) : (
          <>
            <p className="eyebrow desktop-only">Jugadas</p>
            <ol className="move-list">
              {pairs.map(([w, b], i) => (
                <li key={i}>
                  <span className="n">{i + 1}.</span>
                  <span>{w}</span>
                  <span>{b ?? ''}</span>
                </li>
              ))}
              {!pairs.length && <li className="muted">{color === 'w' ? 'Empiezas tú.' : 'Empieza el bot.'}</li>}
            </ol>
            <button className="btn ghost" onClick={() => finish('loss', 'Abandono')}>
              <Flag size={18} strokeWidth={1.5} /> Rendirse
            </button>
          </>
        )}
      </aside>
    </div>
  )
}

/** En el móvil: las últimas jugadas en una tira horizontal bajo el tablero. */
function MoveStrip({ moves, empty }: { moves: string[]; empty: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollTo({ left: ref.current.scrollWidth })
  }, [moves.length])
  return (
    <div className="move-strip" ref={ref} aria-label="Jugadas">
      {moves.length ? (
        moves.map((m, i) => (
          <span key={i}>
            {i % 2 === 0 ? `${i / 2 + 1}. ` : ''}
            {m}
          </span>
        ))
      ) : (
        <span>{empty}</span>
      )}
    </div>
  )
}
