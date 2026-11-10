import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { ArrowLeft, ArrowRight, Check, Eye, LayoutDashboard, Lightbulb, Loader2, RotateCcw, X } from 'lucide-react'
import { Board } from '../components/Board'
import { play as sound } from '../lib/sound'
import { Explain } from '../components/Explain'
import { Focus } from '../components/Focus'
import { RevealParent } from '../components/Reveal'
import { uciToSan } from '../lib/analysis'
import { Engine } from '../lib/engine'
import { tierOf } from '../lib/levels'
import { fig } from '../lib/notation'
import { rate } from '../lib/rating'
import { dueReviews, gameCardKeys, goodEnough, grade, puzzleIdOf, puzzleKey, type ReviewPos, type Reviews } from '../lib/review'
import { estimate, getState, TEST_LENGTH, update, useStore } from '../lib/store'
import { isMotif, themeName } from '../lib/themes'
import { addXp, XP } from '../lib/xp'
import { loadBank, pick, type Puzzle } from '../lib/puzzleBank'

type Props = {
  /** `review`: repaso de tus errores (puzzles fallados y errores de tus partidas). */
  mode: 'test' | 'train' | 'review'
  /** Práctica de un solo tema (no cambia tu rating). */
  theme?: string
  /** En el repaso: solo los errores de esta partida, toquen o no. */
  gameId?: string
  onHome: () => void
  onBack: () => void
}
type Status = 'loading' | 'opponent' | 'playing' | 'checking' | 'wrong' | 'solved' | 'failed' | 'empty' | 'done'

type Exercise = {
  id: string
  fen: string
  moves: string[]
  /** La primera jugada es del rival (puzzles del banco). */
  premove: boolean
  rating?: number
  themes: string[]
  /** Tarjeta de repaso de la que sale. */
  key?: string
  /** Error de una partida tuya: hay que encontrar algo mejor que lo que jugaste. */
  pos?: ReviewPos
}

const DAY = 24 * 60 * 60 * 1000
/** Tarjetas por sesión de repaso. */
const SESSION = 10
const HINT_ARROW = 'rgba(127,194,138,.9)'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function fromCard(key: string, review: Reviews, all: Puzzle[]): Exercise | null {
  const card = review[key]
  if (!card) return null
  if (card.pos) return { id: key, key, fen: card.pos.fen, moves: [card.pos.best], premove: false, themes: [], pos: card.pos }
  const p = all.find((x) => x.id === puzzleIdOf(key))
  return p ? { ...p, key, premove: true } : null
}

export function Puzzles({ mode, theme, gameId, onHome, onBack }: Props) {
  const s = useStore()
  const [ex, setEx] = useState<Exercise | null>(null)
  const [fen, setFen] = useState(new Chess().fen())
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')
  const [lastMove, setLastMove] = useState<[string, string] | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [delta, setDelta] = useState(0)
  const [shown, setShown] = useState(false)
  const [error, setError] = useState(false)
  /** Tu jugada fallida: de dónde salía, cuál fue y cuál era la buena. */
  const [wrong, setWrong] = useState<{ fenBefore: string; uci: string; best: string } | null>(null)
  /** Pista sobre la jugada que toca: primero señala la pieza; si pides otra, enseña la jugada. */
  const [hint, setHint] = useState<{ from: string; to: string; full: boolean } | null>(null)
  /** Cómo fue el primer intento, que es el que cuenta (null: aún no ha contado). */
  const [first, setFirst] = useState<'ok' | 'ko' | null>(null)
  /** Tu jugada valía aunque no fuera la del motor: esta era la suya. */
  const [alt, setAlt] = useState<string | null>(null)
  const [note, setNote] = useState('')
  /** Stockfish no ha podido comprobar tu jugada: no cuenta, se repite. */
  const [recheck, setRecheck] = useState(false)
  const [progress, setProgress] = useState({ i: 0, total: 0, ok: 0 })
  const chess = useRef(new Chess())
  const step = useRef(0)
  const token = useRef(0)
  /** El resultado de este ejercicio ya está apuntado: lo que hagas después es para aprender. */
  const counted = useRef(false)
  const retryXp = useRef(false)
  const queue = useRef<string[] | null>(null)
  const qi = useRef(-1)
  const engine = useRef<Engine | null>(null)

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
    setWrong(null)
    setHint(null)
    setFirst(null)
    setAlt(null)
    setNote('')
    setRecheck(false)
    counted.current = false
    retryXp.current = false
    let all: Puzzle[]
    try {
      all = await loadBank()
    } catch {
      if (t === token.current) setError(true)
      return
    }
    if (t !== token.current) return
    const st = getState()
    let e: Exercise | null = null
    if (mode === 'review') {
      queue.current ??= (gameId ? gameCardKeys(st.review, gameId) : dueReviews(st.review)).slice(0, SESSION)
      const keys = queue.current
      while (!e && ++qi.current < keys.length) e = fromCard(keys[qi.current], st.review, all)
      if (!e) {
        setStatus(keys.length ? 'done' : 'empty')
        return
      }
      setProgress((p) => ({ ...p, i: qi.current + 1, total: keys.length }))
    } else {
      e = { ...pick(all, st.puzzle.r, new Set(st.puzzles.map((x) => x.id)), theme), premove: true }
    }
    chess.current = new Chess(e.fen)
    step.current = 0
    setEx(e)
    setFen(e.fen)
    setLastMove(null)
    // En los puzzles del banco la primera jugada es del rival: tú juegas con el otro color.
    const toMove = chess.current.turn()
    const user = e.premove ? (toMove === 'w' ? 'b' : 'w') : toMove
    setOrientation(user === 'w' ? 'white' : 'black')
    if (e.premove) {
      setStatus('opponent')
      await wait(600)
      if (t !== token.current) return
      play(e.moves[0])
      step.current = 1
    }
    setStatus('playing')
  }, [mode, theme, gameId])

  useEffect(() => {
    next()
    const tok = token
    return () => {
      tok.current++
      engine.current?.terminate()
      engine.current = null
    }
  }, [next])

  /** Apunta el resultado del ejercicio. Solo cuenta la primera vez: reintentar no cambia nada. */
  const outcome = (solved: boolean) => {
    if (counted.current || !ex) return
    counted.current = true
    setFirst(solved ? 'ok' : 'ko')
    const now = Date.now()
    if (mode === 'review') {
      const key = ex.key!
      // Practicar una tarjeta que aún no toca (desde la revisión de una partida) no da XP: no es un repaso.
      const wasDue = getState().review[key].due <= now
      update((x) => ({ ...x, review: { ...x.review, [key]: grade(x.review[key], solved, now) } }))
      if (solved) {
        setProgress((p) => ({ ...p, ok: p.ok + 1 }))
        const days = Math.max(1, Math.round((getState().review[key].due - now) / DAY))
        setNote(`Volverá a salir en ${days} ${days === 1 ? 'día' : 'días'}.`)
      } else setNote('Volverá a salir dentro de unas horas.')
      if (wasDue) addXp(solved ? XP.reviewSolved : XP.reviewFailed)
      return
    }
    const st = getState()
    // Practicar un tema concreto no mueve el rating: saber qué buscar es una ayuda.
    const after = theme ? st.puzzle : rate(st.puzzle, ex.rating ?? st.puzzle.r, 60, solved ? 1 : 0)
    setDelta(Math.round(after.r) - Math.round(st.puzzle.r))
    const key = puzzleKey(ex.id)
    update((x) => {
      const testCount = mode === 'test' && !x.testDone ? x.testCount + 1 : x.testCount
      return {
        ...x,
        puzzle: after,
        puzzles: [...x.puzzles, { id: ex.id, rating: ex.rating ?? 0, solved, themes: ex.themes, ts: now }],
        testCount,
        testDone: x.testDone || testCount >= TEST_LENGTH,
        // Lo que fallas pasa al repaso de errores.
        review: solved ? x.review : { ...x.review, [key]: grade(x.review[key], false, now) },
      }
    })
    addXp(solved ? XP.puzzleSolved : XP.puzzleFailed)
  }

  const solvedNow = () => {
    const again = counted.current
    sound('good')
    outcome(true)
    if (again && !retryXp.current) {
      retryXp.current = true
      addXp(XP.puzzleRetry)
    }
    setStatus('solved')
  }

  const wrongMove = (fenBefore: string, uci: string, best: string) => {
    sound('bad')
    outcome(false)
    setWrong({ fenBefore, uci, best })
    // En el test inicial no hay reintentos: se pasa al siguiente.
    setStatus(mode === 'test' ? 'failed' : 'wrong')
  }

  const advance = () => {
    if (!ex) return
    step.current++
    setHint(null)
    if (step.current >= ex.moves.length || chess.current.isCheckmate()) {
      solvedNow()
      return
    }
    const t = token.current
    setStatus('opponent')
    wait(450).then(() => {
      if (t !== token.current) return
      play(ex.moves[step.current])
      step.current++
      setStatus('playing')
    })
  }

  /** En un error de partida no hay una única solución: Stockfish decide si tu jugada también vale. */
  const verify = async (fenBefore: string, uci: string, pos: ReviewPos) => {
    const t = token.current
    const color = fenBefore.split(' ')[1] as 'w' | 'b'
    let ok: boolean | null = null
    if (chess.current.isGameOver()) ok = goodEnough(pos.cp, 0, color)
    else
      try {
        engine.current ??= new Engine()
        const r = await engine.current.search(chess.current.fen(), 'depth 12', { timeoutMs: 15_000 })
        ok = goodEnough(pos.cp, r.cp, color)
      } catch {
        engine.current?.terminate()
        engine.current = null
      }
    if (t !== token.current) return
    if (ok === null) {
      // Motor colgado o roto: la jugada no cuenta ni como acierto ni como fallo.
      rewind()
      setRecheck(true)
      setStatus('playing')
      return
    }
    if (ok) {
      setAlt(uciToSan(pos.fen, pos.best))
      solvedNow()
    } else wrongMove(fenBefore, uci, pos.best)
  }

  const onMove = (from: string, to: string) => {
    if (status !== 'playing' || !ex) return false
    const legal = chess.current.moves({ verbose: true }).filter((m) => m.from === from && m.to === to)
    if (!legal.length) return false
    const expected = ex.moves[step.current]
    // Si la solución corona a otra pieza, aceptamos esa coronación.
    const uci = expected.startsWith(from + to) ? expected : from + to + (legal[0].promotion ? 'q' : '')
    const fenBefore = chess.current.fen()
    setRecheck(false)
    play(uci)
    if (uci === expected || chess.current.isCheckmate()) advance()
    else if (ex.pos) {
      setStatus('checking')
      verify(fenBefore, uci, ex.pos)
    } else wrongMove(fenBefore, uci, expected)
    return true
  }

  /** Vuelve a la posición en la que te toca mover (antes de tu jugada fallida, si la hubo). */
  const rewind = () => {
    if (!ex) return
    chess.current = new Chess(ex.fen)
    setFen(ex.fen)
    setLastMove(null)
    for (let i = 0; i < step.current; i++) play(ex.moves[i])
  }

  const retry = () => {
    rewind()
    setWrong(null)
    setHint(null)
    setStatus('playing')
  }

  const askHint = () => {
    const e = ex?.moves[step.current]
    if (!e) return
    outcome(false)
    setHint((h) => ({ from: e.slice(0, 2), to: e.slice(2, 4), full: !!h }))
  }

  const showSolution = async () => {
    if (!ex) return
    const t = ++token.current
    outcome(false)
    rewind()
    setShown(true)
    setHint(null)
    setStatus('opponent')
    for (let i = step.current; i < ex.moves.length; i++) {
      await wait(700)
      if (t !== token.current) return
      play(ex.moves[i])
    }
    setStatus('failed')
  }

  const moreReview = () => {
    queue.current = null
    qi.current = -1
    setProgress({ i: 0, total: 0, ok: 0 })
    next()
  }

  // Al terminar el último puzzle del test, se enseña el resultado.
  if (mode === 'test' && s.testDone && (status === 'solved' || status === 'failed')) {
    return <TestSummary onHome={onHome} />
  }

  if (status === 'empty' || status === 'done') {
    const due = gameId ? 0 : dueReviews(s.review).length
    return (
      <div className="page narrow center">
        {status === 'empty' ? (
          <>
            <p className="eyebrow">Tus errores</p>
            <h1>Nada que repasar ahora</h1>
            <p className="muted">
              Cuando falles un puzzle o analices una partida, tus errores aparecerán aquí y volverán a salir hasta que te
              salgan solos.
            </p>
          </>
        ) : (
          <>
            <p className="eyebrow">Repaso terminado</p>
            <h1>
              {progress.ok} de {progress.total} a la primera
            </h1>
            <p className="muted">
              Los que has acertado volverán cada vez más espaciados; los que no, dentro de unas horas.
            </p>
          </>
        )}
        {due > 0 && (
          <button className="btn primary big" onClick={moreReview}>
            <RotateCcw size={20} strokeWidth={1.5} /> Seguir repasando ({due})
          </button>
        )}
        <button className={`btn ${due > 0 ? '' : 'primary big'}`} onClick={onBack}>
          <ArrowLeft size={18} strokeWidth={1.5} /> Volver
        </button>
      </div>
    )
  }

  const sideToMove = orientation === 'white' ? 'blancas' : 'negras'
  const userColor = orientation === 'white' ? 'w' : 'b'
  const motifs = ex?.themes.filter(isMotif) ?? []
  const rated = mode !== 'review' && !theme
  const hinting = status === 'playing' ? hint : null
  const playedSan = ex?.pos ? uciToSan(ex.pos.fen, ex.pos.played) : null
  const eyebrow =
    mode === 'test' ? 'Test de nivel' : mode === 'review' ? (ex?.pos ? 'De tu partida' : 'Repaso') : theme ? `Táctica · ${themeName(theme)}` : 'Táctica'

  const scoreLine = rated ? (
    <p className="muted">
      Puzzle de {ex?.rating}. Tu rating de táctica: <strong>{Math.round(s.puzzle.r)}</strong>{' '}
      <span className={delta >= 0 ? 'up' : 'down'}>
        ({delta >= 0 ? '+' : ''}
        {delta})
      </span>
    </p>
  ) : mode === 'review' ? (
    note && <p className="muted">{note}</p>
  ) : (
    <p className="muted">Práctica por tema: no cambia tu rating.</p>
  )
  const why = wrong && <Explain fenBefore={wrong.fenBefore} uci={wrong.uci} userColor={userColor} bestUci={wrong.best} hideBest />
  const chips = motifs.length > 0 && (
    <div className="chips">
      {motifs.map((t) => (
        <span key={t} className="chip">
          {themeName(t)}
        </span>
      ))}
    </div>
  )

  return (
    <div className="play">
      <Focus title={eyebrow} onBack={onBack} />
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
        {mode === 'review' && progress.total > 0 && (
          <div className="test-progress">
            <span>
              Repaso de errores · {progress.i} de {progress.total}
            </span>
            <div className="bar">
              <span style={{ width: `${((progress.i - (first ? 0 : 1)) / progress.total) * 100}%` }} />
            </div>
          </div>
        )}
        <Board
          fen={fen}
          orientation={orientation}
          onMove={onMove}
          interactive={status === 'playing'}
          lastMove={lastMove}
          highlights={hinting ? [hinting.from] : []}
          arrows={hinting?.full ? [{ startSquare: hinting.from, endSquare: hinting.to, color: HINT_ARROW }] : []}
        />
      </div>
      <aside className="play-side card">
        <p className="eyebrow">{eyebrow}</p>
        {status === 'solved' ? (
          <div className="result">
            <RevealParent />
            <h2 className="result-title win">
              <Check size={28} strokeWidth={1.5} /> {first === 'ok' ? 'Resuelto' : 'Ahora sí'}
            </h2>
            {alt && <p className="muted">Tu jugada también vale. Stockfish prefería {fig(alt)}.</p>}
            {first === 'ko' && <p className="muted">Cuenta el primer intento, pero lo importante es que ya lo has visto.</p>}
            {scoreLine}
            {chips}
            <button className="btn primary" onClick={next}>
              Siguiente <ArrowRight size={18} strokeWidth={1.5} />
            </button>
          </div>
        ) : status === 'wrong' ? (
          <div className="result">
            <RevealParent />
            <h2 className="result-title loss">
              <X size={28} strokeWidth={1.5} /> No es esa
            </h2>
            {scoreLine}
            {mode !== 'review' && <p className="fine">Queda guardado en tus errores: volverá a salir otro día.</p>}
            {why}
            <button className="btn primary" onClick={retry}>
              <RotateCcw size={18} strokeWidth={1.5} /> Reintentar
            </button>
            <div className="aid-row">
              <button className="btn" onClick={showSolution}>
                <Eye size={18} strokeWidth={1.5} /> Ver la solución
              </button>
              <button className="btn ghost" onClick={next}>
                Siguiente <ArrowRight size={18} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        ) : status === 'failed' ? (
          <div className="result">
            <RevealParent />
            <h2 className="result-title loss">
              <X size={28} strokeWidth={1.5} /> {shown ? 'Esta era la solución' : 'Fallado'}
            </h2>
            {scoreLine}
            {why}
            {chips}
            <button className="btn primary" onClick={next}>
              Siguiente <ArrowRight size={18} strokeWidth={1.5} />
            </button>
            {!shown && (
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
              {status === 'checking' ? (
                <>
                  <Loader2 size={14} strokeWidth={1.5} className="spin" /> Comprobando tu jugada…
                </>
              ) : shown ? (
                'Así se resolvía…'
              ) : status === 'opponent' ? (
                'Mira la jugada del rival…'
              ) : recheck ? (
                'No he podido comprobar esa jugada. Prueba otra vez.'
              ) : playedSan ? (
                <>
                  En tu partida jugaste <strong>{fig(playedSan)}</strong> y fue un error. Encuentra algo mejor.
                </>
              ) : (
                'Encuentra la mejor jugada. Puede ser más de una seguida.'
              )}
            </p>
            {rated && <p className="fine">Rating de táctica: {Math.round(s.puzzle.r)}</p>}
            {mode === 'train' && theme && <p className="fine">Práctica por tema: no cambia tu rating.</p>}
            {mode !== 'test' && (
              <>
                <div className="aid-row">
                  <button className="btn" onClick={askHint} disabled={status !== 'playing' || !!hint?.full}>
                    <Lightbulb size={18} strokeWidth={1.5} /> {hint ? 'Otra pista' : 'Pista'}
                  </button>
                  <button className="btn ghost" onClick={showSolution} disabled={status !== 'playing'}>
                    <Eye size={18} strokeWidth={1.5} /> Ver la solución
                  </button>
                </div>
                <p className="fine">
                  {first === 'ko'
                    ? 'Este ya cuenta como fallo. Ahora, a entenderlo.'
                    : 'Pedir una pista o ver la solución cuenta como fallo.'}
                </p>
              </>
            )}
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
