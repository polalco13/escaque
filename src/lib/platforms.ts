// Datos públicos de Lichess y Chess.com (sin claves: las dos APIs permiten CORS).
import type { GameRecord } from './store'

export type Platform = 'lichess' | 'chesscom'
export type Speed = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily'
export type Account = { platform: Platform; username: string }
export type PlatformRating = { speed: Speed; rating: number; rd: number; games: number; provisional: boolean }
export type Profile = { account: Account; ratings: PlatformRating[]; fetchedAt: number }

export const PLATFORM_NAME: Record<Platform, string> = { lichess: 'Lichess', chesscom: 'Chess.com' }

export const SPEED_NAME: Record<Speed, string> = {
  bullet: 'bala',
  blitz: 'blitz',
  rapid: 'rápidas',
  classical: 'clásicas',
  daily: 'por correspondencia',
}

// Las APIs devuelven JSON sin tipar; lo leemos con cuidado campo a campo.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any

const LICHESS_PERFS: Record<string, Speed> = {
  bullet: 'bullet',
  blitz: 'blitz',
  rapid: 'rapid',
  classical: 'classical',
  correspondence: 'daily',
}

export function parseLichessUser(j: Json): PlatformRating[] {
  return Object.entries(LICHESS_PERFS).flatMap(([key, speed]) => {
    const p = j?.perfs?.[key]
    if (!p || !p.games) return []
    return [{ speed, rating: p.rating, rd: p.rd ?? 350, games: p.games, provisional: !!p.prov }]
  })
}

const CHESSCOM_PERFS: Record<string, Speed> = {
  chess_bullet: 'bullet',
  chess_blitz: 'blitz',
  chess_rapid: 'rapid',
  chess_daily: 'daily',
}

export function parseChesscomStats(j: Json): PlatformRating[] {
  return Object.entries(CHESSCOM_PERFS).flatMap(([key, speed]) => {
    const p = j?.[key]
    if (!p?.last) return []
    const r = p.record ?? {}
    const games = (r.win ?? 0) + (r.loss ?? 0) + (r.draw ?? 0)
    const rd = p.last.rd ?? 350
    // Chess.com no marca los ratings provisionales; usamos el mismo umbral que Lichess (RD > 110).
    return [{ speed, rating: p.last.rating, rd, games, provisional: rd > 110 }]
  })
}

/** El modo que más juega esa persona; la bala solo si no juega otra cosa. */
export function mainRating(rs: PlatformRating[]): PlatformRating | null {
  const slow = rs.filter((r) => r.speed !== 'bullet')
  const pool = slow.length ? slow : rs
  return pool.reduce<PlatformRating | null>((best, r) => (!best || r.games > best.games ? r : best), null)
}

const LICHESS_SKIP = new Set(['created', 'started', 'aborted', 'noStart', 'unknownFinish'])
const LICHESS_REASON: Record<string, string> = {
  mate: 'Jaque mate',
  resign: 'Abandono',
  outoftime: 'Sin tiempo',
  timeout: 'Abandonó la partida',
  stalemate: 'Rey ahogado',
  draw: 'Tablas',
  cheat: 'Juego sucio',
}

export function parseLichessGame(g: Json, username: string): GameRecord | null {
  if (g?.variant !== 'standard' || !g.pgn || LICHESS_SKIP.has(g.status)) return null
  const me = username.toLowerCase()
  const { white, black } = g.players ?? {}
  const color = white?.user?.id === me ? 'w' : black?.user?.id === me ? 'b' : null
  if (!color) return null
  const mine = color === 'w' ? white : black
  const opp = color === 'w' ? black : white
  const result = !g.winner ? 'draw' : (g.winner === 'white') === (color === 'w') ? 'win' : 'loss'
  return {
    id: `lichess:${g.id}`,
    ts: g.createdAt,
    color,
    result,
    reason: LICHESS_REASON[g.status] ?? 'Fin',
    pgn: g.pgn,
    source: 'lichess',
    opponent: opp?.user?.name ?? (opp?.aiLevel ? `Stockfish nivel ${opp.aiLevel}` : 'Anónimo'),
    opponentRating: opp?.rating,
    myRating: mine?.rating,
    speed: g.speed,
    url: `https://lichess.org/${g.id}`,
  }
}

const CHESSCOM_DRAWS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'])
const CHESSCOM_REASON: Record<string, string> = {
  checkmated: 'Jaque mate',
  resigned: 'Abandono',
  timeout: 'Sin tiempo',
  abandoned: 'Abandonó la partida',
  agreed: 'Tablas de mutuo acuerdo',
  repetition: 'Triple repetición',
  stalemate: 'Rey ahogado',
  insufficient: 'Material insuficiente',
  '50move': 'Regla de los 50 movimientos',
  timevsinsufficient: 'Tablas por tiempo',
}

export function parseChesscomGame(g: Json, username: string): GameRecord | null {
  if (g?.rules !== 'chess' || !g.pgn) return null
  const me = username.toLowerCase()
  const color = g.white?.username?.toLowerCase() === me ? 'w' : g.black?.username?.toLowerCase() === me ? 'b' : null
  if (!color) return null
  const mine = color === 'w' ? g.white : g.black
  const opp = color === 'w' ? g.black : g.white
  const result = mine.result === 'win' ? 'win' : CHESSCOM_DRAWS.has(mine.result) ? 'draw' : 'loss'
  const why = result === 'win' ? opp.result : mine.result
  return {
    id: `chesscom:${g.uuid ?? g.url}`,
    ts: g.end_time * 1000,
    color,
    result,
    reason: CHESSCOM_REASON[why] ?? 'Fin',
    pgn: g.pgn,
    source: 'chesscom',
    opponent: opp.username,
    opponentRating: opp.rating,
    myRating: mine.rating,
    speed: g.time_class,
    url: g.url,
  }
}

export type Comparison = {
  friend: PlatformRating
  mine: number
  /** true si comparamos en la misma plataforma y el mismo modo de juego. */
  exact: boolean
  /** Lo que te falta (positivo) o lo que le sacas (negativo). */
  gap: number
  /** Puntuación esperada según la fórmula Elo: la parte de los puntos que te llevarías. */
  scoreChance: number
  basis: string
}

export function compareWith(friend: Profile, mine: Profile[], estimate: number | null): Comparison | null {
  const fr = mainRating(friend.ratings)
  if (!fr) return null
  const same = mine.find((p) => p.account.platform === friend.account.platform)
  const sameSpeed = same?.ratings.find((r) => r.speed === fr.speed)
  const sameMain = same && mainRating(same.ratings)
  const platform = PLATFORM_NAME[friend.account.platform]
  let my: number
  let exact = false
  let basis: string
  if (sameSpeed) {
    my = sameSpeed.rating
    exact = true
    basis = `tu ${platform} en ${SPEED_NAME[fr.speed]}`
  } else if (sameMain) {
    my = sameMain.rating
    basis = `tu ${platform} en ${SPEED_NAME[sameMain.speed]}`
  } else if (estimate !== null) {
    my = Math.round(estimate)
    basis = 'tu Elo estimado'
  } else return null
  const gap = fr.rating - my
  return { friend: fr, mine: my, exact, gap, scoreChance: 1 / (1 + 10 ** (gap / 400)), basis }
}

export function headToHead(games: GameRecord[], account: Account) {
  const u = account.username.toLowerCase()
  const r = { win: 0, draw: 0, loss: 0 }
  for (const g of games) if (g.source === account.platform && g.opponent?.toLowerCase() === u) r[g.result]++
  return r
}

export class NotFound extends Error {}

async function getJson(url: string): Promise<Json> {
  const r = await fetch(url)
  if (r.status === 404) throw new NotFound(url)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}

export async function fetchProfile(a: Account): Promise<Profile> {
  const u = encodeURIComponent(a.username.trim())
  const ratings =
    a.platform === 'lichess'
      ? parseLichessUser(await getJson(`https://lichess.org/api/user/${u}`))
      : parseChesscomStats(await getJson(`https://api.chess.com/pub/player/${u.toLowerCase()}/stats`))
  return { account: a, ratings, fetchedAt: Date.now() }
}

/** Tus últimas partidas, de la más reciente a la más antigua. */
export async function fetchGames(a: Account, max = 30): Promise<GameRecord[]> {
  const u = encodeURIComponent(a.username.trim())
  if (a.platform === 'lichess') {
    const r = await fetch(
      `https://lichess.org/api/games/user/${u}?max=${max}&pgnInJson=true&perfType=bullet,blitz,rapid,classical,correspondence`,
      { headers: { Accept: 'application/x-ndjson' } },
    )
    if (r.status === 404) throw new NotFound(u)
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const lines = (await r.text()).split('\n').filter(Boolean)
    // Lichess a veces devuelve más partidas de las pedidas: recortamos aquí.
    return lines.flatMap((l) => parseLichessGame(JSON.parse(l), a.username) ?? []).slice(0, max)
  }
  const { archives } = await getJson(`https://api.chess.com/pub/player/${u.toLowerCase()}/games/archives`)
  const out: GameRecord[] = []
  // Los archivos son mensuales; vamos del más reciente hacia atrás hasta tener bastantes.
  for (const url of [...(archives as string[])].reverse().slice(0, 3)) {
    const { games } = await getJson(url)
    for (const g of [...(games as Json[])].reverse()) {
      const p = parseChesscomGame(g, a.username)
      if (p) out.push(p)
      if (out.length >= max) return out
    }
  }
  return out
}
