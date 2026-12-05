import { describe, expect, it } from 'vitest'
import { todaySession } from './session'
import { normalize, type GameRecord } from './store'

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date(2026, 10, 10, 18, 0).getTime()

const game = (id: string, ts: number, extra: Partial<GameRecord> = {}): GameRecord => ({
  id, ts, color: 'w', result: 'win', reason: '', pgn: '', source: 'bot', botLevel: 3, botElo: 800, ...extra,
})
const puzzle = (i: number, ts = NOW) => ({ id: `p${i}`, rating: 800, solved: true, themes: [], ts })
const card = (due: number) => ({ box: 0, due, reviews: 0, lapses: 1, last: 0 })

describe('sesión de hoy', () => {
  it('sin nada hecho: puzzles, repertorio y partida; empieza por los puzzles', () => {
    const s = todaySession(normalize({}), 800, NOW)
    expect(s.steps.map((x) => x.id)).toEqual(['puzzles', 'openings', 'game'])
    expect(s.next?.id).toBe('puzzles')
    expect(s.done).toBe(0)
  })

  it('sin repertorio pero con líneas de la biblioteca pendientes, repasarlas cuenta', () => {
    const s = todaySession(normalize({ cards: { 'lib:pastor:defensa-contra-2-qh5': card(NOW - DAY) } }), 800, NOW)
    expect(s.steps.find((x) => x.id === 'openings')).toMatchObject({ meta: '1 por repasar', done: false })
    expect(s.steps.find((x) => x.id === 'openings')?.optional).toBeFalsy()
  })

  it('sin repertorio, elegirlo es opcional: no bloquea la partida ni la sesión', () => {
    const puzzles = Array.from({ length: 10 }, (_, i) => puzzle(i))
    const s = todaySession(normalize({ puzzles }), 800, NOW)
    expect(s.steps.find((x) => x.id === 'openings')).toMatchObject({ optional: true, meta: 'opcional' })
    expect(s.next?.id).toBe('game')
    expect(s.total).toBe(2)
    const todo = todaySession(normalize({ puzzles, games: [game('a', NOW, { analysis: { evals: [], moves: [], accuracy: 90, counts: { inaccuracy: 0, mistake: 0, blunder: 0 } } })] }), 800, NOW)
    expect(todo.next).toBeNull()
  })

  it('el repaso de errores va primero, y solo si hay tarjetas', () => {
    const s = todaySession(normalize({ review: { 'p:x': card(NOW - 1) } }), 800, NOW)
    expect(s.steps[0]).toMatchObject({ id: 'review', done: false, meta: '1 por repasar' })
    expect(s.next?.id).toBe('review')
    const alDia = todaySession(normalize({ review: { 'p:x': card(NOW + DAY) } }), 800, NOW)
    expect(alDia.steps[0]).toMatchObject({ id: 'review', done: true })
    expect(alDia.next?.id).toBe('puzzles')
  })

  it('cuenta los puzzles de hoy (no los de ayer)', () => {
    const puzzles = [...Array.from({ length: 6 }, (_, i) => puzzle(i)), puzzle(9, NOW - DAY)]
    const s = todaySession(normalize({ puzzles }), 800, NOW)
    expect(s.steps.find((x) => x.id === 'puzzles')).toMatchObject({ done: false, meta: '6/10', left: 4 })
  })

  it('revisar la última partida solo sale si hay partidas, y está hecho si ya está analizada', () => {
    const sin = todaySession(normalize({ games: [game('a', NOW - DAY)] }), 800, NOW)
    expect(sin.steps.find((x) => x.id === 'analyse')).toMatchObject({ done: false })
    const analysed = { evals: [], moves: [], accuracy: 90, counts: { inaccuracy: 0, mistake: 0, blunder: 0 } }
    const con = todaySession(normalize({ games: [game('a', NOW - DAY, { analysis: analysed })] }), 800, NOW)
    expect(con.steps.find((x) => x.id === 'analyse')).toMatchObject({ done: true })
  })

  it('con todo hecho no hay siguiente paso', () => {
    const puzzles = Array.from({ length: 10 }, (_, i) => puzzle(i))
    const analysed = { evals: [], moves: [], accuracy: 90, counts: { inaccuracy: 0, mistake: 0, blunder: 0 } }
    const s = todaySession(
      normalize({ puzzles, games: [game('a', NOW, { analysis: analysed })], repertoire: ['londres'], cards: {} }),
      800,
      NOW,
    )
    // El repertorio tiene líneas nuevas por aprender, pero eso no bloquea la sesión: solo el repaso pendiente.
    expect(s.next).toBeNull()
    expect(s.done).toBe(s.total)
  })

  it('la partida sugerida es la del nivel recomendado', () => {
    const s = todaySession(normalize({}), 1100, NOW)
    expect(s.steps.find((x) => x.id === 'game')?.label).toBe('Una partida contra el nivel 5')
  })
})
