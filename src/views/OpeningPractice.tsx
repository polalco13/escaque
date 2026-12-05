import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import type { Arrow } from 'react-chessboard'
import { Check, Lightbulb, Loader2, RotateCcw, X } from 'lucide-react'
import { Board } from '../components/Board'
import { Focus } from '../components/Focus'
import { RevealParent } from '../components/Reveal'
import { MarkTag } from '../components/Marks'
import { arrowsFor, COLOR, kindOf } from '../lib/marks'
import { Engine } from '../lib/engine'
import { treeOf } from '../lib/library'
import { deviates, evaluateMove, LEVELS, levelFor, MAX_PLIES, pickBook, pickHuman, PRACTICE_PLIES, type Level } from '../lib/practice'
import { goodReplies, judge, opponentChoices, type Opening, type TreeNode } from '../lib/tree'
import { estimate, useStore } from '../lib/store'
import { fig } from '../lib/notation'
import { play as sound } from '../lib/sound'
import { addXp, XP } from '../lib/xp'

type Played = { san: string; from: string; to: string; ply: number; byMe: boolean; node: TreeNode | null }
/** Dónde va la partida: `node` es la posición del libro, o null si ya se ha salido. */
type Pos = { fen: string; ply: number; node: TreeNode | null; moves: Played[] }
type Miss = { text: string; arrows: Arrow[] }

const label = (p: { ply: number; san: string }) => `${Math.ceil(p.ply / 2)}${p.ply % 2 ? '.' : '…'}${fig(p.san)}`
const arrowOf = (uci: string | null): Arrow[] => (uci ? [{ startSquare: uci.slice(0, 2), endSquare: uci.slice(2, 4), color: COLOR.good }] : [])

/** Juega `uci` y sigue en el libro si la jugada está en él. */
function advance(pos: Pos, uci: string, byMe: boolean): Pos {
  const c = new Chess(pos.fen)
  const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  const node = pos.node?.children.find((n) => n.from === m.from && n.to === m.to) ?? null
  const ply = pos.ply + 1
  return { fen: c.fen(), ply, node, moves: [...pos.moves, { san: m.san, from: m.from, to: m.to, ply, byMe, node }] }
}

/**
 * Practicar una apertura contra un rival de un Elo dado. En el libro tienes que encontrar sus jugadas; si el rival
 * (o tú) se sale, Stockfish juzga tus jugadas hasta la jugada 10, como en una partida de verdad.
 */
export function Practice({
  op,
  color,
  onExit,
  onDone,
}: {
  op: Opening
  color: 'w' | 'b'
  onExit: () => void
  /** Cuando termina una partida (la sesión de estudio lo usa para marcar el paso). */
  onDone?: () => void
}) {
  const s = useStore()
  const [level, setLevel] = useState<Level>(() => levelFor(estimate(s)?.r))
  const root = treeOf(op)
  const startPlies = op.start.split(' ').length
  const initial: Pos = { fen: root.fen, ply: 0, node: root, moves: [] }
  const [pos, setPos] = useState<Pos>(initial)
  /** Tu jugada fuera del libro mientras Stockfish la mira (se ve en el tablero). */
  const [pending, setPending] = useState<Pos | null>(null)
  const [wrong, setWrong] = useState<Miss | null>(null)
  const [hint, setHint] = useState<Arrow[] | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [mistakes, setMistakes] = useState(0)
  const [round, setRound] = useState(0)
  const [engineDown, setEngineDown] = useState(false)

  const engine = useRef<Engine | null>(null)
  const getEngine = () => (engine.current ??= new Engine())
  /** Cambia al empezar otra partida: lo que llega de antes se descarta. */
  const token = useRef(0)
  useEffect(
    () => () => {
      token.current++
      engine.current?.terminate()
    },
    [],
  )
  const engineFailed = () => {
    engine.current?.terminate()
    engine.current = null
    setEngineDown(true)
  }

  const turn = pos.fen.split(' ')[1] as 'w' | 'b'
  const mine = turn === color
  const over = useMemo(() => new Chess(pos.fen).isGameOver(), [pos.fen])
  const book = pos.node ? goodReplies(pos.node) : []
  const bookNext = pos.node ? (mine ? book : opponentChoices(pos.node)) : []
  // Sin motor solo se puede seguir dentro del libro.
  const done = over || pos.ply >= MAX_PLIES || (!bookNext.length && (pos.ply >= PRACTICE_PLIES || engineDown))
  const leftAt = pos.moves.find((m) => !m.node)

  // El rival juega solo.
  useEffect(() => {
    if (done || mine || pending) return
    const t = token.current
    let cancelled = false
    const stale = () => cancelled || token.current !== t
    const started = Date.now()
    ;(async () => {
      let uci: string | null = null
      const n = pos.node
      // Cerca del final ya no se sale: si no, la práctica acabaría sin que pudieras contestar.
      const late = pos.ply >= PRACTICE_PLIES - 2
      if (n && opponentChoices(n).length && (engineDown || late || !deviates(pos.ply, startPlies, level))) {
        const c = pickBook(n, level)
        uci = c ? c.from + c.to : null
      } else if (!engineDown) {
        try {
          const cands = await getEngine().searchMulti(pos.fen, 'depth 10', 5, { timeoutMs: 15_000, skip: stale })
          const legal = new Chess(pos.fen).moves({ verbose: true }).map((m) => m.lan)
          uci = pickHuman(cands, turn, level, legal)
        } catch {
          if (!stale()) engineFailed()
          return
        }
      }
      if (!uci || stale()) return
      await new Promise((r) => setTimeout(r, Math.max(0, (pos.ply === 0 ? 500 : 450) - (Date.now() - started))))
      if (!stale()) setPos(advance(pos, uci, false))
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, mine, done, pending, level, engineDown])

  // La experiencia se da una sola vez por partida.
  const paid = useRef(-1)
  useEffect(() => {
    if (!done || paid.current === round) return
    paid.current = round
    addXp(mistakes ? XP.openingFailed : XP.openingPerfect)
    onDone?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, round, mistakes])

  const miss = (text: string, arrows: Arrow[]) => {
    if (!wrong && !hint) setMistakes((m) => m + 1)
    setWrong({ text, arrows })
    setInfo(null)
    sound('bad')
  }

  const accept = (next: Pos, note: string | null = null) => {
    setPos(next)
    setWrong(null)
    setHint(null)
    setInfo(note)
  }

  const onMove = (from: string, to: string) => {
    if (!mine || done || pending) return false
    let m
    try {
      m = new Chess(pos.fen).move({ from, to, promotion: 'q' })
    } catch {
      return false
    }
    const n = pos.node
    if (n) {
      const v = judge(n, from, to)
      if (v.kind === 'good') {
        accept(advance(pos, m.lan, true))
        return true
      }
      if (v.kind === 'mistake') {
        miss(`Esa jugada es un error${v.node.note ? `: ${v.node.note}` : '.'}`, arrowsFor(book))
        return false
      }
    }
    if (engineDown) {
      miss('Esa no es la jugada del libro.', arrowsFor(book))
      return false
    }
    // Fuera del libro: la jugada se ve en el tablero mientras Stockfish la juzga.
    const inBook = book.length > 0
    const next = advance(pos, m.lan, true)
    const t = token.current
    setPending(next)
    setWrong(null)
    setHint(null)
    setInfo(null)
    evaluateMove(getEngine(), pos.fen, m.lan, turn, () => token.current !== t)
      .then((r) => {
        if (!r || token.current !== t) return
        setPending(null)
        const { kind, label: name } = r.verdict
        const best = r.best ? fig(r.best) : null
        const bookMoves = book.map((b) => fig(b.san)).join(' o ')
        if (kind === 'good' || (!inBook && kind === 'dubious')) {
          accept(
            next,
            inBook
              ? `${fig(m.san)} no está en el libro, pero Stockfish la da por buena. El libro juega ${bookMoves}.`
              : kind === 'dubious' && best
                ? `${fig(m.san)} es algo imprecisa: Stockfish prefería ${best}.`
                : null,
          )
          return
        }
        if (inBook) miss(`${name}: ${fig(m.san)} no está en el libro y Stockfish tampoco la ve bien. El libro juega ${bookMoves}.`, arrowsFor(book))
        else miss(`${name}${best ? `: Stockfish prefiere ${best}` : ''}.`, arrowOf(r.bestUci))
      })
      .catch(() => {
        if (token.current !== t) return
        setPending(null)
        engineFailed()
        if (inBook) miss('Esa no es la jugada del libro.', arrowsFor(book))
      })
    return true
  }

  const askHint = () => {
    setMistakes((m) => m + 1)
    if (book.length) {
      setHint(arrowsFor(book))
      return
    }
    setHint([])
    const t = token.current
    getEngine()
      .search(pos.fen, 'depth 12', { timeoutMs: 15_000 })
      .then((r) => token.current === t && setHint(arrowOf(r.best)))
      .catch(() => token.current === t && engineFailed())
  }

  const restart = (l = level) => {
    token.current++
    // Otra partida, otra oportunidad para Stockfish (si falló, ya se cerró y se abrirá uno nuevo).
    setEngineDown(false)
    setLevel(l)
    setPos(initial)
    setPending(null)
    setWrong(null)
    setHint(null)
    setInfo(null)
    setMistakes(0)
    setRound((r) => r + 1)
  }

  const shown = pending ?? pos
  const last = shown.moves[shown.moves.length - 1]
  const ended = pos.node ? pos.node.ends.map((i) => op.lines[i]) : []
  const arrows = done || pending ? [] : (wrong?.arrows ?? hint ?? [])
  const mate = over && new Chess(pos.fen).isCheckmate()

  return (
    <div className="play">
      <Focus title={`Practicar · ${op.name}`} onBack={onExit} />
      <div className="play-board">
        <div className="test-progress">
          <span>
            Juegas con {color === 'w' ? 'blancas' : 'negras'} · {mistakes ? `${mistakes} ${mistakes === 1 ? 'fallo' : 'fallos'}` : 'sin fallos'}
          </span>
        </div>
        <Board
          fen={shown.fen}
          orientation={color === 'w' ? 'white' : 'black'}
          onMove={onMove}
          interactive={mine && !done && !pending}
          lastMove={last ? [last.from, last.to] : null}
          arrows={arrows}
        />
      </div>
      <aside className="play-side card">
        <div className="practice-level">
          <span className="muted">Rival de</span>
          <div className="segmented" role="radiogroup" aria-label="Nivel del rival">
            {LEVELS.map((l) => (
              <button key={l.elo} role="radio" aria-checked={level.elo === l.elo} onClick={() => l.elo !== level.elo && restart(l)}>
                {l.elo}
              </button>
            ))}
          </div>
        </div>
        <h2 className="puzzle-prompt">
          {done ? 'Fin de la práctica' : pending ? 'Stockfish mira tu jugada…' : mine ? 'Tu jugada' : 'Juega el rival…'}
        </h2>
        <ol className="line-moves">
          {shown.moves.map((p) => (
            <li key={p.ply} className={`${p.byMe ? 'mine' : ''} ${p.node ? '' : 'off'}`}>
              {p.ply % 2 ? `${Math.ceil(p.ply / 2)}. ` : ''}
              {fig(p.san)}
            </li>
          ))}
        </ol>
        {leftAt && (
          <p className="fine">
            Fuera del libro desde {label(leftAt)} ({leftAt.byMe ? 'tu jugada' : 'el rival'}). Ahora Stockfish juzga tus jugadas.
          </p>
        )}
        {last?.node?.note && !done && (
          <p className={`lesson note-${kindOf(last.node)}`}>
            <strong>{label(last)}</strong> <MarkTag n={last.node} /> {fig(last.node.note)}
          </p>
        )}
        {pending && (
          <p className="muted">
            <Loader2 size={14} strokeWidth={1.5} className="spin" /> No está en el libro: Stockfish la está mirando…
          </p>
        )}
        {info && !done && <p className="lesson">{info}</p>}
        {wrong && !done && (
          <p className="error">
            <RevealParent />
            {fig(wrong.text)} {wrong.arrows.length ? 'La flecha verde es la buena.' : ''}
          </p>
        )}
        {engineDown && !done && <p className="fine">Stockfish no responde: sigue la práctica solo con el libro.</p>}
        {done ? (
          <div className="result">
            <RevealParent />
            <h2 className={`result-title ${mistakes ? 'loss' : 'win'}`}>
              {mistakes ? <X size={26} strokeWidth={1.5} /> : <Check size={26} strokeWidth={1.5} />}
              {mistakes ? `${mistakes} ${mistakes === 1 ? 'fallo' : 'fallos'}` : 'Perfecta'}
            </h2>
            {mate && <p className="lesson">{turn === color ? 'Te han dado jaque mate.' : '¡Jaque mate! El rival ha caído.'}</p>}
            {pos.node?.note && (
              <p className={`lesson note-${kindOf(pos.node)}`}>
                <strong>{last && label(last)}</strong> {fig(pos.node.note)}
              </p>
            )}
            {ended.length ? (
              ended.map((l) => (
                <div key={l.name} className="ended">
                  <p className="eyebrow">{fig(l.name)}</p>
                  <p>{fig(l.idea)}</p>
                </div>
              ))
            ) : leftAt ? (
              <p className="muted">
                La partida salió del libro en {label(leftAt)}, como pasa en las partidas de verdad. Lo que cuenta a partir de ahí:
                desarrollar, enrocar y no dejar piezas sin defender.
              </p>
            ) : (
              <p className="muted">Hasta aquí llega la biblioteca en esta línea: a partir de aquí, sigue el plan de la apertura.</p>
            )}
            <button className="btn primary" onClick={() => restart()}>
              <RotateCcw size={18} strokeWidth={1.5} /> Otra partida
            </button>
          </div>
        ) : (
          mine &&
          !pending &&
          !wrong &&
          !hint && (
            <button className="btn ghost" onClick={askHint}>
              <Lightbulb size={18} strokeWidth={1.5} /> Pista
            </button>
          )
        )}
        <button className="btn ghost" onClick={onExit}>
          Salir
        </button>
      </aside>
    </div>
  )
}
