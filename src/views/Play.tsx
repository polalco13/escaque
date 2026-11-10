import { useEffect, useRef, useState } from 'react'
import { Chess, type Move } from 'chess.js'
import { AlertTriangle, Eye, Flag, Lightbulb, Loader2, RotateCcw, Search, Swords, Undo2 } from 'lucide-react'
import { Board } from '../components/Board'
import { play as sound } from '../lib/sound'
import { Focus } from '../components/Focus'
import { materialOf } from '../lib/material'
import { Explain } from '../components/Explain'
import { RevealParent } from '../components/Reveal'
import { uciToSan, winPct } from '../lib/analysis'
import { Engine } from '../lib/engine'
import { BOTS, suggestedBot, type Bot } from '../lib/levels'
import { rate } from '../lib/rating'
import { estimate, getState, isRatedBotGame, update, useStore, type GameRecord } from '../lib/store'
import { fig } from '../lib/notation'
import { addXp, XP } from '../lib/xp'

type Props = { onReview: (id: string) => void; onBack: () => void }
type ColorChoice = 'w' | 'b' | 'random'

// La partida en curso se guarda para retomarla si sales de la pantalla o se cierra la app
// (en el móvil pasa a menudo: un toque en otra pestaña, o iOS cierra la app en segundo plano).
const LIVE_KEY = 'escaque:live'
type Live = { pgn: string; color: 'w' | 'b'; botLevel: number; assisted?: boolean }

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

/** Caída de probabilidad de ganar a partir de la que el entrenador avisa (un «error» o peor). */
const WARN_LOSS = 10

type Hint = {
  fen: string
  text: string
  from?: string
  /** La jugada que se sugirió en el primer paso: el segundo la reutiliza para no contradecirse. */
  uci?: string
  arrow?: { from: string; to: string; color: string }
}
type Warning = { san: string; uci: string; fenBefore: string; loss: number; bestUci: string | null; bestSan: string | null }

export function Play({ onReview, onBack }: Props) {
  const s = useStore()
  const est = estimate(s)
  const suggestion = suggestedBot(est?.r)
  const [bot, setBot] = useState<Bot>(suggestion)
  const [colorChoice, setColorChoice] = useState<ColorChoice>('w')
  const [assistedChoice, setAssistedChoice] = useState(false)
  const [phase, setPhase] = useState<'setup' | 'playing' | 'over'>('setup')
  const [color, setColor] = useState<'w' | 'b'>('w')
  const [assisted, setAssisted] = useState(false)
  const [fen, setFen] = useState(new Chess().fen())
  const [lastMove, setLastMove] = useState<[string, string] | null>(null)
  const [thinking, setThinking] = useState(false)
  const [checking, setChecking] = useState(false)
  const [hint, setHint] = useState<Hint | null>(null)
  const [hintBusy, setHintBusy] = useState(false)
  const [warning, setWarning] = useState<Warning | null>(null)
  /** Primer toque en «Rendirse»: hay que tocar otra vez para confirmar (un dedo mal puesto no pierde la partida). */
  const [confirmResign, setConfirmResign] = useState(false)
  useEffect(() => {
    if (!confirmResign) return
    const t = setTimeout(() => setConfirmResign(false), 3000)
    return () => clearTimeout(t)
  }, [confirmResign])
  /** Ayuda pedida en una partida puntuada: esperamos a que confirmes. */
  const [pendingAid, setPendingAid] = useState<'hint' | 'threat' | null>(null)
  const [record, setRecord] = useState<GameRecord | null>(null)
  const game = useRef(new Chess())
  const engine = useRef<Engine | null>(null)
  /** Stockfish a plena fuerza para las pistas y los avisos (el del bot juega limitado). */
  const coach = useRef<Engine | null>(null)
  const token = useRef(0)
  // Las funciones asíncronas leen el estado de aquí, no de un render antiguo.
  const current = useRef({ color, bot, assisted })
  current.current = { color, bot, assisted }

  const persist = () => {
    const { color, bot, assisted } = current.current
    saveLive({ pgn: game.current.pgn(), color, botLevel: bot.level, assisted })
  }

  const configureEngine = (b: Bot) =>
    engine.current!.configure(
      b.uciElo ? { UCI_LimitStrength: true, UCI_Elo: b.uciElo } : { UCI_LimitStrength: false, 'Skill Level': b.skill ?? 0 },
    )

  useEffect(() => {
    engine.current = new Engine()
    coach.current = new Engine()
    // ¿Había una partida a medias? La retomamos donde estaba.
    const live = loadLive()
    const liveBot = live && BOTS.find((b) => b.level === live.botLevel)
    if (live && liveBot) {
      try {
        const g = new Chess()
        g.loadPgn(live.pgn)
        game.current = g
        current.current = { color: live.color, bot: liveBot, assisted: !!live.assisted }
        const last = g.history({ verbose: true }).at(-1)
        /* eslint-disable react-hooks/set-state-in-effect -- restaurar el estado guardado al montar */
        setBot(liveBot)
        setColor(live.color)
        setAssisted(!!live.assisted)
        setFen(g.fen())
        setLastMove(last ? [last.from, last.to] : null)
        setPhase('playing')
        /* eslint-enable react-hooks/set-state-in-effect */
        const t = token.current
        configureEngine(liveBot).then(() => {
          if (t !== token.current || g.turn() === live.color) return
          // Con ayudas, tu última jugada quizá no se llegó a revisar (o tenías el aviso abierto).
          const last = g.history({ verbose: true }).at(-1)
          if (live.assisted && last && last.color === live.color) reviewMove(last.before, last)
          else botMove(live.color)
        })
      } catch {
        saveLive(null)
      }
    }
    const tok = token
    return () => {
      tok.current++
      engine.current?.terminate()
      coach.current?.terminate()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const finish = (result: GameRecord['result'], reason: string) => {
    token.current++
    setThinking(false)
    setChecking(false)
    setWarning(null)
    setHint(null)
    setHintBusy(false)
    setPendingAid(null)
    saveLive(null)
    const g = game.current
    const { color, bot, assisted } = current.current
    const s = getState()
    let rating = s.game
    if (!s.games.some(isRatedBotGame) && (s.testDone || s.puzzles.length > 0)) rating = { ...rating, r: s.puzzle.r, rd: 300 }
    const score = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0
    // Con ayudas no cuenta: el rating no se toca.
    const after = assisted ? rating : rate(rating, bot.elo, 80, score)
    g.setHeader('White', color === 'w' ? 'Tú' : `Bot nivel ${bot.level}`)
    g.setHeader('Black', color === 'b' ? 'Tú' : `Bot nivel ${bot.level}`)
    const rec: GameRecord = {
      id: crypto.randomUUID(),
      ts: Date.now(),
      source: 'bot',
      assisted: assisted || undefined,
      color,
      botLevel: bot.level,
      botElo: bot.elo,
      result,
      reason,
      pgn: g.pgn(),
      ratingBefore: assisted ? undefined : Math.round(rating.r),
      ratingAfter: assisted ? undefined : Math.round(after.r),
    }
    update((st) => ({ ...st, ...(assisted ? {} : { game: after }), games: [...st.games, rec] }))
    setRecord(rec)
    // Una partida abandonada nada más empezar no da XP.
    if (g.history().length >= 10 || reason !== 'Abandono')
      addXp(XP.gamePlayed + (result === 'win' ? XP.gameWon : result === 'draw' ? XP.gameDrawn : 0))
    sound(result === 'win' ? 'win' : result === 'loss' ? 'bad' : 'good')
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
    setAssisted(assistedChoice)
    setFen(game.current.fen())
    setLastMove(null)
    setRecord(null)
    setHint(null)
    setHintBusy(false)
    setPendingAid(null)
    setWarning(null)
    setPhase('playing')
    current.current = { color: c, bot, assisted: assistedChoice }
    persist()
    await configureEngine(bot)
    // Si mientras se configuraba el motor te has rendido o has empezado otra, no movemos.
    if (t !== token.current) return
    if (c === 'b') botMove(c)
  }

  /** Con ayudas: antes de que responda el bot, el entrenador mira si tu jugada ha sido un error. */
  const reviewMove = async (fenBefore: string, m: Move) => {
    const t = token.current
    setChecking(true)
    const c = coach.current!
    const before = await c.search(fenBefore, 'depth 12')
    const after = await c.search(game.current.fen(), 'depth 12')
    if (t !== token.current) return
    setChecking(false)
    const pov = m.color === 'w' ? 1 : -1
    const uci = m.from + m.to + (m.promotion ?? '')
    const loss = uci === before.best ? 0 : Math.max(0, winPct(pov * before.cp) - winPct(pov * after.cp))
    if (loss >= WARN_LOSS) {
      setWarning({ san: m.san, uci, fenBefore, loss, bestUci: before.best, bestSan: uciToSan(fenBefore, before.best) })
      return
    }
    botMove(current.current.color)
  }

  const onMove = (from: string, to: string) => {
    const g = game.current
    if (thinking || checking || warning || g.turn() !== color) return false
    const fenBefore = g.fen()
    let m: Move
    try {
      m = g.move({ from, to, promotion: 'q' })
    } catch {
      return false
    }
    setFen(g.fen())
    setLastMove([m.from, m.to])
    setHint(null)
    setPendingAid(null)
    if (!checkEnd(color)) {
      persist()
      if (assisted) reviewMove(fenBefore, m)
      else botMove(color)
    }
    return true
  }

  /** En una partida puntuada, la primera ayuda pide confirmación (deja de contar para el Elo). */
  const allowAids = (kind: 'hint' | 'threat') => {
    if (current.current.assisted) return true
    setPendingAid(kind)
    return false
  }

  const confirmAids = () => {
    const kind = pendingAid
    current.current.assisted = true
    setAssisted(true)
    setPendingAid(null)
    persist()
    if (kind === 'hint') askHint()
    else if (kind === 'threat') askThreat()
  }

  /** Pista en dos pasos: primero qué pieza mover; si la vuelves a pedir, la jugada entera. */
  const askHint = async () => {
    if (!allowAids('hint')) return
    const f = game.current.fen()
    // Segundo paso: la misma jugada del primero, sin volver a calcular (podría elegir otra pieza).
    if (hint?.fen === f && hint.uci && !hint.arrow) {
      const u = hint.uci
      setHint({
        fen: f,
        text: `La mejor jugada es ${uciToSan(f, u)}.`,
        uci: u,
        arrow: { from: u.slice(0, 2), to: u.slice(2, 4), color: 'rgba(127,194,138,.9)' },
      })
      return
    }
    const t = token.current
    setHintBusy(true)
    const { best } = await coach.current!.search(f, 'depth 14')
    if (t !== token.current) return
    setHintBusy(false)
    if (!best || game.current.fen() !== f) return
    setHint({ fen: f, text: 'Mueve la pieza marcada. Si no ves dónde, pide otra pista.', from: best.slice(0, 2), uci: best })
  }

  /** ¿Qué haría el rival si le tocara mover ahora? Solo es «amenaza» si te haría mucho daño. */
  const askThreat = async () => {
    if (!allowAids('threat')) return
    const g = game.current
    const f = g.fen()
    if (g.inCheck()) {
      setHint({ fen: f, text: 'Estás en jaque: lo primero es salir del jaque.' })
      return
    }
    const parts = f.split(' ')
    parts[1] = parts[1] === 'w' ? 'b' : 'w'
    parts[3] = '-'
    const flipped = parts.join(' ')
    try {
      new Chess(flipped)
    } catch {
      setHint({ fen: f, text: 'No se puede calcular la amenaza en esta posición.' })
      return
    }
    const t = token.current
    setHintBusy(true)
    const now = await coach.current!.search(f, 'depth 12')
    const free = await coach.current!.search(flipped, 'depth 12')
    // Si mientras tanto te has rendido o ha empezado otra partida, esta respuesta ya no vale.
    if (t !== token.current) return
    setHintBusy(false)
    if (game.current.fen() !== f || !free.best) {
      if (!free.best) setHint({ fen: f, text: 'El rival no tiene ninguna amenaza clara.' })
      return
    }
    const pov = current.current.color === 'w' ? 1 : -1
    // Cuánto bajaría tu probabilidad de ganar si el rival pudiera mover dos veces seguidas.
    const drop = winPct(pov * now.cp) - winPct(pov * free.cp)
    const san = uciToSan(flipped, free.best) ?? ''
    let what = ''
    try {
      const m = new Chess(flipped).move({ from: free.best.slice(0, 2), to: free.best.slice(2, 4), promotion: free.best[4] })
      what = m.san.includes('#') ? ' (¡mate!)' : m.captured ? ' (te come una pieza)' : m.san.includes('+') ? ' (jaque)' : ''
    } catch {
      /* jugada no válida en la posición girada: sin detalle */
    }
    setHint(
      drop >= 12
        ? {
            fen: f,
            text: `¡Ojo! El rival amenaza ${san}${what}. Busca una jugada que lo impida.`,
            arrow: { from: free.best.slice(0, 2), to: free.best.slice(2, 4), color: 'rgba(228,107,93,.85)' },
          }
        : {
            fen: f,
            text: `No hay amenazas serias. Si pudiera mover, el rival jugaría ${san}${what}, pero no te hace daño. Juega tu plan.`,
            arrow: { from: free.best.slice(0, 2), to: free.best.slice(2, 4), color: 'rgba(160,160,150,.6)' },
          },
    )
  }

  const undoMistake = () => {
    const g = game.current
    g.undo()
    const last = g.history({ verbose: true }).at(-1)
    setFen(g.fen())
    setLastMove(last ? [last.from, last.to] : null)
    const w = warning
    setWarning(null)
    persist()
    if (w?.bestUci)
      setHint({
        fen: g.fen(),
        text: 'Jugada deshecha. La pieza marcada tiene la mejor jugada: piensa por qué antes de moverla (o pide otra pista).',
        from: w.bestUci.slice(0, 2),
        uci: w.bestUci,
      })
  }

  const keepMistake = () => {
    setWarning(null)
    botMove(current.current.color)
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
        <div className="segmented two" role="radiogroup" aria-label="Tipo de partida">
          <button role="radio" aria-checked={!assistedChoice} onClick={() => setAssistedChoice(false)}>
            Cuenta para el Elo
          </button>
          <button role="radio" aria-checked={assistedChoice} onClick={() => setAssistedChoice(true)}>
            Con ayudas
          </button>
        </div>
        <p className="fine">
          {assistedChoice
            ? 'Con ayudas tienes pistas, ves qué amenaza el rival y te avisamos si cometes un error, con opción a deshacer. No cuenta para tu Elo.'
            : 'Cuenta para tu Elo. Si en mitad de la partida pides una pista, deja de contar.'}
        </p>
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
  const myTurn = phase === 'playing' && !thinking && !checking && !warning && game.current.turn() === color
  const activeHint = hint && hint.fen === fen ? hint : null
  const material = materialOf(fen)
  const botColor = color === 'w' ? 'b' : 'w'

  return (
    <div className="play">
      <Focus title={`Bot nivel ${bot.level} · ≈${bot.elo}`} onBack={onBack} />
      <div className="play-board">
        <div className="player-tag">
          <span className="dot" data-color={botColor} /> Bot nivel {bot.level}
          <Captured pieces={material[botColor]} diff={botColor === 'w' ? material.diff : -material.diff} color={color} />
          {thinking && (
            <span className="thinking">
              <Loader2 size={16} strokeWidth={1.5} className="spin" /> pensando
            </span>
          )}
          {checking && (
            <span className="thinking">
              <Loader2 size={16} strokeWidth={1.5} className="spin" /> revisando tu jugada
            </span>
          )}
        </div>
        <Board
          fen={fen}
          orientation={color === 'w' ? 'white' : 'black'}
          onMove={onMove}
          interactive={phase === 'playing' && !thinking && !checking && !warning}
          lastMove={lastMove}
          highlights={activeHint?.from ? [activeHint.from] : []}
          arrows={
            warning?.bestUci
              ? [{ startSquare: warning.bestUci.slice(0, 2), endSquare: warning.bestUci.slice(2, 4), color: 'rgba(127,194,138,.9)' }]
              : activeHint?.arrow
                ? [{ startSquare: activeHint.arrow.from, endSquare: activeHint.arrow.to, color: activeHint.arrow.color }]
                : []
          }
        />
        <div className="player-tag">
          <span className="dot" data-color={color} /> Tú
          <Captured pieces={material[color]} diff={color === 'w' ? material.diff : -material.diff} color={botColor} />
          {assisted && phase === 'playing' && <span className="chip aid-chip">con ayudas</span>}
          {myTurn && <span className="your-turn">te toca</span>}
        </div>
        {phase === 'playing' && <MoveStrip moves={moves} empty={color === 'w' ? 'Empiezas tú.' : 'Empieza el bot.'} />}
        {warning && (
          <div className="coach-warning card">
            <RevealParent />
            <p className="coach-title">
              <AlertTriangle size={20} strokeWidth={1.5} /> Cuidado con {fig(warning.san)}
            </p>
            <p className="muted">
              Esa jugada te quita un {Math.round(warning.loss)}% de probabilidad de ganar.
              {warning.bestSan ? ` Lo mejor era ${fig(warning.bestSan)} (flecha verde).` : ''}
            </p>
            <div className="row">
              <button className="btn primary" onClick={undoMistake}>
                <Undo2 size={18} strokeWidth={1.5} /> Deshacer
              </button>
              <button className="btn" onClick={keepMistake}>
                Seguir así
              </button>
            </div>
            <Explain fenBefore={warning.fenBefore} uci={warning.uci} userColor={color} bestUci={warning.bestUci} />
          </div>
        )}
        {pendingAid && (
          <div className="coach-warning card">
            <RevealParent />
            <p className="muted">
              Si pides ayuda, esta partida <strong>dejará de contar para tu Elo</strong>. Seguirá guardándose y podrás
              analizarla.
            </p>
            <div className="row">
              <button className="btn primary" onClick={confirmAids}>
                <Lightbulb size={18} strokeWidth={1.5} /> Pedir ayuda
              </button>
              <button className="btn" onClick={() => setPendingAid(null)}>
                Cancelar
              </button>
            </div>
          </div>
        )}
        {activeHint && !warning && (
          <p className="lesson coach-hint">
            <RevealParent />
            {fig(activeHint.text)}
          </p>
        )}
      </div>
      <aside className={`play-side card ${phase === 'playing' ? 'is-playing' : ''}`}>
        {phase === 'over' && record ? (
          <div className="result">
            <RevealParent />
            <p className="eyebrow">{record.reason}</p>
            <h2 className={`result-title ${record.result}`}>{resultText}</h2>
            {record.assisted ? (
              <p className="muted">Partida con ayudas: no cuenta para tu Elo.</p>
            ) : (
              <p className="muted">
                Rating contra el bot: {before} → <strong>{after}</strong>{' '}
                <span className={after >= before ? 'up' : 'down'}>
                  ({after >= before ? '+' : ''}
                  {after - before})
                </span>
              </p>
            )}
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
                  <span>{fig(w)}</span>
                  <span>{b ? fig(b) : ''}</span>
                </li>
              ))}
              {!pairs.length && <li className="muted">{color === 'w' ? 'Empiezas tú.' : 'Empieza el bot.'}</li>}
            </ol>
            <div className="aid-row">
              <button className="btn" onClick={askHint} disabled={!myTurn || hintBusy}>
                {hintBusy ? <Loader2 size={18} strokeWidth={1.5} className="spin" /> : <Lightbulb size={18} strokeWidth={1.5} />}{' '}
                Pista
              </button>
              <button className="btn" onClick={askThreat} disabled={!myTurn || hintBusy}>
                <Eye size={18} strokeWidth={1.5} /> ¿Qué amenaza?
              </button>
              <button
                className={`btn ${confirmResign ? 'danger-solid' : 'ghost'}`}
                onClick={() => {
                  if (!confirmResign) return setConfirmResign(true)
                  setConfirmResign(false)
                  finish('loss', 'Abandono')
                }}
              >
                <Flag size={18} strokeWidth={1.5} /> {confirmResign ? '¿Seguro? Toca otra vez' : 'Rendirse'}
              </button>
            </div>
            {!assisted && <p className="fine desktop-only">Pedir una pista hace que la partida deje de contar para el Elo.</p>}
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
            {fig(m)}
          </span>
        ))
      ) : (
        <span>{empty}</span>
      )}
    </div>
  )
}

// Silueta para las blancas y relleno para las negras, como en el tablero.
const GLYPH: Record<'w' | 'b', Record<string, string>> = {
  w: { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕' },
  b: { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' },
}

/** Piezas de más que tiene un jugador (las del rival que ha ganado en neto, de color `color`) y la ventaja en puntos. */
function Captured({ pieces, diff, color }: { pieces: string[]; diff: number; color: 'w' | 'b' }) {
  if (!pieces.length && diff <= 0) return null
  return (
    <span className="captured" data-color={color} aria-label={diff > 0 ? `${diff} puntos de ventaja` : undefined}>
      {/* U+FE0E: que iOS no dibuje el peón como emoji */}
      <span className="captured-pieces">{pieces.map((p) => GLYPH[color][p] + '\uFE0E').join('')}</span>
      {diff > 0 && <span className="captured-diff">+{diff}</span>}
    </span>
  )
}
