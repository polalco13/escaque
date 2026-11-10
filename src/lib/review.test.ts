import { describe, expect, it } from 'vitest'
import { backfill, dueReviews, gameCardKeys, gameMistakes, goodEnough, grade, puzzleKey, withAnalysis } from './review'
import { normalize, type GameRecord } from './store'
import type { Analysis, MoveEval } from './analysis'
import { pick, type Puzzle } from './puzzleBank'
import { mergeStates } from './merge'

const DAY = 24 * 60 * 60 * 1000
const NOW = 1_800_000_000_000

const move = (ply: number, color: 'w' | 'b', loss: number, extra: Partial<MoveEval> = {}): MoveEval => ({
  ply,
  san: 'x',
  uci: 'a2a3',
  color,
  fenBefore: `fen${ply}`,
  bestUci: 'e2e4',
  bestSan: 'e4',
  loss,
  tag: loss >= 15 ? 'blunder' : loss >= 10 ? 'mistake' : loss >= 5 ? 'inaccuracy' : undefined,
  ...extra,
})

const analysis = (moves: MoveEval[]): Analysis => ({
  evals: [0, ...moves.map((_, i) => (i + 1) * 10)],
  moves,
  accuracy: 80,
  counts: { inaccuracy: 0, mistake: 0, blunder: 0 },
})

const game = (id: string, moves: MoveEval[], ts = NOW): GameRecord => ({
  id,
  ts,
  color: 'w',
  result: 'loss',
  reason: '',
  pgn: '',
  analysis: analysis(moves),
})

describe('errores de tus partidas', () => {
  it('solo tus errores y errores graves, los peores primero y como mucho tres', () => {
    const g = game('lichess:abc', [
      move(1, 'w', 12),
      move(2, 'b', 40), // del rival
      move(3, 'w', 6), // imprecisión: no entra
      move(5, 'w', 30),
      move(7, 'w', 18),
      move(9, 'w', 25),
    ])
    const out = gameMistakes(g)
    expect(out.map((x) => x.key)).toEqual(['g:lichess:abc:5', 'g:lichess:abc:9', 'g:lichess:abc:7'])
    // La evaluación guardada es la de la posición antes de tu jugada.
    expect(out[0].pos).toEqual({ fen: 'fen5', best: 'e2e4', played: 'a2a3', cp: 30 })
  })

  it('no entra un error sin mejor jugada conocida', () => {
    expect(gameMistakes(game('g', [move(1, 'w', 30, { bestUci: null })]))).toEqual([])
  })

  it('al guardar un análisis se crean sus tarjetas, listas para practicar, sin pisar las que ya había', () => {
    const g = { ...game('g1', []), analysis: undefined }
    const s0 = normalize({ games: [g] })
    const a = analysis([move(1, 'w', 30), move(3, 'w', 20)])
    const s1 = withAnalysis(s0, 'g1', a, NOW)
    expect(s1.games[0].analysis).toBe(a)
    expect(gameCardKeys(s1.review, 'g1')).toEqual(['g:g1:1', 'g:g1:3'])
    expect(dueReviews(s1.review, NOW)).toHaveLength(2)

    const practiced = { ...s1, review: { ...s1.review, 'g:g1:1': grade(s1.review['g:g1:1'], true, NOW) } }
    const s2 = withAnalysis(practiced, 'g1', a, NOW + DAY)
    expect(s2.review['g:g1:1'].box).toBe(1)
  })

  it('la tarjeta lleva la fecha de la partida, no la del análisis', () => {
    const g = { ...game('g1', [], 77), analysis: undefined }
    const s = withAnalysis(normalize({ games: [g] }), 'g1', analysis([move(1, 'w', 30)]), NOW)
    expect(s.review['g:g1:1'].last).toBe(77)
    expect(s.review['g:g1:1'].due).toBe(NOW)
  })

  it('al analizar muchas partidas de golpe, las tarjetas se reparten: ocho al día', () => {
    const ids = ['a', 'b', 'c', 'd', 'e']
    let s = normalize({ games: ids.map((id) => ({ ...game(id, []), analysis: undefined })) })
    for (const id of ids) s = withAnalysis(s, id, analysis([move(1, 'w', 30), move(3, 'w', 25), move(5, 'w', 20)]), NOW)
    expect(Object.keys(s.review)).toHaveLength(15)
    expect(dueReviews(s.review, NOW)).toHaveLength(8)
    expect(dueReviews(s.review, NOW + DAY)).toHaveLength(15)
  })

  it('las tarjetas de una partida no se confunden con las de otra cuyo id empieza igual', () => {
    const s = withAnalysis(normalize({ games: [{ ...game('g1', []), analysis: undefined }] }), 'g1', analysis([move(1, 'w', 30)]), NOW)
    expect(gameCardKeys(s.review, 'g')).toEqual([])
  })
})

describe('repaso espaciado de errores', () => {
  it('acertar aleja la tarjeta, fallar la devuelve a las pocas horas, y la posición se conserva', () => {
    const pos = { fen: 'f', best: 'e2e4', played: 'a2a3', cp: 0 }
    const c0 = { box: 0, due: NOW, reviews: 0, lapses: 0, last: NOW, pos }
    const c1 = grade(c0, true, NOW)
    expect(c1.due).toBe(NOW + DAY)
    expect(c1.pos).toEqual(pos)
    const c2 = grade(c1, false, NOW + DAY)
    expect(c2.box).toBe(0)
    expect(c2.due).toBe(NOW + DAY + DAY / 2)
    expect(c2.lapses).toBe(1)
  })

  it('fallar un puzzle nuevo crea su tarjeta', () => {
    const c = grade(undefined, false, NOW)
    expect(c.due).toBe(NOW + DAY / 2)
    expect(c.pos).toBeUndefined()
  })

  it('lo pendiente sale por orden de antigüedad', () => {
    const card = (due: number) => ({ box: 0, due, reviews: 0, lapses: 0, last: 0 })
    const review = { a: card(NOW - 5), b: card(NOW + 1), c: card(NOW - 9) }
    expect(dueReviews(review, NOW)).toEqual(['c', 'a'])
  })

  it('una jugada distinta de la del motor vale si apenas pierde probabilidad de ganar', () => {
    expect(goodEnough(300, 280, 'w')).toBe(true)
    expect(goodEnough(300, -100, 'w')).toBe(false)
    // Con negras, la evaluación (punto de vista de las blancas) va al revés.
    expect(goodEnough(-300, -280, 'b')).toBe(true)
    expect(goodEnough(-300, 100, 'b')).toBe(false)
  })
})

describe('estrenar el repaso con lo que ya habías hecho', () => {
  const attempt = (id: string, solved: boolean, ts: number) => ({ id, rating: 800, solved, themes: [], ts })

  it('entran los puzzles cuyo último intento fue un fallo', () => {
    const s = backfill(
      normalize({ puzzles: [attempt('a', false, 1), attempt('b', false, 2), attempt('b', true, 3), attempt('c', true, 4)] }),
      NOW,
    )
    expect(Object.keys(s.review)).toEqual([puzzleKey('a')])
  })

  it('entran los errores de las partidas ya analizadas', () => {
    const s = backfill(normalize({ games: [game('g1', [move(1, 'w', 30)])] }), NOW)
    expect(Object.keys(s.review)).toEqual(['g:g1:1'])
    expect(s.review['g:g1:1'].pos?.fen).toBe('fen1')
  })

  it('se escalonan: ocho al día, lo más reciente primero', () => {
    const puzzles = Array.from({ length: 20 }, (_, i) => attempt(`p${i}`, false, i))
    const s = backfill(normalize({ puzzles }), NOW)
    expect(dueReviews(s.review, NOW)).toHaveLength(8)
    expect(dueReviews(s.review, NOW + DAY)).toHaveLength(16)
    expect(s.review[puzzleKey('p19')].due).toBe(NOW)
    expect(s.review[puzzleKey('p0')].due).toBe(NOW + 2 * DAY)
  })

  it('una tarjeta nueva lleva la fecha del fallo: al sincronizar no pisa a la ya repasada en otro dispositivo', () => {
    const viejo = normalize({ puzzles: [attempt('a', false, 5)] })
    const movil = backfill(viejo, NOW)
    expect(movil.review[puzzleKey('a')].last).toBe(5)
    // El móvil la repasa; después el portátil estrena el repaso y crea la misma tarjeta desde cero.
    const repasado = { ...movil, review: { [puzzleKey('a')]: grade(movil.review[puzzleKey('a')], true, NOW) } }
    const portatil = backfill(viejo, NOW + DAY)
    expect(mergeStates(portatil, repasado).review[puzzleKey('a')].box).toBe(1)
    expect(mergeStates(repasado, portatil).review[puzzleKey('a')].box).toBe(1)
  })

  it('un borrado de progreso se lleva también las tarjetas de lo anterior, aunque se crearan después', () => {
    const portatil = backfill(normalize({ puzzles: [attempt('a', false, 5)], games: [game('g1', [move(1, 'w', 30)], 6)] }), NOW)
    const borrado = normalize({ epoch: 'nuevo', epochAt: 10 })
    expect(mergeStates(portatil, borrado).review).toEqual({})
  })

  it('las nuevas se ponen detrás de las que aún esperan su primer repaso', () => {
    const s1 = backfill(normalize({ puzzles: Array.from({ length: 8 }, (_, i) => attempt(`p${i}`, false, i)) }), NOW)
    const s2 = backfill({ ...s1, puzzles: [...s1.puzzles, attempt('nuevo', false, 99)] }, NOW)
    expect(s2.review[puzzleKey('nuevo')].due).toBe(NOW + DAY)
  })

  it('no toca las tarjetas que ya existen ni cambia nada si no hay nada nuevo', () => {
    const s1 = backfill(normalize({ puzzles: [attempt('a', false, 1)] }), NOW)
    const s2 = backfill(s1, NOW + DAY)
    expect(s2).toBe(s1)
  })
})

describe('puzzles por tema', () => {
  const p = (id: string, rating: number, themes: string[]): Puzzle => ({ id, fen: '', moves: [], rating, themes })
  const bank = [p('a', 800, ['fork']), p('b', 810, ['pin']), p('c', 1500, ['fork']), p('d', 790, ['pin'])]

  it('solo salen puzzles del tema pedido', () => {
    for (let i = 0; i < 20; i++) expect(pick(bank, 800, new Set(), 'fork').themes).toContain('fork')
  })

  it('si ya has visto todos los del tema, se repiten los del tema (no salen otros)', () => {
    for (let i = 0; i < 20; i++) expect(pick(bank, 800, new Set(['a', 'c']), 'fork').themes).toContain('fork')
  })

  it('un tema que no existe en el banco no deja la pantalla vacía', () => {
    expect(pick(bank, 800, new Set(), 'nope')).toBeDefined()
  })
})
