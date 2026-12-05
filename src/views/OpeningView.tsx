import { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  Eye,
  Lightbulb,
  Loader2,
  RotateCcw,
  Swords,
  TriangleAlert,
  X,
} from 'lucide-react'
import { Board } from '../components/Board'
import { Explain } from '../components/Explain'
import { Engine, EngineError, MATE_SCORE } from '../lib/engine'
import { uciToSan } from '../lib/analysis'
import { verdictOf, type Verdict } from '../lib/insights'
import { Focus } from '../components/Focus'
import { RevealParent } from '../components/Reveal'
import { DrillSession, type Item } from './Openings'
import { libLineId, openingById, treeOf } from '../lib/library'
import { goodReplies, judge, moveLabel, nodeAt, opponentChoices, pathOf, pickOpponent, trail, type Opening, type TreeNode } from '../lib/tree'
import { useStore } from '../lib/store'
import { fig } from '../lib/notation'
import { play as sound } from '../lib/sound'
import { addXp, XP } from '../lib/xp'

type Tab = 'explore' | 'lines' | 'practice'
const sideOf = (n: TreeNode) => n.fen.split(' ')[1] as 'w' | 'b'
const COLOR = { good: 'rgba(127,194,138,.9)', dubious: 'rgba(235,154,74,.9)', bad: 'rgba(228,107,93,.9)' }
const kindOf = (n: TreeNode) => (n.mark === '?' ? 'bad' : n.mark === '?!' ? 'dubious' : 'good')
const arrowsFor = (nodes: TreeNode[]) => nodes.map((c) => ({ startSquare: c.from, endSquare: c.to, color: COLOR[kindOf(c)] }))


// ——— ¿Y si juego otra? Una jugada fuera del libro se juzga con Stockfish ———

type ProbeResult = { verdict: Verdict; best: string | null; bestUci: string | null }
type Probe = { san: string; uci: string; from: string; to: string; fen: string; mover: 'w' | 'b'; result?: ProbeResult; failed?: boolean }

let engine: Engine | null = null

/**
 * Juzga una jugada fuera del libro. `stale` dice si ya no hace falta (el usuario ha hecho otra cosa): entonces las
 * búsquedas en cola se saltan y devuelve null, para que la última jugada no espere a las anteriores.
 */
async function probeMove(fenBefore: string, uci: string, mover: 'w' | 'b', stale: () => boolean, retry = true): Promise<ProbeResult | null> {
  engine ??= new Engine()
  const e = engine
  try {
    const opts = { timeoutMs: 15_000, skip: stale }
    const best = await e.search(fenBefore, 'depth 12', opts)
    if (best.skipped) return null
    const c = new Chess(fenBefore)
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    let afterCp = 0
    if (c.isCheckmate()) afterCp = mover === 'w' ? MATE_SCORE : -MATE_SCORE
    else if (!c.isGameOver()) {
      const after = await e.search(c.fen(), 'depth 12', opts)
      if (after.skipped) return null
      afterCp = after.cp
    }
    return { verdict: verdictOf(best.cp, afterCp, mover), bestUci: best.best, best: uciToSan(fenBefore, best.best) }
  } catch (err) {
    if (stale()) return null
    // Si otro análisis cerró el motor mientras este esperaba en la cola, se prueba una vez con uno nuevo.
    if (engine !== e && retry && err instanceof EngineError && err.message === 'terminated') return probeMove(fenBefore, uci, mover, stale, false)
    // Motor colgado: se cierra y el siguiente intento abre otro.
    if (engine === e) engine = null
    e.terminate({ fail: true })
    throw err
  }
}

const PROBE_MARK = { good: 'key', dubious: 'dubious', bad: 'bad' } as const

function MarkTag({ n }: { n: TreeNode }) {
  if (n.mark === '?') return <span className="mark bad">Error</span>
  if (n.mark === '?!') return <span className="mark dubious">Dudosa</span>
  if (n.mark === '!') return <span className="mark key">Clave</span>
  return null
}

export function OpeningView({ id, at, as, onBack }: { id: string; at?: string; as?: 'w' | 'b'; onBack: () => void }) {
  const op = openingById(id)
  if (!op)
    return (
      <div className="page narrow">
        <p className="muted">Esta apertura ya no está en la biblioteca.</p>
        <button className="btn" onClick={onBack}>
          <ArrowLeft size={18} strokeWidth={1.5} /> Volver
        </button>
      </div>
    )
  return <Explorer op={op} at={at} as={as} onBack={onBack} />
}

function Explorer({ op, at, as, onBack }: { op: Opening; at?: string; as?: 'w' | 'b'; onBack: () => void }) {
  const s = useStore()
  const root = treeOf(op)
  const [path, setPath] = useState(() => (at && nodeAt(root, at) ? at : op.start))
  const [flip, setFlip] = useState((as ?? op.side) === 'b')
  const [probe, setProbe] = useState<Probe | null>(null)
  const probeId = useRef(0)
  const [tab, setTab] = useState<Tab>('explore')
  const [drill, setDrill] = useState<Item[] | null>(null)
  const [practice, setPractice] = useState<'w' | 'b' | null>(null)

  const node = nodeAt(root, path) ?? root
  const steps = trail(root, path)
  const goTo = (id: string) => {
    setPath(id)
    setProbe(null)
    probeId.current++
  }
  const back = () => goTo(steps.length > 1 ? steps[steps.length - 2].id : '')
  // «Adelante» sigue la jugada buena más jugada.
  const next = [...goodReplies(node)].sort((a, b) => b.lines.length - a.lines.length)[0] ?? node.children[0]
  const forward = () => next && goTo(next.id)

  // Las flechas del teclado solo mueven el explorador cuando se ve (no durante un repaso o una práctica).
  const keys = useRef({ back, forward, active: true })
  useEffect(() => {
    keys.current = { back, forward, active: !drill && !practice }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!keys.current.active || (e.target as HTMLElement).closest('input, textarea')) return
      if (e.key === 'ArrowLeft') keys.current.back()
      if (e.key === 'ArrowRight') keys.current.forward()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const turn = sideOf(node)
  if (drill) return <DrillSession items={drill} onClose={() => setDrill(null)} />
  if (practice) return <Practice op={op} color={practice} onExit={() => setPractice(null)} />

  const onMove = (from: string, to: string) => {
    if (from === to) return false
    const v = judge(node, from, to)
    if (v.kind === 'offbook') {
      // No está en el libro: Stockfish dice si es jugable o un error (la jugada no se hace).
      let m
      try {
        m = new Chess(node.fen).move({ from, to, promotion: 'q' })
      } catch {
        return false
      }
      const p: Probe = { san: m.san, uci: from + to + (m.promotion ?? ''), from, to, fen: node.fen, mover: turn }
      const t = ++probeId.current
      setProbe(p)
      const stale = () => probeId.current !== t
      probeMove(p.fen, p.uci, p.mover, stale)
        .then((result) => result && !stale() && setProbe({ ...p, result }))
        .catch(() => probeId.current === t && setProbe({ ...p, failed: true }))
      return false
    }
    goTo(v.node.id)
    return true
  }

  const ended = node.ends.map((i) => op.lines[i])
  const namesThrough = (c: TreeNode) => {
    const names = [...new Set(c.lines.map((i) => op.lines[i].name))]
    return names.length > 2 ? `${names.slice(0, 2).join(' · ')} y ${names.length - 2} más` : names.join(' · ')
  }

  return (
    <div className="play">
      <Focus title={op.name} onBack={onBack} />
      <div className="play-board">
        <Board
          fen={node.fen}
          orientation={flip ? 'black' : 'white'}
          onMove={onMove}
          interactive
          lastMove={node.ply ? [node.from, node.to] : null}
          arrows={
            tab !== 'explore'
              ? []
              : [
                  ...arrowsFor(node.children),
                  ...(probe
                    ? [{ startSquare: probe.from, endSquare: probe.to, color: probe.result ? COLOR[probe.result.verdict.kind] : 'rgba(155,154,141,.9)' }]
                    : []),
                ]
          }
        />
        <div className="explore-nav" role="group" aria-label="Moverse por la línea">
          <button className="icon-btn" aria-label="Al principio" onClick={() => goTo('')} disabled={!node.ply}>
            <ChevronsLeft size={20} strokeWidth={1.5} />
          </button>
          <button className="icon-btn" aria-label="Jugada anterior" onClick={back} disabled={!node.ply}>
            <ChevronLeft size={20} strokeWidth={1.5} />
          </button>
          <button className="icon-btn" aria-label="Jugada siguiente" onClick={forward} disabled={!next}>
            <ChevronRight size={20} strokeWidth={1.5} />
          </button>
          <button className="icon-btn" aria-label="Girar el tablero" onClick={() => setFlip((f) => !f)}>
            <ArrowUpDown size={20} strokeWidth={1.5} />
          </button>
          <span className="explore-legend">
            <span className="lg good" /> buena <span className="lg dubious" /> dudosa <span className="lg bad" /> error
          </span>
        </div>
      </div>

      <aside className="play-side card">
        <p className="eyebrow">{op.side === 'w' ? `Con blancas · 1.${op.family}` : `Con negras contra 1.${op.family}`}</p>
        <h2 className="puzzle-prompt">{op.name}</h2>
        <div className="segmented" role="radiogroup" aria-label="Sección">
          {(
            [
              ['explore', 'Explorar'],
              ['lines', 'Variantes'],
              ['practice', 'Practicar'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} role="radio" aria-checked={tab === k} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'explore' && (
          <>
            {steps.length > 0 && (
              <ol className="trail" aria-label="Jugadas">
                {steps.map((n) => (
                  <li key={n.id}>
                    <button className={n.id === path ? 'is-active' : ''} onClick={() => goTo(n.id)}>
                      {n.ply % 2 ? `${Math.ceil(n.ply / 2)}.` : ''}
                      {fig(n.san)}
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {node.ply === 0 ? (
              <div className="stack-sm">
                <p>{fig(op.summary)}</p>
                <p className="plan">
                  <strong>Con blancas:</strong> {fig(op.plans.w)}
                </p>
                <p className="plan">
                  <strong>Con negras:</strong> {fig(op.plans.b)}
                </p>
              </div>
            ) : (
              (node.note || node.mark) && (
                <p className={`lesson note-${kindOf(node)}`}>
                  <strong>{fig(moveLabel(node))}</strong> <MarkTag n={node} /> {node.note ? fig(node.note) : ''}
                </p>
              )
            )}
            {ended.map((l) => (
              <div key={l.name} className="ended">
                <p className="eyebrow">Fin de «{fig(l.name)}»</p>
                <p>{fig(l.idea)}</p>
              </div>
            ))}
            {probe && (
              <div className="probe">
                <RevealParent />
                <p>
                  <strong>{fig(probe.san)}</strong> no está en el libro.{' '}
                  {probe.result ? (
                    <>
                      <span className={`mark ${PROBE_MARK[probe.result.verdict.kind]}`}>{probe.result.verdict.label}</span>{' '}
                      {probe.result.verdict.kind === 'good'
                        ? 'Según Stockfish es una jugada sana: puedes jugarla, aunque aquí no se estudie.'
                        : probe.result.best
                          ? `Stockfish prefiere ${fig(probe.result.best)}.`
                          : ''}
                    </>
                  ) : probe.failed ? (
                    'No se ha podido analizar ahora.'
                  ) : (
                    <span className="muted">
                      <Loader2 size={14} strokeWidth={1.5} className="spin" /> Stockfish la está mirando…
                    </span>
                  )}
                </p>
                {probe.result && probe.result.verdict.kind !== 'good' && (
                  <Explain fenBefore={probe.fen} uci={probe.uci} userColor={probe.mover} bestUci={probe.result.bestUci} />
                )}
              </div>
            )}
            {node.children.length > 0 ? (
              <>
                <p className="eyebrow">{turn === 'w' ? 'Juegan blancas' : 'Juegan negras'}</p>
                <ul className="next-moves">
                  {node.children.map((c) => (
                    <li key={c.id}>
                      <button className={`next ${kindOf(c)}`} onClick={() => goTo(c.id)}>
                        <span className="next-san">{fig(c.san)}</span>
                        <span className="next-body">
                          <span className="next-names">{fig(namesThrough(c))}</span>
                          {c.note && <span className="muted">{fig(c.note)}</span>}
                        </span>
                        <MarkTag n={c} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <button className="btn" onClick={() => goTo(op.start)}>
                <RotateCcw size={18} strokeWidth={1.5} /> Volver al inicio de la apertura
              </button>
            )}
          </>
        )}

        {tab === 'lines' &&
          (op.side === 'w' ? (['w', 'b'] as const) : (['b', 'w'] as const)).map((side) => {
            const lines = op.lines.map((l, i) => ({ l, i })).filter((x) => x.l.as === side)
            if (!lines.length) return null
            const fresh = lines.filter((x) => !s.cards[libLineId(op, x.l.name)])
            return (
              <section key={side} className="stack-sm">
                <div className="row-between">
                  <h3>{side === 'w' ? 'Si llevas blancas' : 'Si llevas negras'}</h3>
                  {fresh.length > 1 && (
                    <button
                      className="btn ghost small"
                      onClick={() => setDrill(fresh.map((x) => ({ id: libLineId(op, x.l.name), learn: true })))}
                    >
                      Aprender las {fresh.length}
                    </button>
                  )}
                </div>
                <ul className="var-list">
                  {lines.map(({ l, i }) => {
                    const lid = libLineId(op, l.name)
                    const card = s.cards[lid]
                    return (
                      <li key={l.name} className="var-row">
                        <div className="var-main">
                          <strong>
                            {l.kind === 'trap' && <TriangleAlert size={16} strokeWidth={1.5} className="trap-icon" aria-label="Trampa" />}
                            {fig(l.name)}
                          </strong>
                          <span className="muted">{fig(l.idea)}</span>
                        </div>
                        <div className="var-actions">
                          <button
                            className="btn small"
                            onClick={() => {
                              goTo(pathOf(op, i))
                              setFlip(l.as === 'b')
                              setTab('explore')
                            }}
                          >
                            <Eye size={16} strokeWidth={1.5} /> Ver
                          </button>
                          <button className="btn small" onClick={() => setDrill([{ id: lid, learn: !card }])}>
                            {card ? <RotateCcw size={16} strokeWidth={1.5} /> : <BookOpen size={16} strokeWidth={1.5} />}
                            {card ? 'Repasar' : 'Aprender'}
                          </button>
                          {card && <span className={`box-dots b${card.box}`} aria-label={`En tu repaso: nivel ${card.box} de 7`} />}
                          {card && card.due <= Date.now() && <span className="due-today">toca hoy</span>}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        {tab === 'lines' && <p className="fine">Al aprender una línea entra en tu repaso espaciado, junto a tu repertorio.</p>}

        {tab === 'practice' && (
          <div className="stack-sm">
            <p>
              La app juega el otro bando y elige variantes al azar, errores incluidos, para que aprendas a castigarlos. Tú
              tienes que encontrar la jugada del libro.
            </p>
            <button className="btn primary big" onClick={() => setPractice('w')}>
              <Swords size={20} strokeWidth={1.5} /> Practicar con blancas
            </button>
            <button className="btn big" onClick={() => setPractice('b')}>
              <Swords size={20} strokeWidth={1.5} /> Practicar con negras
            </button>
            <p className="fine">
              {op.side === 'w'
                ? 'Con blancas la juegas tú; con negras aprendes a contrarrestarla.'
                : 'Con negras la juegas tú; con blancas aprendes a contrarrestarla.'}
            </p>
          </div>
        )}
      </aside>
    </div>
  )
}

function Practice({ op, color, onExit }: { op: Opening; color: 'w' | 'b'; onExit: () => void }) {
  const root = treeOf(op)
  const [node, setNode] = useState(root)
  const [wrong, setWrong] = useState<string | null>(null)
  const [hint, setHint] = useState(false)
  const [mistakes, setMistakes] = useState(0)
  const [round, setRound] = useState(0)
  const mine = sideOf(node) === color
  const done = mine ? goodReplies(node).length === 0 : opponentChoices(node).length === 0
  const steps = trail(root, node.id)

  // El rival juega solo.
  useEffect(() => {
    if (done || mine) return
    const t = setTimeout(() => {
      const c = pickOpponent(node)
      if (c) setNode(c)
    }, node.ply === 0 ? 500 : 450)
    return () => clearTimeout(t)
  }, [node, mine, done])

  // La experiencia se da una sola vez por ronda.
  const paid = useRef(-1)
  useEffect(() => {
    if (!done || paid.current === round) return
    paid.current = round
    addXp(mistakes ? XP.openingFailed : XP.openingPerfect)
  }, [done, round, mistakes])

  const miss = (text: string) => {
    if (!wrong && !hint) setMistakes((m) => m + 1)
    setWrong(text)
    sound('bad')
  }

  const onMove = (from: string, to: string) => {
    if (!mine || done || from === to) return false
    const v = judge(node, from, to)
    if (v.kind === 'good') {
      setNode(v.node)
      setWrong(null)
      setHint(false)
      return true
    }
    if (v.kind === 'mistake') miss(`Esa jugada es un error${v.node.note ? `: ${v.node.note}` : '.'}`)
    else miss('Esa no es la jugada del libro.')
    return false
  }

  const restart = () => {
    setNode(root)
    setWrong(null)
    setHint(false)
    setMistakes(0)
    setRound((r) => r + 1)
  }

  const ended = node.ends.map((i) => op.lines[i])
  const showArrows = (wrong || hint) && mine && !done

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
          fen={node.fen}
          orientation={color === 'w' ? 'white' : 'black'}
          onMove={onMove}
          interactive={mine && !done}
          lastMove={node.ply ? [node.from, node.to] : null}
          arrows={showArrows ? arrowsFor(goodReplies(node)) : []}
        />
      </div>
      <aside className="play-side card">
        <p className="eyebrow">{op.name}</p>
        <h2 className="puzzle-prompt">{done ? 'Fin de la línea' : mine ? 'Tu jugada' : 'Juega el rival…'}</h2>
        <ol className="line-moves">
          {steps.map((n) => (
            <li key={n.id} className={sideOf(n) !== color ? 'mine' : ''}>
              {n.ply % 2 ? `${Math.ceil(n.ply / 2)}. ` : ''}
              {fig(n.san)}
            </li>
          ))}
        </ol>
        {node.ply > 0 && node.note && !done && (
          <p className={`lesson note-${kindOf(node)}`}>
            <strong>{fig(moveLabel(node))}</strong> <MarkTag n={node} /> {fig(node.note)}
          </p>
        )}
        {wrong && (
          <p className="error">
            <RevealParent />
            {fig(wrong)} Las flechas verdes son las buenas.
          </p>
        )}
        {done ? (
          <div className="result">
            <RevealParent />
            <h2 className={`result-title ${mistakes ? 'loss' : 'win'}`}>
              {mistakes ? <X size={26} strokeWidth={1.5} /> : <Check size={26} strokeWidth={1.5} />}
              {mistakes ? `${mistakes} ${mistakes === 1 ? 'fallo' : 'fallos'}` : 'Perfecta'}
            </h2>
            {node.note && (
              <p className={`lesson note-${kindOf(node)}`}>
                <strong>{fig(moveLabel(node))}</strong> {fig(node.note)}
              </p>
            )}
            {ended.length ? (
              ended.map((l) => (
                <div key={l.name} className="ended">
                  <p className="eyebrow">{fig(l.name)}</p>
                  <p>{fig(l.idea)}</p>
                </div>
              ))
            ) : (
              <p className="muted">Hasta aquí llega la biblioteca en esta línea: a partir de aquí, sigue el plan de la apertura.</p>
            )}
            <button className="btn primary" onClick={restart}>
              <RotateCcw size={18} strokeWidth={1.5} /> Otra variante
            </button>
          </div>
        ) : (
          mine &&
          !wrong &&
          !hint && (
            <button
              className="btn ghost"
              onClick={() => {
                setHint(true)
                setMistakes((m) => m + 1)
              }}
            >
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
