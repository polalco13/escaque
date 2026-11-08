export type Tier = { min: number; name: string; focus: string }

export const TIERS: Tier[] = [
  { min: 0, name: 'Principiante', focus: 'No dejar piezas sin defender y ver los mates en 1.' },
  { min: 800, name: 'Novato', focus: 'Táctica básica: horquillas, clavadas y piezas colgadas.' },
  { min: 1100, name: 'Aficionado', focus: 'Calcular dos o tres jugadas y abrir bien la partida.' },
  { min: 1400, name: 'Jugador de club', focus: 'Planes en el medio juego y finales de torres.' },
  { min: 1700, name: 'Avanzado', focus: 'Estructuras de peones y cálculo profundo.' },
  { min: 2000, name: 'Experto', focus: 'Preparación de aperturas y finales técnicos.' },
  { min: 2300, name: 'Maestro', focus: 'Seguir subiendo.' },
]

export function tierOf(r: number) {
  let i = 0
  while (i + 1 < TIERS.length && r >= TIERS[i + 1].min) i++
  const tier = TIERS[i]
  const next = TIERS[i + 1] ?? null
  const progress = next ? Math.min(1, Math.max(0, (r - tier.min) / (next.min - tier.min))) : 1
  return { tier, next, progress }
}

/** Seguridad del rating según su desviación (RD). */
export function confidence(rd: number) {
  if (rd < 90) return 'alta'
  if (rd < 180) return 'media'
  return 'baja'
}

export type Bot = {
  level: number
  elo: number
  /** Skill Level de Stockfish (0–20) para los niveles bajos. */
  skill?: number
  depth?: number
  /** Probabilidad de jugar una jugada al azar (para imitar errores de principiante). */
  random?: number
  /** Fuerza limitada por Elo de Stockfish (mínimo 1320). */
  uciElo?: number
}

// El Elo de cada bot es aproximado: Stockfish no imita a un humano de forma exacta.
export const BOTS: Bot[] = [
  { level: 1, elo: 400, skill: 0, depth: 1, random: 0.5 },
  { level: 2, elo: 600, skill: 0, depth: 1, random: 0.25 },
  { level: 3, elo: 800, skill: 0, depth: 2, random: 0.1 },
  { level: 4, elo: 1000, skill: 3, depth: 4 },
  { level: 5, elo: 1200, skill: 6, depth: 6 },
  { level: 6, elo: 1400, uciElo: 1400 },
  { level: 7, elo: 1600, uciElo: 1600 },
  { level: 8, elo: 1800, uciElo: 1800 },
  { level: 9, elo: 2000, uciElo: 2000 },
  { level: 10, elo: 2300, uciElo: 2300 },
]

/** El bot que toca: un poco por encima de tu nivel, para que cueste pero se pueda ganar. */
export function suggestedBot(r: number | undefined): Bot {
  const target = (r ?? 600) + 100
  return BOTS.reduce((best, b) => (Math.abs(b.elo - target) < Math.abs(best.elo - target) ? b : best))
}
