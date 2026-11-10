// Repaso de errores: los puzzles que fallas y los errores de tus partidas vuelven a salir
// con repaso espaciado (las mismas cajas que las aperturas) hasta que te salen solos.
import { winPct, type Analysis } from './analysis'
import { schedule, type Card } from './openings'
import type { GameRecord, State } from './store'

/** Posición de una partida tuya: lo que jugaste, lo mejor y la evaluación (cp, blancas) antes de mover. */
export type ReviewPos = { fen: string; best: string; played: string; cp: number }
/** Sin `pos` es un puzzle del banco (la clave lleva su id). */
export type ReviewCard = Card & { pos?: ReviewPos }
export type Reviews = Record<string, ReviewCard>

const DAY = 24 * 60 * 60 * 1000
/** Errores de una misma partida que pasan al repaso (los peores). */
const PER_GAME = 3
/** Cuántas tarjetas nuevas (aún sin repasar) tocan cada día, para no encontrarte una montaña. */
const PER_DAY = 8

export const puzzleKey = (id: string) => `p:${id}`
export const puzzleIdOf = (key: string) => (key.startsWith('p:') ? key.slice(2) : null)
const gamePrefix = (gameId: string) => `g:${gameId}:`

/** Tus errores y errores graves de una partida analizada, de peor a menos malo. */
export function gameMistakes(g: GameRecord): { key: string; pos: ReviewPos }[] {
  const a = g.analysis
  if (!a) return []
  return a.moves
    .map((m, i) => ({ m, cp: a.evals[i] }))
    .filter(({ m }) => m.color === g.color && (m.tag === 'mistake' || m.tag === 'blunder') && m.bestUci && m.bestUci !== m.uci)
    .sort((x, y) => y.m.loss - x.m.loss)
    .slice(0, PER_GAME)
    .map(({ m, cp }) => ({ key: `${gamePrefix(g.id)}${m.ply}`, pos: { fen: m.fenBefore, best: m.bestUci!, played: m.uci, cp } }))
}

/**
 * Tarjeta recién creada, aún sin repasar. Su fecha (`last`) es la del fallo o la partida de la que sale,
 * no la de ahora: así, al sincronizar, nunca pisa a la misma tarjeta ya repasada en otro dispositivo,
 * ni sobrevive a un borrado de progreso posterior.
 */
const fresh = (due: number, at: number): Card => ({ box: 0, due, reviews: 0, lapses: 1, last: at, added: at })

/** Cuándo toca una tarjeta nueva: detrás de las que aún esperan su primer repaso, a ocho por día. */
const dueAfter = (waiting: number, now: number) => now + Math.floor(waiting / PER_DAY) * DAY

const untouched = (review: Reviews) => Object.values(review).filter((c) => c.reviews === 0).length

/**
 * Guarda el análisis de una partida y pasa sus errores al repaso. Si ya hay muchas tarjetas esperando
 * (p. ej. al analizar de golpe 30 partidas importadas), las nuevas se reparten en los días siguientes;
 * desde la revisión de la partida se pueden practicar igualmente, toquen o no.
 */
export function withAnalysis(s: State, gameId: string, analysis: Analysis, now = Date.now()): State {
  const games = s.games.map((g) => (g.id === gameId ? { ...g, analysis } : g))
  const g = games.find((x) => x.id === gameId)
  const review = { ...s.review }
  let waiting = untouched(review)
  for (const { key, pos } of g ? gameMistakes(g) : [])
    if (!review[key]) review[key] = { ...fresh(dueAfter(waiting++, now), g!.ts), pos }
  return { ...s, games, review }
}

/** Resultado de un repaso (o de un puzzle recién fallado): mueve la tarjeta de caja y conserva su posición. */
export function grade(card: ReviewCard | undefined, ok: boolean, now: number): ReviewCard {
  const next: ReviewCard = schedule(card, ok, now)
  if (card?.pos) next.pos = card.pos
  return next
}

/** Las tarjetas que tocan ya, la más atrasada primero. */
export const dueReviews = (review: Reviews, now = Date.now()) =>
  Object.keys(review)
    .filter((k) => review[k].due <= now)
    .sort((a, b) => review[a].due - review[b].due)

/** Las tarjetas de una partida, en el orden de la partida. */
export const gameCardKeys = (review: Reviews, gameId: string) =>
  Object.keys(review)
    .filter((k) => k.startsWith(gamePrefix(gameId)))
    .sort((a, b) => Number(a.slice(a.lastIndexOf(':') + 1)) - Number(b.slice(b.lastIndexOf(':') + 1)))

/** ¿Vale tu jugada aunque no sea la del motor? Sí, si pierde menos de 5 puntos de probabilidad de ganar. */
export function goodEnough(cpBefore: number, cpAfter: number, color: 'w' | 'b') {
  const pov = color === 'w' ? 1 : -1
  return winPct(pov * cpBefore) - winPct(pov * cpAfter) < 5
}

/**
 * Al estrenar el repaso: entran los puzzles cuyo último intento fue un fallo y los errores de las
 * partidas ya analizadas. Escalonados (lo más reciente primero) para no encontrarte una montaña.
 * Devuelve el mismo estado si no hay nada que añadir.
 */
export function backfill(s: State, now = Date.now()): State {
  const add: { key: string; ts: number; pos?: ReviewPos }[] = []
  const last = new Map<string, { solved: boolean; ts: number }>()
  for (const p of s.puzzles) if ((last.get(p.id)?.ts ?? -Infinity) <= p.ts) last.set(p.id, p)
  for (const [id, p] of last) if (!p.solved && !s.review[puzzleKey(id)]) add.push({ key: puzzleKey(id), ts: p.ts })
  for (const g of s.games)
    for (const { key, pos } of gameMistakes(g)) if (!s.review[key]) add.push({ key, ts: g.ts, pos })
  if (!add.length) return s
  const review = { ...s.review }
  const waiting = untouched(review)
  add
    .sort((a, b) => b.ts - a.ts)
    .forEach(({ key, ts, pos }, i) => {
      review[key] = { ...fresh(dueAfter(waiting + i, now), ts), ...(pos ? { pos } : {}) }
    })
  return { ...s, review }
}
