// La sesión de hoy: los pasos del día en orden, cuáles están hechos y cuál toca ahora.
import type { View } from '../App'
import { suggestedBot } from './levels'
import { todayQueue } from './openings'
import { dueReviews } from './review'
import { isBotGame, type State } from './store'

export const DAILY_PUZZLES = 10

export type Step = {
  id: 'review' | 'puzzles' | 'openings' | 'game' | 'analyse'
  label: string
  /** Detalle corto a la derecha (p. ej. «6/10»). */
  meta: string
  done: boolean
  view: View
  /** Lo que falta, para el botón («Seguir · 4 puzzles más»). */
  left?: number
  /** No cuenta para completar la sesión ni es «lo siguiente» (p. ej. elegir repertorio). */
  optional?: boolean
}

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString()

export function todaySession(s: State, rating: number | undefined, now = Date.now()) {
  const steps: Step[] = []

  // 1. Lo que ya fallaste: es donde más se aprende.
  if (Object.keys(s.review).length) {
    const due = dueReviews(s.review, now).length
    steps.push({
      id: 'review',
      label: 'Repasar tus errores',
      meta: due ? `${due} por repasar` : 'al día',
      done: due === 0,
      view: { name: 'puzzles', mode: 'review' },
      left: due,
    })
  }

  // 2. Táctica: lo que más rápido sube el Elo al principio.
  const puzzlesToday = s.puzzles.filter((p) => sameDay(p.ts, now)).length
  steps.push({
    id: 'puzzles',
    label: `${DAILY_PUZZLES} puzzles de táctica`,
    meta: `${Math.min(puzzlesToday, DAILY_PUZZLES)}/${DAILY_PUZZLES}`,
    done: puzzlesToday >= DAILY_PUZZLES,
    view: { name: 'puzzles', mode: 'train' },
    left: Math.max(0, DAILY_PUZZLES - puzzlesToday),
  })

  // 3. Aperturas: solo cuenta el repaso pendiente (aprender líneas nuevas es opcional).
  const oq = todayQueue(s.repertoire, s.cards, now)
  steps.push(
    // Sin repertorio, las líneas añadidas desde la biblioteca también se repasan.
    s.repertoire.length || oq.review.length
      ? {
          id: 'openings',
          label: 'Repasar tus aperturas',
          meta: oq.review.length ? `${oq.review.length} por repasar` : oq.fresh.length ? `${oq.fresh.length} nuevas` : 'al día',
          done: oq.review.length === 0,
          view: { name: 'openings' },
        }
      : // Sin repertorio, elegirlo es una sugerencia: no bloquea la partida ni la sesión.
        { id: 'openings', label: 'Elegir tu repertorio de aperturas', meta: 'opcional', done: false, optional: true, view: { name: 'openings' } },
  )

  // 4. Jugar: aplicar lo aprendido contra un rival un poco más fuerte.
  const bot = suggestedBot(rating)
  steps.push({
    id: 'game',
    label: `Una partida contra el nivel ${bot.level}`,
    meta: `≈${bot.elo}`,
    done: s.games.some((g) => isBotGame(g) && sameDay(g.ts, now)),
    view: { name: 'play' },
  })

  // 5. Mirar dónde se torció la última partida (si hay alguna).
  const last = s.games.reduce<State['games'][number] | undefined>((a, g) => (!a || g.ts > a.ts ? g : a), undefined)
  if (last)
    steps.push({
      id: 'analyse',
      label: 'Revisar tu última partida',
      meta: '',
      done: !!last.analysis,
      view: { name: 'review', gameId: last.id },
    })

  const required = steps.filter((x) => !x.optional)
  const next = required.find((x) => !x.done) ?? null
  return { steps, next, done: required.filter((x) => x.done).length, total: required.length }
}
