import { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { ArrowLeft, Check, Play, RotateCcw, Timer, Trophy, X, Zap } from 'lucide-react'
import { Board } from '../components/Board'
import { play as sound } from '../lib/sound'
import { Focus } from '../components/Focus'
import { RevealParent } from '../components/Reveal'
import { loadBank, pick, type Puzzle } from '../lib/puzzleBank'
import { getState, update, useStore } from '../lib/store'
import { addXp, XP } from '../lib/xp'

const DURATION = 180 // segundos
const STRIKES = 3
/** Cuánto sube la dificultad con cada acierto. */
const STEP = 35

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

type Phase = 'intro' | 'running' | 'over'

export function Rush({ onBack }: { onBack: () => void }) {
  const s = useStore()
  const [phase, setPhase] = useState<Phase>('intro')
  const [left, setLeft] = useState(DURATION)
  const [score, setScore] = useState(0)
  const [strikes, setStrikes] = useState(0)
  const [flash, setFlash] = useState<'ok' | 'ko' | null>(null)
  const [fen, setFen] = useState(new Chess().fen())
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')
  const [lastMove, setLastMove] = useState<[string, string] | null>(null)
  const [busy, setBusy] = useState(true)
  const [result, setResult] = useState<{ score: number; record: boolean } | null>(null)
  const [loadError, setLoadError] = useState(false)

  const chess = useRef(new Chess())
  const puzzle = useRef<Puzzle | null>(null)
  const step = useRef(0)
  const token = useRef(0)
  const seen = useRef(new Set<string>())
  const run = useRef({ score: 0, strikes: 0, start: 0 })

  useEffect(
    () => () => {
      token.current++
    },
    [],
  )

  const play = (uci: string) => {
    const m = chess.current.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    setFen(chess.current.fen())
    setLastMove([m.from, m.to])
  }

  const end = () => {
    if (run.current.start === 0) return
    token.current++
    run.current.start = 0
    const final = run.current.score
    const record = final > getState().rushBest
    if (record) update((st) => ({ ...st, rushBest: final }))
    if (final) addXp(final * XP.rushSolved)
    setResult({ score: final, record })
    setPhase('over')
  }

  const nextPuzzle = async () => {
    const t = token.current
    setBusy(true)
    let all: Puzzle[]
    try {
      all = await loadBank()
    } catch {
      if (t !== token.current) return
      // Sin puzzles no se puede seguir: terminamos la partida y avisamos.
      setLoadError(true)
      end()
      return
    }
    if (t !== token.current) return
    // Empieza fácil, por debajo de tu nivel de táctica, y sube con cada acierto.
    const base = Math.max(400, Math.round(getState().puzzle.r) - 350)
    const p = pick(all, base + run.current.score * STEP, seen.current)
    seen.current.add(p.id)
    puzzle.current = p
    chess.current = new Chess(p.fen)
    step.current = 0
    setFen(p.fen)
    setLastMove(null)
    setOrientation(chess.current.turn() === 'w' ? 'black' : 'white')
    await wait(350)
    if (t !== token.current) return
    play(p.moves[0])
    step.current = 1
    setBusy(false)
  }

  const start = () => {
    token.current++
    run.current = { score: 0, strikes: 0, start: Date.now() }
    seen.current = new Set()
    setScore(0)
    setStrikes(0)
    setLeft(DURATION)
    setResult(null)
    setLoadError(false)
    setPhase('running')
    nextPuzzle()
  }

  // Cuenta atrás.
  useEffect(() => {
    if (phase !== 'running') return
    const id = setInterval(() => {
      const l = Math.max(0, DURATION - Math.floor((Date.now() - run.current.start) / 1000))
      setLeft(l)
      if (l === 0) end()
    }, 250)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  const flashThen = async (kind: 'ok' | 'ko') => {
    sound(kind === 'ok' ? 'good' : 'bad')
    setFlash(kind)
    await wait(kind === 'ok' ? 350 : 650)
    setFlash(null)
  }

  const onMove = (from: string, to: string) => {
    const p = puzzle.current
    if (busy || !p || phase !== 'running') return false
    const legal = chess.current.moves({ verbose: true }).filter((m) => m.from === from && m.to === to)
    if (!legal.length) return false
    const expected = p.moves[step.current]
    const uci = expected.startsWith(from + to) ? expected : from + to + (legal[0].promotion ? 'q' : '')
    play(uci)
    const t = token.current
    if (uci !== expected && !chess.current.isCheckmate()) {
      run.current.strikes++
      setStrikes(run.current.strikes)
      setBusy(true)
      flashThen('ko').then(() => {
        if (t !== token.current) return
        if (run.current.strikes >= STRIKES) end()
        else nextPuzzle()
      })
      return true
    }
    step.current++
    if (step.current >= p.moves.length || chess.current.isCheckmate()) {
      run.current.score++
      setScore(run.current.score)
      setBusy(true)
      flashThen('ok').then(() => {
        if (t === token.current) nextPuzzle()
      })
      return true
    }
    setBusy(true)
    wait(300).then(() => {
      if (t !== token.current) return
      play(p.moves[step.current])
      step.current++
      setBusy(false)
    })
    return true
  }

  if (phase === 'intro')
    return (
      <div className="page narrow">
        <header className="page-head">
          <button className="btn ghost back" onClick={onBack}>
            <ArrowLeft size={18} strokeWidth={1.5} /> Entrenar
          </button>
          <p className="eyebrow">Puzzle Rush</p>
          <h1>¿Cuántos resuelves en 3 minutos?</h1>
          <p className="muted">
            Empiezan fáciles y cada acierto sube la dificultad. Tres fallos y se acaba. No cuenta para tu rating de táctica:
            es para picarse.
          </p>
        </header>
        <section className="card rush-intro">
          <div>
            <p className="eyebrow">Tu récord</p>
            <p className="stat-big">{s.rushBest}</p>
          </div>
          <button className="btn primary big" onClick={start}>
            <Play size={20} strokeWidth={1.5} /> Empezar
          </button>
        </section>
      </div>
    )

  if (phase === 'over' && result)
    return (
      <div className="page narrow center">
        <RevealParent />
        {result.record ? <Trophy size={40} strokeWidth={1.5} className="rush-trophy" /> : null}
        <p className="eyebrow">{result.record ? '¡Nuevo récord!' : `Tu récord: ${s.rushBest}`}</p>
        <p className="hero-number">{result.score}</p>
        <h1>{result.score === 1 ? 'puzzle resuelto' : 'puzzles resueltos'}</h1>
        {loadError && <p className="error">No se han podido cargar los puzzles. Comprueba la conexión y vuelve a probar.</p>}
        <div className="row">
          <button className="btn primary big" onClick={start}>
            <RotateCcw size={20} strokeWidth={1.5} /> Otra vez
          </button>
          <button className="btn" onClick={onBack}>
            Volver
          </button>
        </div>
      </div>
    )

  return (
    <div className="play">
      {/* Volver a mitad de una tanda la termina (con su resultado y su récord), no la tira. */}
      <Focus title="Puzzle Rush" onBack={end} />
      <div className="play-board">
        <div className="rush-bar">
          <span className={`rush-time ${left <= 20 ? 'low' : ''}`}>
            <Timer size={18} strokeWidth={1.5} /> {mmss(left)}
          </span>
          <span className="rush-score">
            <Zap size={18} strokeWidth={1.5} /> {score}
          </span>
          <span className="rush-strikes" aria-label={`${strikes} fallos de ${STRIKES}`}>
            {Array.from({ length: STRIKES }, (_, i) => (
              <X key={i} size={18} strokeWidth={2} className={i < strikes ? 'on' : ''} />
            ))}
          </span>
        </div>
        <div className={`rush-board ${flash ?? ''}`}>
          <Board fen={fen} orientation={orientation} onMove={onMove} interactive={!busy} lastMove={lastMove} />
          {flash && (
            <span className="rush-flash" aria-hidden="true">
              {flash === 'ok' ? <Check size={64} strokeWidth={2} /> : <X size={64} strokeWidth={2} />}
            </span>
          )}
        </div>
        <p className="muted rush-hint">
          Juegas con <strong>{orientation === 'white' ? 'blancas' : 'negras'}</strong>. Encuentra la mejor jugada.
        </p>
      </div>
      <aside className="play-side card is-playing">
        <button className="btn ghost" onClick={end}>
          Terminar
        </button>
      </aside>
    </div>
  )
}
