import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { Board } from '../components/Board'
import { Explain } from '../components/Explain'
import { Engine } from '../lib/engine'
import { analyseGame, phaseOf, TAG_LABEL, winPct, type Analysis, type Tag } from '../lib/analysis'
import { isBotGame, update, useStore } from '../lib/store'
import { fig } from '../lib/notation'
import { gameCardKeys, withAnalysis } from '../lib/review'

type Props = { gameId: string; onBack: () => void; onPractice: () => void }

const TAG_COLOR: Record<Tag, string> = { inaccuracy: 'var(--info)', mistake: 'var(--warn)', blunder: 'var(--bad)' }

export function Review({ gameId, onBack, onPractice }: Props) {
  const s = useStore()
  const game = s.games.find((g) => g.id === gameId)
  const [progress, setProgress] = useState(0)
  // Al abrir una partida ya analizada, empezamos en tu primer error (si lo hay).
  const [cursor, setCursor] = useState(() =>
    Math.max(0, game?.analysis?.moves.findIndex((m) => m.color === game.color && (m.tag === 'blunder' || m.tag === 'mistake')) ?? 0),
  )
  const boardRef = useRef<HTMLDivElement>(null)
  /** En el móvil la lista queda debajo del tablero: al elegir un momento, subimos a verlo. */
  const goTo = (i: number) => {
    setCursor(i)
    const el = boardRef.current
    if (el && el.getBoundingClientRect().top < 0) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    }
  }
  const analysis = game?.analysis

  useEffect(() => {
    if (!game || game.analysis) return
    let alive = true
    const engine = new Engine()
    analyseGame(game.pgn, game.color, engine, (d, t) => alive && setProgress(d / t)).then((a: Analysis) => {
      engine.terminate()
      if (!alive) return
      update((st) => withAnalysis(st, gameId, a))
      const firstBad = a.moves.findIndex((m) => m.color === game.color && m.tag === 'blunder')
      setCursor(Math.max(0, firstBad))
    })
    return () => {
      alive = false
      engine.terminate()
    }
  }, [game, gameId])

  const keyMoments = useMemo(
    () => analysis?.moves.map((m, i) => ({ ...m, i })).filter((m) => m.color === game?.color && m.tag) ?? [],
    [analysis, game?.color],
  )

  if (!game) return <div className="page">No se encuentra la partida.</div>

  if (!analysis) {
    return (
      <div className="page narrow center">
        <p className="eyebrow">Analizando con Stockfish</p>
        <h1>{Math.round(progress * 100)} %</h1>
        <div className="bar">
          <span style={{ width: `${progress * 100}%` }} />
        </div>
        <p className="muted">Revisamos cada jugada para encontrar dónde se decidió la partida.</p>
      </div>
    )
  }

  if (!analysis.moves.length) {
    return (
      <div className="page narrow">
        <button className="btn ghost" onClick={onBack}>
          <ArrowLeft size={18} strokeWidth={1.5} /> Volver
        </button>
        <p className="muted">Esta partida no tiene jugadas que analizar.</p>
      </div>
    )
  }

  const move = analysis.moves[cursor]
  /** Tus errores de esta partida que están en el repaso: se pueden volver a jugar. */
  const practice = gameCardKeys(s.review, gameId).length
  const arrows = move
    ? [
        { startSquare: move.uci.slice(0, 2), endSquare: move.uci.slice(2, 4), color: move.tag ? 'rgba(228,107,93,.85)' : 'rgba(232,179,75,.85)' },
        ...(move.bestUci && move.bestUci !== move.uci && move.tag
          ? [{ startSquare: move.bestUci.slice(0, 2), endSquare: move.bestUci.slice(2, 4), color: 'rgba(127,194,138,.9)' }]
          : []),
      ]
    : []

  const worstPhase = (() => {
    const bad = keyMoments.filter((m) => m.tag !== 'inaccuracy')
    if (!bad.length) return null
    const byPhase: Record<string, number> = {}
    for (const m of bad) byPhase[phaseOf(m.fenBefore, m.ply)] = (byPhase[phaseOf(m.fenBefore, m.ply)] ?? 0) + 1
    return Object.entries(byPhase).sort((a, b) => b[1] - a[1])[0][0]
  })()

  return (
    <div className="review">
      <div className="review-head">
        <button className="btn ghost" onClick={onBack}>
          <ArrowLeft size={18} strokeWidth={1.5} /> Volver
        </button>
        <div className="review-stats">
          <div>
            <p className="eyebrow">Tu precisión</p>
            <p className="stat-big">{analysis.accuracy == null ? '—' : `${Math.round(analysis.accuracy)}%`}</p>
          </div>
          {(Object.keys(TAG_LABEL) as Tag[]).map((t) => (
            <div key={t}>
              <p className="eyebrow" style={{ color: TAG_COLOR[t] }}>
                {TAG_LABEL[t]}
              </p>
              <p className="stat-big">{analysis.counts[t]}</p>
            </div>
          ))}
        </div>
      </div>

      <EvalGraph analysis={analysis} userColor={game.color} cursor={cursor} onPick={setCursor} />

      <div className="review-body">
        <div className="play-board reveal" ref={boardRef}>
          <Board
            fen={move?.fenBefore ?? analysis.moves[0]?.fenBefore}
            orientation={game.color === 'w' ? 'white' : 'black'}
            arrows={arrows}
          />
          <div className="nav-row">
            <button className="icon-btn" aria-label="Jugada anterior" onClick={() => setCursor((c) => Math.max(0, c - 1))}>
              <ChevronLeft size={20} strokeWidth={1.5} />
            </button>
            <span className="nav-verdict">
              <span className="muted">
                {Math.ceil((cursor + 1) / 2)}
                {move?.color === 'b' ? '…' : '.'}
              </span>{' '}
              <strong>{move?.san && fig(move.san)}</strong>
              {move?.tag ? (
                <span className="tag" style={{ background: TAG_COLOR[move.tag] }}>
                  {TAG_LABEL[move.tag]}
                </span>
              ) : (
                <span className="muted"> · de {Math.ceil(analysis.moves.length / 2)}</span>
              )}
            </span>
            <button
              className="icon-btn"
              aria-label="Jugada siguiente"
              onClick={() => setCursor((c) => Math.min(analysis.moves.length - 1, c + 1))}
            >
              <ChevronRight size={20} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <aside className="card review-side">
          {move && (
            <div className="move-verdict">
              <p className="eyebrow">{move.color === game.color ? 'Tu jugada' : isBotGame(game) ? 'Jugada del bot' : 'Jugada del rival'}</p>
              <p className="verdict-line">
                <strong>{fig(move.san)}</strong>
                {move.tag ? (
                  <span className="tag" style={{ background: TAG_COLOR[move.tag] }}>
                    {TAG_LABEL[move.tag]} · −{Math.round(move.loss)}%
                  </span>
                ) : (
                  <span className="tag ok">Bien</span>
                )}
              </p>
              {move.tag && move.bestSan && (
                <p className="muted">
                  Lo mejor era <strong className="best">{fig(move.bestSan)}</strong> (flecha verde). Probabilidad de ganar después
                  de tu jugada: {Math.round(winPct((game.color === 'w' ? 1 : -1) * analysis.evals[cursor + 1]))}%.
                </p>
              )}
              {move.tag && move.color === game.color && (
                <Explain fenBefore={move.fenBefore} uci={move.uci} userColor={game.color} bestUci={move.bestUci} />
              )}
            </div>
          )}

          {worstPhase && (
            <p className="lesson">
              Tus errores se concentraron en <strong>{worstPhase}</strong>.{' '}
              {worstPhase === 'apertura'
                ? 'Desarrolla las piezas antes de atacar y no muevas la misma pieza dos veces.'
                : worstPhase === 'final'
                  ? 'Los finales básicos te darán muchos puntos: rey activo y peones pasados.'
                  : 'Antes de cada jugada, mira qué amenaza el rival y qué piezas tuyas quedan sin defender.'}
            </p>
          )}

          <p className="eyebrow">Momentos clave</p>
          {keyMoments.length ? (
            <ul className="moments">
              {keyMoments.map((m) => (
                <li key={m.i}>
                  <button className={m.i === cursor ? 'is-active' : ''} onClick={() => goTo(m.i)}>
                    <span className="tag-dot" style={{ background: TAG_COLOR[m.tag!] }} />
                    <span>
                      {Math.ceil(m.ply / 2)}. {fig(m.san)}
                    </span>
                    <span className="muted">{m.bestSan ? `mejor ${fig(m.bestSan)}` : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Ningún error claro. Partida muy limpia.</p>
          )}
          {practice > 0 && (
            <button className="btn primary" onClick={onPractice}>
              <RotateCcw size={18} strokeWidth={1.5} /> Practicar {practice === 1 ? 'tu error' : `tus ${practice} errores`}
            </button>
          )}
        </aside>
      </div>
    </div>
  )
}

function EvalGraph({
  analysis,
  userColor,
  cursor,
  onPick,
}: {
  analysis: Analysis
  userColor: 'w' | 'b'
  cursor: number
  onPick: (i: number) => void
}) {
  const W = 1000
  const H = 140
  const n = analysis.evals.length
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * W : 0)
  const y = (cp: number) => H - (winPct(cp) / 100) * H
  const line = analysis.evals.map((cp, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(cp).toFixed(1)}`).join(' ')
  return (
    <div className="eval-graph" aria-label="Gráfica de evaluación: arriba ventaja de blancas, abajo de negras">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <path d={`${line} L${W},${H} L0,${H} Z`} className="eval-area" />
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="eval-mid" />
        <line x1={x(cursor + 1)} x2={x(cursor + 1)} y1="0" y2={H} className="eval-cursor" />
        {analysis.moves.map((m, i) =>
          m.color === userColor && m.tag && m.tag !== 'inaccuracy' ? (
            <circle key={i} cx={x(i + 1)} cy={y(analysis.evals[i + 1])} r="6" fill={TAG_COLOR[m.tag]} />
          ) : null,
        )}
        {analysis.moves.map((_, i) => (
          <rect
            key={`h${i}`}
            x={x(i + 1) - W / n / 2}
            y="0"
            width={W / n}
            height={H}
            fill="transparent"
            onClick={() => onPick(i)}
            style={{ cursor: 'pointer' }}
          />
        ))}
      </svg>
    </div>
  )
}
