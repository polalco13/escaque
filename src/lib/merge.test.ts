import { describe, expect, it } from 'vitest'
import { isOlderState, mergeStates } from './merge'
import { newRating } from './rating'
import type { GameRecord, State } from './store'

const base = (over: Partial<State> = {}): State => ({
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
  ...over,
})

const game = (id: string, ts: number, extra: Partial<GameRecord> = {}): GameRecord => ({
  id, ts, color: 'w', result: 'win', reason: '', pgn: '', source: 'bot', ...extra,
})

describe('fusión de progreso entre dispositivos', () => {
  it('une partidas y puzzles de los dos lados sin duplicar', () => {
    const portatil = base({
      games: [game('a', 1), game('b', 3)],
      puzzles: [{ id: 'p1', rating: 900, solved: true, themes: [], ts: 2 }],
    })
    const movil = base({
      games: [game('b', 3), game('c', 5)],
      puzzles: [
        { id: 'p1', rating: 900, solved: true, themes: [], ts: 2 },
        { id: 'p2', rating: 950, solved: false, themes: [], ts: 6 },
      ],
    })
    const m = mergeStates(portatil, movil)
    expect(m.games.map((g) => g.id)).toEqual(['a', 'b', 'c'])
    expect(m.puzzles.map((p) => p.id)).toEqual(['p1', 'p2'])
  })

  it('si una partida está analizada en un lado, se queda el análisis', () => {
    const analysis = { evals: [], moves: [], accuracy: 80, counts: { inaccuracy: 0, mistake: 0, blunder: 0 } }
    const a = base({ games: [game('x', 1)] })
    const b = base({ games: [game('x', 1, { analysis })] })
    expect(mergeStates(a, b).games[0].analysis?.accuracy).toBe(80)
    expect(mergeStates(b, a).games[0].analysis?.accuracy).toBe(80)
  })

  it('los ratings salen del dispositivo con la actividad más reciente', () => {
    const viejo = base({ puzzle: { r: 1100, rd: 80, vol: 0.06 }, puzzles: [{ id: 'p', rating: 1, solved: true, themes: [], ts: 10 }] })
    const nuevo = base({ puzzle: { r: 1250, rd: 70, vol: 0.06 }, puzzles: [{ id: 'q', rating: 1, solved: true, themes: [], ts: 20 }] })
    expect(mergeStates(viejo, nuevo).puzzle.r).toBe(1250)
    expect(mergeStates(nuevo, viejo).puzzle.r).toBe(1250)
  })

  it('el test cuenta como hecho si se hizo en cualquiera de los dos', () => {
    expect(mergeStates(base({ testDone: true, testCount: 15 }), base()).testDone).toBe(true)
    expect(mergeStates(base(), base({ testDone: true, testCount: 15 })).testCount).toBe(15)
  })

  it('un borrado de progreso gana al progreso antiguo del otro dispositivo', () => {
    const borrado = base({ epoch: 'nuevo', epochAt: 100 })
    const antiguo = base({ games: [game('a', 1)] })
    for (const m of [mergeStates(antiguo, borrado), mergeStates(borrado, antiguo)]) {
      expect(m.epoch).toBe('nuevo')
      expect(m.games).toHaveLength(0)
    }
  })

  it('un dispositivo nuevo y vacío no borra lo que hay en la nube', () => {
    const nube = base({ games: [game('a', 1)], testDone: true })
    const nuevo = base()
    const m = mergeStates(nuevo, nube)
    expect(m.games).toHaveLength(1)
    expect(m.testDone).toBe(true)
  })

  it('lo jugado después de un borrado en el otro dispositivo se conserva', () => {
    const borrado = base({ epoch: 'nuevo', epochAt: 100, games: [game('tras-borrar', 150)] })
    const otro = base({ games: [game('antes', 50), game('despues', 120)] })
    const m = mergeStates(otro, borrado)
    expect(m.epoch).toBe('nuevo')
    expect(m.games.map((g) => g.id)).toEqual(['despues', 'tras-borrar'])
  })

  it('al conectar un dispositivo a un código, un borrado antiguo no pisa la nube', () => {
    const conBorradoViejo = base({ epoch: 'viejo', epochAt: 100, games: [game('b', 200)] })
    const nube = base({ games: [game('a', 50)] })
    const m = mergeStates(conBorradoViejo, nube, { join: true })
    expect(m.games.map((g) => g.id)).toEqual(['a', 'b'])
    expect(m.epoch).toBe(nube.epoch)
  })

  it('amigos y cuentas salen del lado que los cambió por última vez; en empate, la nube', () => {
    const friend = (id: string) => ({ id, name: id, account: { platform: 'lichess' as const, username: id } })
    const conAmigo = base({ friends: [friend('marc')], profileAt: 10 })
    const sinCambios = base({ friends: [], profileAt: 0 })
    expect(mergeStates(sinCambios, conAmigo).friends).toHaveLength(1)
    expect(mergeStates(conAmigo, sinCambios).friends).toHaveLength(1)
    const empateNube = base({ friends: [friend('nube')], profileAt: 5 })
    const empateLocal = base({ friends: [friend('local')], profileAt: 5 })
    expect(mergeStates(empateLocal, empateNube).friends[0].id).toBe('nube')
  })

  it('aperturas y finales: en cada línea o final gana lo más reciente', () => {
    const card = (box: number, last: number) => ({ box, due: last, reviews: box, lapses: 0, last })
    const a = base({ cards: { x: card(3, 10), y: card(1, 30) }, endgames: { e: { solved: false, tries: 1, last: 5 } } })
    const b = base({ cards: { x: card(4, 20), z: card(1, 1) }, endgames: { e: { solved: true, best: 12, tries: 2, last: 9 } } })
    const m = mergeStates(a, b)
    expect(m.cards.x.box).toBe(4)
    expect(Object.keys(m.cards).sort()).toEqual(['x', 'y', 'z'])
    expect(m.endgames.e.solved).toBe(true)
  })

  it('repaso de errores: en cada tarjeta gana lo más reciente y un borrado se lleva las de antes', () => {
    const card = (box: number, last: number) => ({ box, due: last, reviews: box, lapses: 1, last })
    const a = base({ review: { 'p:x': card(0, 10), 'p:y': card(2, 30) } })
    const b = base({ review: { 'p:x': card(1, 20), 'g:g1:7': { ...card(0, 5), pos: { fen: 'f', best: 'e2e4', played: 'a2a3', cp: 0 } } } })
    const m = mergeStates(a, b)
    expect(m.review['p:x'].box).toBe(1)
    expect(m.review['g:g1:7'].pos?.best).toBe('e2e4')
    expect(Object.keys(m.review).sort()).toEqual(['g:g1:7', 'p:x', 'p:y'])

    const borrado = base({ epoch: 'nuevo', epochAt: 25 })
    expect(Object.keys(mergeStates(borrado, a).review)).toEqual(['p:y'])
  })

  it('un final superado no se deshace al fusionar con un intento fallido más nuevo', () => {
    const movil = base({ endgames: { lucena: { solved: true, best: 12, tries: 3, last: 5 } } })
    const portatil = base({ endgames: { lucena: { solved: false, tries: 1, last: 9 } } })
    const m = mergeStates(portatil, movil)
    expect(m.endgames.lucena).toEqual({ solved: true, best: 12, tries: 3, last: 9 })
  })

  it('acepta un estado de la nube guardado por una versión anterior (sin campos nuevos)', () => {
    const antiguo = { ...base({ games: [game('a', 1)] }) } as Partial<State>
    delete antiguo.cards
    delete antiguo.endgames
    delete antiguo.repertoire
    delete antiguo.repertoireAt
    const m = mergeStates(base({ cards: { x: { box: 1, due: 0, reviews: 1, lapses: 0, last: 1 } } }), antiguo as State, { join: true })
    expect(m.games).toHaveLength(1)
    expect(Object.keys(m.cards)).toEqual(['x'])
    expect(m.repertoire).toEqual([])
  })

  it('reconoce un estado guardado por una versión anterior (para fusionarlo en vez de sustituir) y conserva el repaso', () => {
    const card = { box: 2, due: 0, reviews: 2, lapses: 1, last: 9 }
    const local = base({ review: { 'p:x': card } })
    const antiguo = { ...base({ puzzles: [{ id: 'p1', rating: 900, solved: true, themes: [], ts: 50 }] }) } as Partial<State>
    delete antiguo.review
    expect(isOlderState(local, antiguo)).toBe(true)
    expect(isOlderState(local, base())).toBe(false)
    const m = mergeStates(local, antiguo as State)
    expect(m.review['p:x']).toEqual(card)
    expect(m.puzzles).toHaveLength(1)
  })

  it('el repertorio elegido sale del lado que lo cambió por última vez', () => {
    const a = base({ repertoire: ['londres'], repertoireAt: 5 })
    const b = base({ repertoire: ['italiana'], repertoireAt: 9 })
    expect(mergeStates(a, b).repertoire).toEqual(['italiana'])
    expect(mergeStates(b, a).repertoire).toEqual(['italiana'])
  })

  it('XP por día, récord de Rush y lecciones: no se pierde nada de ningún lado', () => {
    // d2: el móvil llevaba 10 y el portátil 25 (el portátil aún no tenía lo del móvil): se suman.
    const a = base({ days: { d1: { movil: 40 }, d2: { movil: 10 } }, rushBest: 12, lessons: { casillas: 5 } })
    const b = base({ days: { d2: { portatil: 25 }, d3: { portatil: 30 } }, rushBest: 9, lessons: { piezas: 7 } })
    const m = mergeStates(a, b)
    expect(m.days).toEqual({ d1: { movil: 40 }, d2: { movil: 10, portatil: 25 }, d3: { portatil: 30 } })
    expect(m.rushBest).toBe(12)
    expect(Object.keys(m.lessons).sort()).toEqual(['casillas', 'piezas'])
  })

  it('fusionar algo consigo mismo no cambia nada', () => {
    const s = base({ games: [game('a', 1)], history: [{ ts: 1, r: 900 }, { ts: 2, r: 950 }] })
    expect(mergeStates(s, s)).toEqual(s)
  })
})
