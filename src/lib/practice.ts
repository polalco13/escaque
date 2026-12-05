// El rival de «Practicar»: juega como una persona de un Elo dado. Sigue el libro casi siempre al principio,
// a veces se sale (más cuanto más bajo es el nivel) y, fuera del libro, elige entre las mejores jugadas de
// Stockfish con más o menos tino. Así cada partida es distinta y se parece a lo que te juegan de verdad.
import { Chess } from 'chess.js'
import { uciToSan, winPct } from './analysis'
import { MATE_SCORE, type Candidate, type Engine } from './engine'
import { verdictOf, type Verdict } from './insights'
import { opponentChoices, type TreeNode } from './tree'

export type Level = {
  elo: number
  /** Probabilidad de salirse del libro cuando ya se ha llegado a la apertura. */
  deviate: number
  /** Cuánto se aleja de la mejor jugada: pérdida de probabilidad de ganar (en puntos) que reparte el azar. */
  temp: number
  /** Probabilidad de jugar una jugada cualquiera, como un despiste. */
  blunder: number
  /** Peso de los errores conocidos del libro: a menos Elo, más caen en las trampas. */
  trapWeight: number
}

export const LEVELS: Level[] = [
  { elo: 800, deviate: 0.35, temp: 14, blunder: 0.08, trapWeight: 4 },
  { elo: 1200, deviate: 0.22, temp: 7, blunder: 0.03, trapWeight: 2 },
  { elo: 1600, deviate: 0.12, temp: 3, blunder: 0, trapWeight: 0.7 },
]

/** El nivel más cercano a tu Elo estimado (sin estimación, el de 800). */
export function levelFor(r: number | undefined): Level {
  const target = r ?? 800
  return LEVELS.reduce((best, l) => (Math.abs(l.elo - target) < Math.abs(best.elo - target) ? l : best))
}

/** A partir de esta jugada (medias jugadas) se termina en cuanto el libro no da para más. */
export const PRACTICE_PLIES = 20
/** Tope, aunque el libro siga. */
export const MAX_PLIES = 30

function pickWeighted<T>(items: T[], weight: (t: T) => number, rand: () => number): T | null {
  if (!items.length) return null
  let r = rand() * items.reduce((n, t) => n + weight(t), 0)
  for (const t of items) {
    r -= weight(t)
    if (r < 0) return t
  }
  return items[items.length - 1]
}

/** Una jugada del libro para el rival: las líneas más estudiadas pesan más; las trampas, según el nivel. */
export function pickBook(node: TreeNode, level: Level, rand: () => number = Math.random): TreeNode | null {
  return pickWeighted(opponentChoices(node), (c) => (c.mark === '?' ? level.trapWeight : 2 + c.lines.length), rand)
}

/** ¿Se sale ahora el rival del libro? Nunca antes de llegar a la apertura que se practica. */
export function deviates(ply: number, startPlies: number, level: Level, rand: () => number = Math.random) {
  return ply >= startPlies && rand() < level.deviate
}

/**
 * Elige como una persona de ese nivel entre las mejores jugadas del motor: cuanto peor es una jugada, menos
 * probable, y a más nivel, menos se aleja de la mejor. `legal` sirve para los despistes.
 */
export function pickHuman(
  cands: Candidate[],
  mover: 'w' | 'b',
  level: Level,
  legal: string[] = [],
  rand: () => number = Math.random,
): string | null {
  if (legal.length && rand() < level.blunder) return legal[Math.floor(rand() * legal.length)]
  if (!cands.length) return legal[0] ?? null
  const pov = mover === 'w' ? 1 : -1
  const best = Math.max(...cands.map((c) => winPct(pov * c.cp)))
  const pick = pickWeighted(cands, (c) => Math.exp(-(best - winPct(pov * c.cp)) / level.temp), rand)
  return pick?.uci ?? null
}

// ——— Juzgar una jugada con Stockfish ———

export type MoveEval = { verdict: Verdict; best: string | null; bestUci: string | null }

/**
 * Lo que pierde una jugada según Stockfish: la mejor de la posición frente a la evaluación después de la tuya.
 * Devuelve null si `stale` dice que ya no hace falta (las búsquedas en cola se saltan).
 */
export async function evaluateMove(
  e: Engine,
  fenBefore: string,
  uci: string,
  mover: 'w' | 'b',
  stale: () => boolean = () => false,
): Promise<MoveEval | null> {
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
}
