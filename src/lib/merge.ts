import { isBotGame, type GameRecord, type State } from './store'

function union<T>(a: T[], b: T[], key: (t: T) => string, pick: (x: T, y: T) => T = (x) => x) {
  const out = new Map<string, T>()
  for (const t of [...a, ...b]) {
    const k = key(t)
    const prev = out.get(k)
    out.set(k, prev ? pick(prev, t) : t)
  }
  return [...out.values()]
}

const lastActivity = (s: State) =>
  Math.max(
    0,
    ...s.puzzles.map((p) => p.ts),
    ...s.games.filter(isBotGame).map((g) => g.ts),
    ...s.history.map((h) => h.ts),
  )

const keepAnalysed = (x: GameRecord, y: GameRecord) => (x.analysis ? x : y.analysis ? y : x)

/**
 * Junta el progreso de dos dispositivos.
 * - Si uno ha borrado su progreso (otra «época»), gana el borrado más reciente, pero se conserva
 *   lo que el otro jugó después de ese borrado. Al conectar un dispositivo a un código (`join`),
 *   las épocas se ignoran: se une todo y se adopta la de la nube.
 * - Partidas, puzzles e historial se unen sin duplicar.
 * - Ratings: del dispositivo con la actividad más reciente (en empate, la nube).
 * - Cuentas y amigos: del lado que los cambió por última vez (`profileAt`; en empate, la nube).
 */
export function mergeStates(local: State, remote: State, opts: { join?: boolean } = {}): State {
  let a = local
  let b = remote
  if (!opts.join && local.epoch !== remote.epoch) {
    const winner = local.epochAt > remote.epochAt ? local : remote
    const loser = winner === local ? remote : local
    const after = <T extends { ts: number }>(xs: T[]) => xs.filter((x) => x.ts > winner.epochAt)
    a = winner
    b = { ...winner, games: after(loser.games), puzzles: after(loser.puzzles), history: after(loser.history) }
  }
  const epochSide = opts.join ? remote : a
  const newer = lastActivity(a) > lastActivity(b) ? a : b
  const profiles = a.profileAt > b.profileAt ? a : b
  return {
    ...newer,
    epoch: epochSide.epoch,
    epochAt: epochSide.epochAt,
    me: profiles.me,
    friends: profiles.friends,
    profileAt: profiles.profileAt,
    testDone: a.testDone || b.testDone,
    testCount: Math.max(a.testCount, b.testCount),
    games: union(a.games, b.games, (g) => g.id, keepAnalysed).sort((x, y) => x.ts - y.ts),
    puzzles: union(a.puzzles, b.puzzles, (p) => `${p.id}:${p.ts}`).sort((x, y) => x.ts - y.ts),
    history: union(a.history, b.history, (h) => `${h.ts}:${h.r}`)
      .sort((x, y) => x.ts - y.ts)
      .slice(-1000),
  }
}
