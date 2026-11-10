import { useSyncExternalStore } from 'react'
import { combine, newRating, type Rating } from './rating'
import type { Analysis } from './analysis'
import { mainRating, type Account, type Platform, type Profile } from './platforms'
import type { Card } from './openings'
import { backfill, type Reviews } from './review'

export type PuzzleAttempt = { id: string; rating: number; solved: boolean; themes: string[]; ts: number }

export type GameRecord = {
  id: string
  ts: number
  color: 'w' | 'b'
  result: 'win' | 'loss' | 'draw'
  reason: string
  pgn: string
  analysis?: Analysis
  /** Sin valor en las partidas contra el bot guardadas antes de la fase 2. */
  source?: 'bot' | Platform
  // Partidas contra el bot
  /** Con pistas o avisos del entrenador: no cuenta para el Elo. */
  assisted?: boolean
  botLevel?: number
  botElo?: number
  ratingBefore?: number
  ratingAfter?: number
  // Partidas importadas de Lichess o Chess.com
  opponent?: string
  opponentRating?: number
  myRating?: number
  speed?: string
  url?: string
}

export type EndgameResult = { solved: boolean; best?: number; tries: number; last: number }

export type Friend = { id: string; name: string; account: Account; profile?: Profile; error?: string }

export type State = {
  puzzle: Rating
  game: Rating
  testDone: boolean
  testCount: number
  puzzles: PuzzleAttempt[]
  games: GameRecord[]
  history: { ts: number; r: number }[]
  /** Tus cuentas de Lichess y Chess.com (como mucho una de cada). */
  me: Profile[]
  friends: Friend[]
  /** Cambia al borrar el progreso, para que el borrado gane al sincronizar. */
  epoch: string
  epochAt: number
  /** Última vez que cambiaste tus cuentas o tus amigos (para fusionarlos bien entre dispositivos). */
  profileAt: number
  /** Repertorios de aperturas elegidos y cuándo se eligieron. */
  repertoire: string[]
  repertoireAt: number
  /** Tarjetas de repaso por línea de apertura. */
  cards: Record<string, Card>
  endgames: Record<string, EndgameResult>
  /** XP ganado cada día (clave AAAA-MM-DD, fecha local) y por dispositivo. */
  days: Record<string, Record<string, number>>
  /** Mejor puntuación en Puzzle Rush. */
  rushBest: number
  /** Lecciones de «Aprende» completadas (cuándo). */
  lessons: Record<string, number>
  /** Repaso de errores: puzzles fallados y errores de tus partidas, con repaso espaciado. */
  review: Reviews
}

export const TEST_LENGTH = 15
const KEY = 'ajedrez:v1'

const initial = (): State => ({
  puzzle: newRating(1000, 350),
  game: newRating(1000, 350),
  testDone: false,
  testCount: 0,
  puzzles: [],
  games: [],
  history: [],
  me: [],
  friends: [],
  epoch: '0',
  epochAt: 0,
  profileAt: 0,
  repertoire: [],
  repertoireAt: 0,
  cards: {},
  endgames: {},
  days: {},
  rushBest: 0,
  lessons: {},
  review: {},
})

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    // Lo que ya habías fallado antes de existir el repaso entra en él (no hace nada si ya está).
    if (raw) return backfill({ ...initial(), ...JSON.parse(raw) })
  } catch {
    /* sin almacenamiento: empezamos de cero */
  }
  return initial()
}

let state = load()
const subs = new Set<() => void>()

export const getState = () => state

export const isBotGame = (g: GameRecord) => !g.source || g.source === 'bot'
/** Partida contra el bot que cuenta para el Elo (sin ayudas). */
export const isRatedBotGame = (g: GameRecord) => isBotGame(g) && !g.assisted

/** Tu rating real de Lichess, si ya es fiable. Usa la misma escala Glicko-2 que Escaque. */
export function lichessRating(s: State): Rating | null {
  const p = s.me.find((x) => x.account.platform === 'lichess')
  const r = p && mainRating(p.ratings)
  return r && !r.provisional ? { r: r.rating, rd: r.rd, vol: 0.06 } : null
}

/**
 * Nivel estimado: combina puzzles, partidas contra el bot y tu Lichess,
 * pesando más el rating más fiable. Chess.com no entra: usa otra escala.
 */
export function estimate(s: State) {
  const parts: Rating[] = []
  if (s.testDone || s.puzzles.length >= TEST_LENGTH) parts.push(s.puzzle)
  if (s.games.some(isRatedBotGame)) parts.push(s.game)
  const li = lichessRating(s)
  if (li) parts.push(li)
  return combine(parts)
}

const localChange = new Set<() => void>()

/** Avisa cuando cambia el progreso en este dispositivo (no cuando llega de la nube). */
export function onLocalChange(f: () => void) {
  localChange.add(f)
  return () => localChange.delete(f)
}

function commit(next: State) {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* el progreso solo vive en memoria */
  }
  subs.forEach((f) => f())
}

export function update(fn: (s: State) => State) {
  const next = fn(state)
  const est = estimate(next)
  const last = next.history[next.history.length - 1]
  if (est && Math.round(est.r) !== last?.r)
    next.history = [...next.history, { ts: Date.now(), r: Math.round(est.r) }].slice(-1000)
  commit(next)
  localChange.forEach((f) => f())
}

/** Sustituye el estado por el que llega de la sincronización. */
export function replaceState(next: State) {
  commit(normalize(next))
}

/** Completa con valores por defecto un estado guardado por una versión anterior de la app. */
export const normalize = (s: Partial<State>): State => ({ ...initial(), ...s })

export function resetAll() {
  update(() => ({ ...initial(), epoch: crypto.randomUUID(), epochAt: Date.now() }))
}

const subscribe = (f: () => void) => {
  subs.add(f)
  return () => subs.delete(f)
}

export const useStore = () => useSyncExternalStore(subscribe, () => state)

export const isToday = (ts: number) => new Date(ts).toDateString() === new Date().toDateString()
