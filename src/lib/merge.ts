import { dayKey } from './xp'
import { isRatedBotGame, normalize, type EndgameResult, type GameRecord, type State } from './store'

/** Une dos diccionarios quedándose, en cada clave, con lo más reciente (`last`). */
function newestByKey<T extends { last: number }>(a: Record<string, T>, b: Record<string, T>) {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) if (!out[k] || v.last >= out[k].last) out[k] = v
  return out
}

/** En los finales, superado no se pierde nunca y el récord es el mejor de los dos. */
function mergeEndgames(a: Record<string, EndgameResult>, b: Record<string, EndgameResult>) {
  const out = { ...a }
  for (const [k, y] of Object.entries(b)) {
    const x = out[k]
    if (!x) {
      out[k] = y
      continue
    }
    const bests = [x.best, y.best].filter((v): v is number => typeof v === 'number')
    out[k] = {
      solved: x.solved || y.solved,
      best: bests.length ? Math.min(...bests) : undefined,
      tries: Math.max(x.tries, y.tries),
      last: Math.max(x.last, y.last),
    }
  }
  return out
}

/** XP por día y dispositivo: cada dispositivo solo suma, así que nos quedamos con el máximo de cada uno. */
function mergeDays(a: State['days'], b: State['days']) {
  const out: State['days'] = {}
  for (const [day, devs] of [...Object.entries(a), ...Object.entries(b)]) {
    const cur = out[day] ?? {}
    // Formato antiguo (un número): lo tratamos como un dispositivo «antiguo».
    const entries = typeof devs === 'number' ? [['antiguo', devs] as const] : Object.entries(devs)
    for (const [dev, n] of entries) cur[dev] = Math.max(cur[dev] ?? 0, n)
    out[day] = cur
  }
  return out
}

function union<T>(a: T[], b: T[], key: (t: T) => string, pick: (x: T, y: T) => T = (x) => x) {
  const out = new Map<string, T>()
  for (const t of [...a, ...b]) {
    const k = key(t)
    const prev = out.get(k)
    out.set(k, prev ? pick(prev, t) : t)
  }
  return [...out.values()]
}

/**
 * ¿Lo guardó una versión anterior de la app? (le falta algún campo que aquí sí existe).
 * Sustituir lo local por un estado así borraría lo nuevo: hay que fusionar.
 */
export const isOlderState = (local: object, remote: object) => Object.keys(local).some((k) => !(k in remote))

const lastActivity = (s: State) =>
  Math.max(
    0,
    ...s.puzzles.map((p) => p.ts),
    ...s.games.filter(isRatedBotGame).map((g) => g.ts),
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
export function mergeStates(localIn: State, remoteIn: State, opts: { join?: boolean } = {}): State {
  // La nube puede tener un estado guardado por una versión anterior, sin los campos nuevos.
  const local = normalize(localIn)
  const remote = normalize(remoteIn)
  let a = local
  let b = remote
  if (!opts.join && local.epoch !== remote.epoch) {
    const winner = local.epochAt > remote.epochAt ? local : remote
    const loser = winner === local ? remote : local
    const after = <T extends { ts: number }>(xs: T[]) => xs.filter((x) => x.ts > winner.epochAt)
    a = winner
    const afterRec = <T extends { last: number }>(r: Record<string, T>) =>
      Object.fromEntries(Object.entries(r).filter(([, v]) => v.last > winner.epochAt))
    b = {
      ...winner,
      games: after(loser.games),
      puzzles: after(loser.puzzles),
      history: after(loser.history),
      cards: afterRec(loser.cards),
      endgames: afterRec(loser.endgames),
      review: afterRec(loser.review),
      // XP y lecciones del otro dispositivo desde el día del borrado (las de antes se borraron).
      days: Object.fromEntries(Object.entries(loser.days).filter(([k]) => k >= dayKey(winner.epochAt))),
      lessons: Object.fromEntries(Object.entries(loser.lessons).filter(([, ts]) => ts > winner.epochAt)),
      rushBest: 0,
    }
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
    repertoire: (a.repertoireAt > b.repertoireAt ? a : b).repertoire,
    repertoireAt: Math.max(a.repertoireAt, b.repertoireAt),
    cards: newestByKey(a.cards, b.cards),
    endgames: mergeEndgames(a.endgames, b.endgames),
    review: newestByKey(a.review, b.review),
    days: mergeDays(a.days, b.days),
    rushBest: Math.max(a.rushBest, b.rushBest),
    lessons: { ...b.lessons, ...a.lessons },
    testDone: a.testDone || b.testDone,
    testCount: Math.max(a.testCount, b.testCount),
    games: union(a.games, b.games, (g) => g.id, keepAnalysed).sort((x, y) => x.ts - y.ts),
    puzzles: union(a.puzzles, b.puzzles, (p) => `${p.id}:${p.ts}`).sort((x, y) => x.ts - y.ts),
    history: union(a.history, b.history, (h) => `${h.ts}:${h.r}`)
      .sort((x, y) => x.ts - y.ts)
      .slice(-1000),
  }
}
