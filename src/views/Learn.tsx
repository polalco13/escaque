import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { ArrowLeft, ArrowRight, BookA, Check, Crosshair, Footprints, Grid3x3, RotateCcw, Star, Swords, Timer, X } from 'lucide-react'
import { Board } from '../components/Board'
import { Focus } from '../components/Focus'
import { RevealParent } from '../components/Reveal'
import { GLOSSARY, NOTATION_HELP, PIECE_LESSONS } from '../lib/learn'
import { fig } from '../lib/notation'
import { REPERTOIRES } from '../lib/openings'
import { loadBank, type Puzzle } from '../lib/puzzleBank'
import { getState, update, useStore } from '../lib/store'
import { addXp, XP } from '../lib/xp'

type Lesson = 'board' | 'pieces' | 'notation' | 'mate' | 'glossary'

const LESSONS: { id: Lesson; title: string; text: string; icon: typeof Grid3x3 }[] = [
  { id: 'board', title: 'El tablero', text: 'Encuentra casillas contra el reloj: e4, f7, a1…', icon: Grid3x3 },
  { id: 'pieces', title: 'Las piezas', text: 'Cómo se mueve cada una. Recoge las estrellas.', icon: Footprints },
  { id: 'notation', title: 'Leer jugadas', text: 'Qué significa ♞f3 o exd5. Juégalas en el tablero.', icon: Crosshair },
  { id: 'mate', title: 'Jaque mate', text: 'Da mate en una jugada. La base de todo.', icon: Swords },
  { id: 'glossary', title: 'Glosario', text: 'Las palabras que salen en la app, explicadas.', icon: BookA },
]

/**
 * Lección terminada. La primera vez da todo el XP; al repetirla, un poco y solo si la has hecho bien
 * (así no se puede cumplir el objetivo del día tocando casillas al azar).
 */
const complete = (id: string, passed = true) => {
  const first = !getState().lessons[id]
  if (!first && !passed) return
  update((s) => ({ ...s, lessons: { ...s.lessons, [id]: Date.now() } }))
  addXp(first ? XP.lesson : XP.lessonRepeat)
}

export function Learn({ onBack }: { onBack: () => void }) {
  const s = useStore()
  const [open, setOpen] = useState<Lesson | null>(null)
  const back = () => setOpen(null)

  if (open === 'board') return <BoardQuiz onBack={back} />
  if (open === 'pieces') return <PieceLessons onBack={back} />
  if (open === 'notation') return <NotationQuiz onBack={back} />
  if (open === 'mate') return <MateInOne onBack={back} />
  if (open === 'glossary') return <Glossary onBack={back} />

  return (
    <div className="page narrow">
      <header className="page-head">
        <button className="btn ghost back" onClick={onBack}>
          <ArrowLeft size={18} strokeWidth={1.5} /> Entrenar
        </button>
        <p className="eyebrow">Aprende</p>
        <h1>Lo básico, desde cero</h1>
        <p className="muted">Si empiezas, haz estas lecciones en orden. Cada una te da XP y puedes repetirlas cuando quieras.</p>
      </header>
      <ul className="train-list">
        {LESSONS.map((l, i) => (
          <li key={l.id}>
            <button className="card train-card" onClick={() => setOpen(l.id)}>
              <span className="train-icon">
                <l.icon size={24} strokeWidth={1.5} />
              </span>
              <span className="eg-main">
                <strong>
                  {i + 1}. {l.title}
                </strong>
                <span className="muted">{l.text}</span>
              </span>
              <span className="train-meta">
                {s.lessons[l.id] ? <Check size={18} strokeWidth={2} className="ok" /> : null}
                <ArrowRight size={18} strokeWidth={1.5} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Head({ title, text, onBack }: { title: string; text: string; onBack: () => void }) {
  return (
    <header className="page-head">
      <button className="btn ghost back" onClick={onBack}>
        <ArrowLeft size={18} strokeWidth={1.5} /> Aprende
      </button>
      <h1>{title}</h1>
      <p className="muted">{text}</p>
    </header>
  )
}

function Done({ title, text, onAgain, onBack }: { title: string; text: string; onAgain: () => void; onBack: () => void }) {
  return (
    <div className="result">
      <RevealParent />
      <h2 className="result-title win">
        <Check size={26} strokeWidth={1.5} /> {title}
      </h2>
      <p className="muted">{text}</p>
      <div className="row">
        <button className="btn primary" onClick={onBack}>
          Seguir aprendiendo
        </button>
        <button className="btn" onClick={onAgain}>
          <RotateCcw size={18} strokeWidth={1.5} /> Repetir
        </button>
      </div>
    </div>
  )
}

// ——— 1. El tablero: encuentra la casilla ———

const FILES = 'abcdefgh'
const KINGS = '4k3/8/8/8/8/8/8/4K3 w - - 0 1'
const ROUNDS = 10
const randomSquare = () => FILES[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8))

function BoardQuiz({ onBack }: { onBack: () => void }) {
  const [round, setRound] = useState(0)
  const [target, setTarget] = useState(randomSquare)
  const [hits, setHits] = useState(0)
  const [miss, setMiss] = useState<string | null>(null)
  const [black, setBlack] = useState(false)
  const started = useRef(Date.now())
  const [time, setTime] = useState(0)
  const done = round >= ROUNDS

  useEffect(() => {
    if (done) return
    const id = setInterval(() => setTime(Math.floor((Date.now() - started.current) / 1000)), 500)
    return () => clearInterval(id)
  }, [done])

  const tap = (sq: string) => {
    if (done) return
    const hit = sq === target
    if (hit) {
      setHits((h) => h + 1)
      setMiss(null)
    } else setMiss(sq)
    const next = round + 1
    setRound(next)
    setTarget(randomSquare())
    if (next >= ROUNDS) complete('board', hits + (hit ? 1 : 0) >= 8)
  }

  const again = () => {
    started.current = Date.now()
    setTime(0)
    setRound(0)
    setHits(0)
    setMiss(null)
    setTarget(randomSquare())
    setBlack((b) => !b)
  }

  return (
    <div className="play">
      <Focus title="El tablero" onBack={onBack} />
      <div className="play-board">
        <Board
          fen={KINGS}
          orientation={black ? 'black' : 'white'}
          onSquareTap={tap}
          highlights={miss ? [miss] : []}
        />
      </div>
      <aside className="play-side card">
        <Head
          title="El tablero"
          text="Las columnas van de la a a la h y las filas del 1 al 8, siempre vistas desde las blancas. e4 es la columna e, fila 4."
          onBack={onBack}
        />
        {done ? (
          <Done
            title={`${hits} de ${ROUNDS} en ${time} s`}
            text={black ? 'Ahora lo has hecho desde el lado de las negras: las letras van al revés.' : 'La próxima vez el tablero estará girado, como si jugaras con negras.'}
            onAgain={again}
            onBack={onBack}
          />
        ) : (
          <>
            <p className="quiz-target">
              Toca <strong>{target}</strong>
            </p>
            <p className="fine">
              <Timer size={14} strokeWidth={1.5} /> {time} s · {round + 1} de {ROUNDS} · {hits} aciertos
            </p>
            {miss && <p className="error">Esa era {miss}.</p>}
          </>
        )}
      </aside>
    </div>
  )
}

// ——— 2. Las piezas: recoge las estrellas ———

/** Vuelve a dar el turno a las blancas (en la lección solo mueves tú). */
const whiteToMove = (fen: string) => {
  const f = fen.split(' ')
  f[1] = 'w'
  f[3] = '-'
  return f.join(' ')
}

function PieceLessons({ onBack }: { onBack: () => void }) {
  const [idx, setIdx] = useState(0)
  const lesson = PIECE_LESSONS[idx]
  const [fen, setFen] = useState(PIECE_LESSONS[0].fen)
  const [left, setLeft] = useState(PIECE_LESSONS[0].targets)
  const [moves, setMoves] = useState(0)
  const [note, setNote] = useState('')
  const [lastMove, setLastMove] = useState<[string, string] | null>(null)
  const finished = idx >= PIECE_LESSONS.length

  const load = (i: number) => {
    setIdx(i)
    const l = PIECE_LESSONS[i]
    if (!l) {
      complete('pieces')
      return
    }
    setFen(l.fen)
    setLeft(l.targets)
    setMoves(0)
    setNote('')
    setLastMove(null)
  }

  const onMove = (from: string, to: string) => {
    const c = new Chess(fen)
    let m
    try {
      m = c.move({ from, to, promotion: 'q' })
    } catch {
      return false
    }
    if (c.inCheck()) {
      setNote('En esta lección no hace falta dar jaque al rey rival: busca las estrellas.')
      return false
    }
    setFen(whiteToMove(c.fen()))
    setLastMove([m.from, m.to])
    setMoves((n) => n + 1)
    setNote('')
    setLeft((l) => l.filter((t) => t !== to))
    return true
  }

  if (finished)
    return (
      <div className="page narrow">
        <Head title="Las piezas" text="" onBack={onBack} />
        <Done
          title="¡Ya conoces todas las piezas!"
          text="Ahora toca aprender a leer las jugadas que hacen."
          onAgain={() => load(0)}
          onBack={onBack}
        />
      </div>
    )

  return (
    <div className="play">
      <Focus title="Las piezas" onBack={onBack} />
      <div className="play-board">
        <div className="test-progress">
          <span>
            Pieza {idx + 1} de {PIECE_LESSONS.length}
          </span>
          <div className="bar">
            <span style={{ width: `${(idx / PIECE_LESSONS.length) * 100}%` }} />
          </div>
        </div>
        <Board fen={fen} orientation="white" onMove={onMove} interactive={left.length > 0} lastMove={lastMove} stars={left} />
      </div>
      <aside className="play-side card">
        <Head title={`${lesson.icon} ${lesson.piece}`} text={lesson.how} onBack={onBack} />
        <p className="fine">{lesson.value}</p>
        {left.length ? (
          <p className="quiz-target">
            <Star size={20} strokeWidth={1.5} /> Recoge {left.length === 1 ? 'la estrella' : `las ${left.length} estrellas`}
          </p>
        ) : (
          <div className="result">
            <RevealParent />
            <h2 className="result-title win">
              <Check size={26} strokeWidth={1.5} /> ¡Hecho en {moves} jugadas!
            </h2>
            <button className="btn primary" onClick={() => load(idx + 1)}>
              {idx + 1 < PIECE_LESSONS.length ? 'Siguiente pieza' : 'Terminar'} <ArrowRight size={18} strokeWidth={1.5} />
            </button>
          </div>
        )}
        {note && <p className="error">{note}</p>}
      </aside>
    </div>
  )
}

// ——— 3. Leer jugadas ———

const NAMES: Record<string, string> = { p: 'el peón', n: 'el caballo', b: 'el alfil', r: 'la torre', q: 'la dama', k: 'el rey' }

/** Una posición de alguna línea de apertura y la jugada siguiente, para practicar la lectura. */
function randomStep() {
  const lines = REPERTOIRES.flatMap((r) => r.lines)
  const line = lines[Math.floor(Math.random() * lines.length)]
  const ply = Math.floor(Math.random() * Math.min(line.moves.length, 10))
  const c = new Chess()
  for (const m of line.moves.slice(0, ply)) c.move(m)
  const fen = c.fen()
  const move = c.move(line.moves[ply])
  return { fen, san: move.san, from: move.from, to: move.to, piece: move.piece, captured: !!move.captured, color: move.color }
}

function describeMove(m: ReturnType<typeof randomStep>) {
  let t = `${NAMES[m.piece]} ${m.captured ? 'captura en' : 'va a'} ${m.to}`
  if (m.san.startsWith('O-O')) t = m.san === 'O-O' ? 'enroque corto' : 'enroque largo'
  if (m.san.includes('+')) t += ', con jaque'
  return t
}

function NotationQuiz({ onBack }: { onBack: () => void }) {
  const [round, setRound] = useState(0)
  const [step, setStep] = useState(randomStep)
  const [hits, setHits] = useState(0)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const done = round >= ROUNDS

  const next = () => {
    const r = round + 1
    setRound(r)
    setFeedback(null)
    // Que no salga la misma jugada dos veces seguidas.
    let n = randomStep()
    for (let k = 0; k < 6 && n.san === step.san; k++) n = randomStep()
    setStep(n)
    if (r >= ROUNDS) complete('notation', hits >= 8)
  }

  const onMove = (from: string, to: string) => {
    if (feedback) return false
    const ok = from === step.from && to === step.to
    if (ok) setHits((h) => h + 1)
    setFeedback({ ok, text: `${fig(step.san)} = ${describeMove(step)}.` })
    return ok
  }

  const again = () => {
    setRound(0)
    setHits(0)
    setFeedback(null)
    setStep(randomStep())
  }

  return (
    <div className="play">
      <Focus title="Leer jugadas" onBack={onBack} />
      <div className="play-board">
        <Board
          fen={step.fen}
          orientation={step.color === 'w' ? 'white' : 'black'}
          onMove={onMove}
          interactive={!done && !feedback}
          arrows={feedback && !feedback.ok ? [{ startSquare: step.from, endSquare: step.to, color: 'rgba(127,194,138,.9)' }] : []}
        />
      </div>
      <aside className="play-side card">
        <Head title="Leer jugadas" text="Te enseñamos una jugada escrita y tú la haces en el tablero." onBack={onBack} />
        {done ? (
          <Done title={`${hits} de ${ROUNDS}`} text="Ya sabes leer las jugadas que verás en tus partidas y explicaciones." onAgain={again} onBack={onBack} />
        ) : (
          <>
            <p className="quiz-target">
              Juega <strong className="san-big">{fig(step.san)}</strong>
            </p>
            <p className="fine">
              {round + 1} de {ROUNDS} · mueven las {step.color === 'w' ? 'blancas' : 'negras'}
            </p>
            {feedback && (
              <div className={feedback.ok ? 'lesson' : 'coach-warning card'}>
                <RevealParent />
                <p>{feedback.ok ? '¡Bien! ' : 'Casi. '}{feedback.text}</p>
                <button className="btn primary" onClick={next}>
                  Siguiente <ArrowRight size={18} strokeWidth={1.5} />
                </button>
              </div>
            )}
            <details className="notation-help">
              <summary>¿Cómo se leen?</summary>
              <ul>
                {NOTATION_HELP.map((h) => (
                  <li key={h.sym}>
                    <strong>{h.sym}</strong> {h.text}
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
      </aside>
    </div>
  )
}

// ——— 4. Jaque mate en una ———

function MateInOne({ onBack }: { onBack: () => void }) {
  const [pool, setPool] = useState<Puzzle[]>([])
  const [round, setRound] = useState(0)
  const [hits, setHits] = useState(0)
  const [fen, setFen] = useState(KINGS)
  const [state, setState] = useState<'loading' | 'opponent' | 'playing' | 'ok' | 'ko'>('loading')
  const [lastMove, setLastMove] = useState<[string, string] | null>(null)
  const chess = useRef(new Chess())
  const done = round >= 5

  const puzzle = pool[round]
  const [loadError, setLoadError] = useState(false)
  const loadPool = () => {
    setLoadError(false)
    loadBank()
      .then((all) => {
        const mates = all.filter((p: Puzzle) => p.themes.includes('mateIn1') && p.rating < 1300)
        setPool([...mates].sort(() => Math.random() - 0.5).slice(0, 5))
      })
      .catch(() => setLoadError(true))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(loadPool, [])

  useEffect(() => {
    if (!puzzle) return
    chess.current = new Chess(puzzle.fen)
    /* eslint-disable react-hooks/set-state-in-effect -- preparar el puzzle al cambiar de ronda */
    setFen(puzzle.fen)
    setLastMove(null)
    setState('opponent')
    /* eslint-enable react-hooks/set-state-in-effect */
    const t = setTimeout(() => {
      const u = puzzle.moves[0]
      const m = chess.current.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
      setFen(chess.current.fen())
      setLastMove([m.from, m.to])
      setState('playing')
    }, 500)
    return () => clearTimeout(t)
  }, [puzzle])

  const orientation = useMemo(() => (puzzle ? (new Chess(puzzle.fen).turn() === 'w' ? 'black' : 'white') : 'white'), [puzzle])

  const onMove = (from: string, to: string) => {
    if (state !== 'playing') return false
    try {
      const m = chess.current.move({ from, to, promotion: 'q' })
      setFen(chess.current.fen())
      setLastMove([m.from, m.to])
    } catch {
      return false
    }
    const ok = chess.current.isCheckmate()
    if (ok) setHits((h) => h + 1)
    setState(ok ? 'ok' : 'ko')
    return true
  }

  const next = () => {
    const r = round + 1
    setRound(r)
    if (r >= 5) complete('mate', hits >= 4)
  }

  const again = () => {
    setRound(0)
    setHits(0)
    loadPool()
  }

  return (
    <div className="play">
      <Focus title="Jaque mate" onBack={onBack} />
      <div className="play-board">
        <Board fen={fen} orientation={orientation} onMove={onMove} interactive={state === 'playing'} lastMove={lastMove} />
      </div>
      <aside className="play-side card">
        <Head
          title="Jaque mate"
          text="Jaque mate es atacar al rey de forma que no pueda escapar: ni moverse, ni taparse, ni capturar a quien ataca. Encuentra el mate en una jugada."
          onBack={onBack}
        />
        {loadError ? (
          <div className="stack">
            <p className="error">No se han podido cargar los puzzles. Comprueba la conexión.</p>
            <button className="btn primary" onClick={loadPool}>
              Reintentar
            </button>
          </div>
        ) : done ? (
          <Done title={`${hits} de 5 mates`} text="Los mates en una salen en todas las partidas. ¡Búscalos siempre!" onAgain={again} onBack={onBack} />
        ) : state === 'ok' || state === 'ko' ? (
          <div className={state === 'ok' ? 'result' : 'coach-warning card'}>
            <RevealParent />
            <h2 className={`result-title ${state === 'ok' ? 'win' : 'loss'}`}>
              {state === 'ok' ? <Check size={26} strokeWidth={1.5} /> : <X size={26} strokeWidth={1.5} />}
              {state === 'ok' ? '¡Mate!' : 'No es mate'}
            </h2>
            {state === 'ko' && puzzle && (
              <p className="muted">El mate era {fig(sanOf(puzzle))}.</p>
            )}
            <button className="btn primary" onClick={next}>
              Siguiente <ArrowRight size={18} strokeWidth={1.5} />
            </button>
          </div>
        ) : (
          <p className="quiz-target">
            {round + 1} de 5 · mueves con {orientation === 'white' ? 'blancas' : 'negras'}
          </p>
        )}
      </aside>
    </div>
  )
}

/** La jugada de mate de un puzzle (en notación). */
function sanOf(p: Puzzle) {
  const c = new Chess(p.fen)
  const u0 = p.moves[0]
  c.move({ from: u0.slice(0, 2), to: u0.slice(2, 4), promotion: u0[4] })
  const u1 = p.moves[1]
  return c.move({ from: u1.slice(0, 2), to: u1.slice(2, 4), promotion: u1[4] }).san
}

// ——— 5. Glosario ———

function Glossary({ onBack }: { onBack: () => void }) {
  // El glosario cuenta como lección la primera vez que lo abres.
  useEffect(() => {
    if (!getState().lessons.glossary) complete('glossary')
  }, [])
  return (
    <div className="page narrow">
      <Head title="Glosario" text="Las palabras que verás en tus partidas, puzzles y explicaciones." onBack={onBack} />
      <section className="card stack">
        <p className="eyebrow">Cómo se escriben las jugadas</p>
        <ul className="glossary">
          {NOTATION_HELP.map((h) => (
            <li key={h.sym}>
              <strong>{h.sym}</strong>
              <span>{h.text}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card stack">
        <p className="eyebrow">Palabras</p>
        <ul className="glossary">
          {GLOSSARY.map((t) => (
            <li key={t.id} id={`term-${t.id}`}>
              <strong>{t.word}</strong>
              <span>{t.def}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
