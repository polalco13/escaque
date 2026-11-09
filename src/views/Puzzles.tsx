import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { ArrowRight, Check, Eye, LayoutDashboard, X } from 'lucide-react'
import { Board } from '../components/Board'
import { RevealParent } from '../components/Reveal'
import { tierOf } from '../lib/levels'
import { rate } from '../lib/rating'
import { estimate, getState, TEST_LENGTH, update, useStore } from '../lib/store'
import { isMotif, themeName } from '../lib/themes'

type Puzzle = { id: string; fen: string; moves: string[]; rating: number; themes: string[] }
type Props = { mode: 'test' | 'train'; onHome: () => void }
type Status = 'loading' | 'opponent' | 'playing' | 'solved' | 'failed'

let bank: Promise<Puzzle[]> | null = null
const loadBank = () =>
  (bank ??= fetch(`${import.meta.env.BASE_URL}puzzles.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json()
    })
    .catch((e) => {
      bank = null // que el siguiente intento vuelva a descargarlo
      throw e
    }))

function pick(all: Puzzle[], target: number, seen: Set<string>) {
  const pool = all.filter((p) => !seen.has(p.id))
  const list = pool.length ? pool : all
  const closest = [...list].sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 25)
  return closest[Math.floor(Math.random() * closest.length)]
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function Puzzles({ mode, onHome }: Props) {
  const s = useStore()
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null)
  const [fen, setFen] = useState(new Chess().fen())
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')
  const [lastMove, setLastMove] = useState<[string, string] | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [delta, setDelta] = useState(0)
  const [shown, setShown] = useState(false)
  const [error, setError] = useState(false)
  const chess = useRef(new Chess())
  const step = useRef(0)
  const token = useRef(0)

  const play = (uci: string) => {
    const m = chess.current.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    setFen(chess.current.fen())
    setLastMove([m.from, m.to])
  }

  const next = useCallback(async () => {
    const t = ++token.current
    setStatus('loading')
    setShown(false)
    setError(false)
    let all: Puzzle[]
    try {
      all = await loadBank()
    } catch {
      if (t === token.current) setError(true)
      return
    }
    const st = getState()
    const p = pick(all, st.puzzle.r, new Set(st.puzzles.map((x) => x.id)))
    if (t !== token.current) return
    chess.current = new Chess(p.fen)
    step.current = 0
    setPuzzle(p)
    setFen(p.fen)
    setLastMove(null)
    // La primera jugada es del rival: tú juegas con el otro color.
    setOrientation(chess.current.turn() === 'w' ? 'black' : 'white')
    setStatus('opponent')
    await wait(600)
    if (t !== token.current) return
    play(p.moves[0])
    step.current = 1
    setStatus('playing')
  }, [])

  useEffect(() => {
    next()
    return () => {
      token.current++
    }
  }, [next])

  const record = (solved: boolean) => {
    if (!puzzle) return
    const st = getState()
    const after = rate(st.puzzle, puzzle.rating, 60, solved ? 1 : 0)
    setDelta(Math.round(after.r) - Math.round(st.puzzle.r))
    update((x) => {
      const testCount = mode === 'test' && !x.testDone ? x.testCount + 1 : x.testCount
      return {
        ...x,
        puzzle: after,
        puzzles: [...x.puzzles, { id: puzzle.id, rating: puzzle.rating, solved, themes: puzzle.themes, ts: Date.now() }],
        testCount,
        testDone: x.testDone || testCount >= TEST_LENGTH,
      }
    })
    setStatus(solved ? 'solved' : 'failed')
  }

  const onMove = (from: string, to: string) => {
    if (status !== 'playing' || !puzzle) return false
    const legal = chess.current.moves({ verbose: true }).filter((m) => m.from === from && m.to === to)
    if (!legal.length) return false
    const expected = puzzle.moves[step.current]
    // Si la solución corona a otra pieza, aceptamos esa coronación.
    const uci = expected.startsWith(from + to) ? expected : from + to + (legal[0].promotion ? 'q' : '')
    play(uci)
    if (uci !== expected && !chess.current.isCheckmate()) {
      record(false)
      return true
    }
    step.current++
    if (step.current >= puzzle.moves.length || chess.current.isCheckmate()) {
      record(true)
      return true
    }
    const t = token.current
    setStatus('opponent')
    wait(450).then(() => {
      if (t !== token.current) return
      play(puzzle.moves[step.current])
      step.current++
      setStatus('playing')
    })
    return true
  }

  const showSolution = async () => {
    if (!puzzle) return
    const t = ++token.current
    // Volvemos a la posición justo antes de tu jugada, sea cual sea el estado actual.
    chess.current = new Chess(puzzle.fen)
    for (let i = 0; i < step.current; i++) play(puzzle.moves[i])
    setShown(true)
    setStatus('opponent')
    for (let i = step.current; i < puzzle.moves.length; i++) {
      await wait(700)
      if (t !== token.current) return
      play(puzzle.moves[i])
    }
    setStatus('failed')
  }

  // Al terminar el último puzzle del test, se enseña el resultado.
  if (mode === 'test' && s.testDone && (status === 'solved' || status === 'failed')) {
    return <TestSummary onHome={onHome} />
  }

  const sideToMove = orientation === 'white' ? 'blancas' : 'negras'
  const motifs = puzzle?.themes.filter(isMotif) ?? []

  return (
    <div className="play">
      <div className="play-board">
        {mode === 'test' && (
          <div className="test-progress">
            <span>
              Test inicial · {Math.min(s.testCount + (status === 'solved' || status === 'failed' ? 0 : 1), TEST_LENGTH)} de{' '}
              {TEST_LENGTH}
            </span>
            <div className="bar">
              <span style={{ width: `${(s.testCount / TEST_LENGTH) * 100}%` }} />
            </div>
          </div>
        )}
        <Board fen={fen} orientation={orientation} onMove={onMove} interactive={status === 'playing'} lastMove={lastMove} />
      </div>
      <aside className="play-side card">
        <p className="eyebrow">{mode === 'test' ? 'Test de nivel' : 'Táctica'}</p>
        {status === 'solved' || status === 'failed' ? (
          <div className="result">
            <RevealParent />
            <h2 className={`result-title ${status === 'solved' ? 'win' : 'loss'}`}>
              {status === 'solved' ? (
                <>
                  <Check size={28} strokeWidth={1.5} /> Resuelto
                </>
              ) : (
                <>
                  <X size={28} strokeWidth={1.5} /> Fallado
                </>
              )}
            </h2>
            <p className="muted">
              Puzzle de {puzzle?.rating}. Tu rating de táctica: <strong>{Math.round(s.puzzle.r)}</strong>{' '}
              <span className={delta >= 0 ? 'up' : 'down'}>
                ({delta >= 0 ? '+' : ''}
                {delta})
              </span>
            </p>
            {motifs.length > 0 && (
              <div className="chips">
                {motifs.map((t) => (
                  <span key={t} className="chip">
                    {themeName(t)}
                  </span>
                ))}
              </div>
            )}
            <button className="btn primary" onClick={next}>
              Siguiente <ArrowRight size={18} strokeWidth={1.5} />
            </button>
            {status === 'failed' && !shown && (
              <button className="btn" onClick={showSolution}>
                <Eye size={18} strokeWidth={1.5} /> Ver la solución
              </button>
            )}
          </div>
        ) : error ? (
          <div className="result">
            <RevealParent />
            <p className="muted">No se han podido cargar los puzzles.</p>
            <button className="btn primary" onClick={next}>
              Reintentar
            </button>
          </div>
        ) : (
          <>
            <h2 className="puzzle-prompt">
              Juegas con <span className="hl">{sideToMove}</span>
            </h2>
            <p className="muted">
              {status === 'opponent' ? 'Mira la jugada del rival…' : 'Encuentra la mejor jugada. Puede ser más de una seguida.'}
            </p>
            <p className="fine">Rating de táctica: {Math.round(s.puzzle.r)}</p>
          </>
        )}
      </aside>
    </div>
  )
}

function TestSummary({ onHome }: { onHome: () => void }) {
  const s = useStore()
  const est = estimate(s)
  const r = Math.round(est?.r ?? s.puzzle.r)
  const { tier } = tierOf(r)
  const solved = s.puzzles.slice(-TEST_LENGTH).filter((p) => p.solved).length
  return (
    <div className="page narrow center">
      <p className="eyebrow">Test terminado · {solved} de {TEST_LENGTH} resueltos</p>
      <p className="hero-number">{r}</p>
      <h1>{tier.name}</h1>
      <p className="muted">{tier.focus}</p>
      <p className="fine">
        Es una primera estimación. Se irá afinando con cada puzzle y, sobre todo, con cada partida.
      </p>
      <button className="btn primary big" onClick={onHome}>
        <LayoutDashboard size={20} strokeWidth={1.5} /> Ver mi panel
      </button>
    </div>
  )
}
