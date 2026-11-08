import { useSyncExternalStore } from 'react'
import { combine, newRating, type Rating } from './rating'
import type { Analysis } from './analysis'

export type PuzzleAttempt = { id: string; rating: number; solved: boolean; themes: string[]; ts: number }

export type GameRecord = {
  id: string
  ts: number
  color: 'w' | 'b'
  botLevel: number
  botElo: number
  result: 'win' | 'loss' | 'draw'
  reason: string
  pgn: string
  ratingBefore: number
  ratingAfter: number
  analysis?: Analysis
}

export type State = {
  puzzle: Rating
  game: Rating
  testDone: boolean
  testCount: number
  puzzles: PuzzleAttempt[]
  games: GameRecord[]
  history: { ts: number; r: number }[]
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
})

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...initial(), ...JSON.parse(raw) }
  } catch {
    /* sin almacenamiento: empezamos de cero */
  }
  return initial()
}

let state = load()
const subs = new Set<() => void>()

export const getState = () => state

/** Nivel estimado: combina puzzles y partidas, pesando más el rating más fiable. */
export function estimate(s: State) {
  const parts: Rating[] = []
  if (s.testDone || s.puzzles.length >= TEST_LENGTH) parts.push(s.puzzle)
  if (s.games.length) parts.push(s.game)
  return combine(parts)
}

export function update(fn: (s: State) => State) {
  const next = fn(state)
  const est = estimate(next)
  const last = next.history[next.history.length - 1]
  if (est && Math.round(est.r) !== last?.r)
    next.history = [...next.history, { ts: Date.now(), r: Math.round(est.r) }].slice(-1000)
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* el progreso solo vive en memoria */
  }
  subs.forEach((f) => f())
}

export function resetAll() {
  update(() => initial())
}

const subscribe = (f: () => void) => {
  subs.add(f)
  return () => subs.delete(f)
}

export const useStore = () => useSyncExternalStore(subscribe, () => state)

export const isToday = (ts: number) => new Date(ts).toDateString() === new Date().toDateString()
