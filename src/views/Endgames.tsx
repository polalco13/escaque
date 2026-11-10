import { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { ArrowLeft, Check, CircleDashed, Lightbulb, Loader2, RotateCcw, X } from 'lucide-react'
import { Board } from '../components/Board'
import { Focus } from '../components/Focus'
import { RevealParent } from '../components/Reveal'
import { Engine } from '../lib/engine'
import { ENDGAMES, GOAL_TEXT, type Endgame } from '../lib/endgames'
import { update, useStore } from '../lib/store'
import { addXp, XP } from '../lib/xp'

export function Endgames({ onBack }: { onBack: () => void }) {
  const s = useStore()
  const [current, setCurrent] = useState<Endgame | null>(null)
  if (current) return <EndgameDrill key={current.id} eg={current} onExit={() => setCurrent(null)} />
  const solved = ENDGAMES.filter((e) => s.endgames[e.id]?.solved).length

  return (
    <div className="page narrow">
      <header className="page-head">
        <button className="btn ghost back" onClick={onBack}>
          <ArrowLeft size={18} strokeWidth={1.5} /> Entrenar
        </button>
        <p className="eyebrow">Finales</p>
        <h1>Los finales que hay que saber</h1>
        <p className="muted">
          Juegas contra Stockfish a plena fuerza: defiende perfecto. Si sabes la técnica, se gana (o se hacen tablas)
          igualmente. {solved} de {ENDGAMES.length} superados.
        </p>
      </header>
      <ul className="eg-list">
        {ENDGAMES.map((e) => {
          const r = s.endgames[e.id]
          return (
            <li key={e.id}>
              <button className="card eg-card" onClick={() => setCurrent(e)}>
                {r?.solved ? (
                  <Check size={22} strokeWidth={1.5} className="ok" />
                ) : (
                  <CircleDashed size={22} strokeWidth={1.5} className="muted" />
                )}
                <span className="eg-main">
                  <strong>{e.name}</strong>
                  <span className="muted">{e.task}</span>
                </span>
                <span className="muted meta">
                  {r?.solved && r.best ? `${r.best} jug.` : r?.tries ? `${r.tries} intentos` : GOAL_TEXT[e.goal]}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

type Outcome = { ok: boolean; text: string }

const userPov = (cp: number, color: 'w' | 'b') => (color === 'w' ? cp : -cp)

function EndgameDrill({ eg, onExit }: { eg: Endgame; onExit: () => void }) {
  const chess = useRef(new Chess(eg.fen))
  const engine = useRef<Engine | null>(null)
  const token = useRef(0)
  const [fen, setFen] = useState(eg.fen)
  const [lastMove, setLastMove] = useState<[string, string] | null>(null)
  const [moves, setMoves] = useState(0)
  const [thinking, setThinking] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [hint, setHint] = useState(false)

  useEffect(() => {
    engine.current = new Engine()
    return () => {
      token.current++
      engine.current?.terminate()
    }
  }, [])

  const finish = (o: Outcome, n: number) => {
    token.current++
    setThinking(false)
    setOutcome(o)
    addXp(o.ok ? XP.endgameSolved : XP.endgameTried)
    update((st) => {
      const prev = st.endgames[eg.id]
      return {
        ...st,
        endgames: {
          ...st.endgames,
          [eg.id]: {
            solved: !!prev?.solved || o.ok,
            best: o.ok ? Math.min(prev?.best ?? Infinity, n) : prev?.best,
            tries: (prev?.tries ?? 0) + 1,
            last: Date.now(),
          },
        },
      }
    })
  }

  /** Estado tras cualquier jugada: devuelve un resultado si la partida ya está decidida. */
  const judgeBoard = (n: number): Outcome | null => {
    const c = chess.current
    if (c.isCheckmate())
      return c.turn() === eg.color
        ? { ok: false, text: 'Te han dado mate.' }
        : { ok: true, text: `¡Mate en ${n} jugadas!` }
    if (c.isDraw()) {
      if (eg.goal === 'draw') return { ok: true, text: 'Tablas conseguidas.' }
      const why = c.isStalemate()
        ? 'Rey ahogado: son tablas.'
        : c.isInsufficientMaterial()
          ? 'Ya no queda material para dar mate: tablas.'
          : 'La partida ha acabado en tablas.'
      return { ok: false, text: why }
    }
    return null
  }

  const restart = () => {
    token.current++
    chess.current = new Chess(eg.fen)
    setFen(eg.fen)
    setLastMove(null)
    setMoves(0)
    setOutcome(null)
    setThinking(false)
  }

  const onMove = (from: string, to: string) => {
    if (outcome || thinking || chess.current.turn() !== eg.color) return false
    let m
    try {
      m = chess.current.move({ from, to, promotion: 'q' })
    } catch {
      return false
    }
    const n = moves + 1
    setMoves(n)
    setFen(chess.current.fen())
    setLastMove([m.from, m.to])
    const t = ++token.current
    setThinking(true)

    ;(async () => {
      const e = engine.current!
      const done = judgeBoard(n)
      if (done) return finish(done, n)
      // Coronar con ventaja clara ya cuenta como objetivo cumplido.
      if (eg.goal === 'promote' && m.promotion) {
        const { cp } = await e.search(chess.current.fen(), 'depth 14')
        if (t !== token.current) return
        return finish(
          userPov(cp, eg.color) >= 400
            ? { ok: true, text: `Peón coronado en ${n} jugadas y la ventaja es decisiva.` }
            : { ok: false, text: 'Has coronado, pero el rival recupera la ventaja.' },
          n,
        )
      }
      if (eg.goal === 'draw') {
        const { cp } = await e.search(chess.current.fen(), 'depth 12')
        if (t !== token.current) return
        if (userPov(cp, eg.color) < -400) return finish({ ok: false, text: 'Esta jugada ya pierde: la defensa se ha roto.' }, n)
        if (n >= eg.limit) return finish({ ok: true, text: `Has aguantado ${n} jugadas: tablas.` }, n)
      } else if (n >= eg.limit) {
        return finish({ ok: false, text: `Llevas ${n} jugadas sin conseguirlo. Prueba otra vez con la pista.` }, n)
      }
      const started = Date.now()
      const { best } = await e.search(chess.current.fen(), 'movetime 400')
      await new Promise((r) => setTimeout(r, Math.max(0, 350 - (Date.now() - started))))
      if (t !== token.current || !best) return
      const r = chess.current.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] })
      setFen(chess.current.fen())
      setLastMove([r.from, r.to])
      setThinking(false)
      const after = judgeBoard(n)
      if (after) finish(after, n)
    })()
    return true
  }

  return (
    <div className="play">
      <Focus title={eg.name} onBack={onExit} />
      <div className="play-board">
        <div className="player-tag">
          Stockfish
          {thinking && (
            <span className="thinking">
              <Loader2 size={16} strokeWidth={1.5} className="spin" /> pensando
            </span>
          )}
        </div>
        <Board
          fen={fen}
          orientation={eg.color === 'w' ? 'white' : 'black'}
          onMove={onMove}
          interactive={!outcome && !thinking}
          lastMove={lastMove}
        />
        <div className="player-tag">Tú · jugada {moves} de {eg.limit}</div>
      </div>
      <aside className="play-side card">
        <p className="eyebrow">{GOAL_TEXT[eg.goal]}</p>
        <h2 className="puzzle-prompt">{eg.name}</h2>
        <p className="muted">{eg.task}</p>
        {outcome ? (
          <div className="result">
            <RevealParent />
            <h2 className={`result-title ${outcome.ok ? 'win' : 'loss'}`}>
              {outcome.ok ? <Check size={26} strokeWidth={1.5} /> : <X size={26} strokeWidth={1.5} />}
              {outcome.ok ? 'Conseguido' : 'No ha salido'}
            </h2>
            <p className="muted">{outcome.text}</p>
          </div>
        ) : null}
        {hint ? (
          <p className="lesson">{eg.hint}</p>
        ) : (
          <button className="btn ghost" onClick={() => setHint(true)}>
            <Lightbulb size={18} strokeWidth={1.5} /> Ver pista
          </button>
        )}
        <div className="row">
          <button className="btn" onClick={restart}>
            <RotateCcw size={18} strokeWidth={1.5} /> Empezar de nuevo
          </button>
          <button className="btn ghost" onClick={onExit}>
            Volver
          </button>
        </div>
      </aside>
    </div>
  )
}
