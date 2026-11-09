import { Chess } from 'chess.js'
import { MATE_SCORE, type Engine } from './engine'
import type { GameRecord } from './store'

export type Tag = 'inaccuracy' | 'mistake' | 'blunder'

export type MoveEval = {
  ply: number
  san: string
  uci: string
  color: 'w' | 'b'
  fenBefore: string
  bestUci: string | null
  bestSan: string | null
  /** Caída de probabilidad de ganar (puntos de 0 a 100) para quien movió. */
  loss: number
  tag?: Tag
}

export type Analysis = {
  /** Evaluación (cp, punto de vista blancas) de cada posición, de la inicial a la final. */
  evals: number[]
  moves: MoveEval[]
  /** null si no hiciste ninguna jugada (por ejemplo, te rendiste al empezar). */
  accuracy: number | null
  counts: Record<Tag, number>
}

export const TAG_LABEL: Record<Tag, string> = {
  inaccuracy: 'Imprecisión',
  mistake: 'Error',
  blunder: 'Error grave',
}

// Fórmulas públicas de Lichess (lila: WinPercent y AccuracyPercent).
export const winPct = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)

export const moveAccuracy = (loss: number) =>
  Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669))

export function classify(loss: number): Tag | undefined {
  if (loss >= 15) return 'blunder'
  if (loss >= 10) return 'mistake'
  if (loss >= 5) return 'inaccuracy'
  return undefined
}

export function uciToSan(fen: string, uci: string | null) {
  if (!uci) return null
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
  } catch {
    return null
  }
}

export async function analyseGame(
  pgn: string,
  userColor: 'w' | 'b',
  engine: Engine,
  onProgress: (done: number, total: number) => void,
): Promise<Analysis> {
  const game = new Chess()
  game.loadPgn(pgn)
  const history = game.history({ verbose: true })
  const fens = [history[0]?.before ?? game.fen(), ...history.map((m) => m.after)]

  const evals: number[] = []
  const bests: (string | null)[] = []
  for (let i = 0; i < fens.length; i++) {
    const pos = new Chess(fens[i])
    if (pos.isCheckmate()) {
      evals.push(pos.turn() === 'w' ? -MATE_SCORE : MATE_SCORE)
      bests.push(null)
    } else if (pos.isGameOver()) {
      evals.push(0)
      bests.push(null)
    } else {
      const r = await engine.search(fens[i], 'depth 12')
      evals.push(r.cp)
      bests.push(r.best)
    }
    onProgress(i + 1, fens.length)
  }

  const counts: Record<Tag, number> = { inaccuracy: 0, mistake: 0, blunder: 0 }
  const accs: number[] = []
  const moves: MoveEval[] = history.map((m, i) => {
    const pov = m.color === 'w' ? 1 : -1
    const uci = m.from + m.to + (m.promotion ?? '')
    const raw = winPct(pov * evals[i]) - winPct(pov * evals[i + 1])
    const loss = uci === bests[i] ? 0 : Math.max(0, raw)
    const tag = classify(loss)
    if (m.color === userColor) {
      accs.push(moveAccuracy(loss))
      if (tag) counts[tag]++
    }
    return {
      ply: i + 1,
      san: m.san,
      uci,
      color: m.color,
      fenBefore: fens[i],
      bestUci: bests[i],
      bestSan: uciToSan(fens[i], bests[i]),
      loss,
      tag,
    }
  })
  const accuracy = accs.length ? accs.reduce((s, x) => s + x, 0) / accs.length : null
  return { evals, moves, accuracy, counts }
}

/** En qué fase de la partida ocurrió una jugada. */
export function phaseOf(fen: string, ply: number): 'apertura' | 'medio juego' | 'final' {
  const pieces = fen.split(' ')[0].replace(/[^nbrqNBRQ]/g, '').length
  if (pieces <= 6) return 'final'
  if (ply <= 20) return 'apertura'
  return 'medio juego'
}

export type Phase = ReturnType<typeof phaseOf>
export const PHASES: Phase[] = ['apertura', 'medio juego', 'final']

/** Errores y errores graves tuyos por cada 10 jugadas en cada fase, sumando todas las partidas analizadas. */
export function phaseErrors(games: GameRecord[]) {
  const out = Object.fromEntries(PHASES.map((p) => [p, { moves: 0, errors: 0, per10: 0 }])) as Record<
    Phase,
    { moves: number; errors: number; per10: number }
  >
  for (const g of games)
    for (const m of g.analysis?.moves ?? []) {
      if (m.color !== g.color) continue
      const e = out[phaseOf(m.fenBefore, m.ply)]
      e.moves++
      if (m.tag === 'mistake' || m.tag === 'blunder') e.errors++
    }
  for (const e of Object.values(out)) e.per10 = e.moves ? Math.round((e.errors / e.moves) * 100) / 10 : 0
  return out
}
