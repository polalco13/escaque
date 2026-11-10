import type { PuzzleAttempt } from './store'

// Temas de los puzzles de Lichess en castellano. Los que no son un motivo táctico
// (longitud, fase, ventaja) se ignoran al buscar tus puntos débiles.
export const THEME_NAMES: Record<string, string> = {
  fork: 'Horquilla',
  pin: 'Clavada',
  skewer: 'Ensartada',
  hangingPiece: 'Pieza colgada',
  trappedPiece: 'Pieza atrapada',
  discoveredAttack: 'Ataque a la descubierta',
  doubleCheck: 'Jaque doble',
  sacrifice: 'Sacrificio',
  deflection: 'Desviación',
  attraction: 'Atracción',
  clearance: 'Despeje',
  interference: 'Interferencia',
  intermezzo: 'Jugada intermedia',
  xRayAttack: 'Rayos X',
  capturingDefender: 'Eliminar al defensor',
  quietMove: 'Jugada tranquila',
  defensiveMove: 'Jugada defensiva',
  zugzwang: 'Zugzwang',
  promotion: 'Coronación',
  underPromotion: 'Subpromoción',
  advancedPawn: 'Peón avanzado',
  exposedKing: 'Rey expuesto',
  kingsideAttack: 'Ataque al flanco de rey',
  queensideAttack: 'Ataque al flanco de dama',
  backRankMate: 'Mate del pasillo',
  smotheredMate: 'Mate de la coz',
  mateIn1: 'Mate en 1',
  mateIn2: 'Mate en 2',
  mateIn3: 'Mate en 3',
  mateIn4: 'Mate en 4',
  mateIn5: 'Mate en 5',
  mate: 'Mate',
  pawnEndgame: 'Final de peones',
  rookEndgame: 'Final de torres',
  bishopEndgame: 'Final de alfiles',
  knightEndgame: 'Final de caballos',
  queenEndgame: 'Final de damas',
  queenRookEndgame: 'Final de dama y torre',
  endgame: 'Final',
  middlegame: 'Medio juego',
  opening: 'Apertura',
  castling: 'Enroque',
  enPassant: 'Captura al paso',
  equality: 'Igualar',
  advantage: 'Ventaja',
  crushing: 'Ventaja decisiva',
  attackingF2F7: 'Ataque a f2/f7',
}

const NOT_MOTIFS = new Set([
  'short', 'long', 'veryLong', 'oneMove', 'master', 'masterVsMaster', 'superGM', 'mate',
  'advantage', 'crushing', 'equality', 'middlegame', 'opening', 'endgame',
])

export const themeName = (t: string) => THEME_NAMES[t] ?? t

export const isMotif = (t: string) => !NOT_MOTIFS.has(t)

/** Temas que se pueden practicar sueltos: los que más partidas deciden a nivel principiante, primero. */
export const PRACTICE_THEMES = [
  'hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'mateIn1', 'mateIn2', 'backRankMate', 'deflection', 'promotion',
]

/** Tu acierto en cada motivo táctico (con al menos tres intentos), del que peor llevas al que mejor. */
export function themeStats(puzzles: PuzzleAttempt[]) {
  const map = new Map<string, { n: number; ok: number }>()
  for (const p of puzzles)
    for (const t of p.themes.filter(isMotif)) {
      const e = map.get(t) ?? { n: 0, ok: 0 }
      e.n++
      if (p.solved) e.ok++
      map.set(t, e)
    }
  return [...map.entries()]
    .filter(([, e]) => e.n >= 3)
    .map(([t, e]) => ({ t, n: e.n, pct: e.ok / e.n }))
    .sort((a, b) => a.pct - b.pct)
}
