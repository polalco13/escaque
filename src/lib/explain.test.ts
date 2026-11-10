import { describe, expect, it } from 'vitest'
import { explainMove, lineToSan } from './explain'

const MATE = 10000

describe('líneas en notación', () => {
  it('pone números de jugada y corta en la primera ilegal', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    expect(lineToSan(start, ['e2e4', 'e7e5', 'g1f3'])).toBe('1. e4 e5 2. Nf3')
    expect(lineToSan(start, ['e2e4', 'e2e4'])).toBe('1. e4')
    const black = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    expect(lineToSan(black, ['e7e5', 'g1f3'])).toBe('1... e5 2. Nf3')
  })
})

describe('explicaciones sin IA', () => {
  it('pieza colgada: dice qué pieza pierdes y quién la captura', () => {
    // 1.e4 e5 2.Ba6?? el alfil queda en a6 y el caballo (o el peón) lo captura
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'f1a6',
      userColor: 'w',
      best: { cp: 30, pv: ['g1f3', 'b8c6'] },
      after: { cp: -300, pv: ['b8a6', 'd2d4'] },
    })!
    expect(e.motif).toBe('hanging')
    expect(e.text).toMatch(/alfil/)
    expect(e.text).toMatch(/a6/)
    expect(e.text).toMatch(/Nf3/)
    expect(e.rule).toMatch(/sin defender/i)
  })

  it('mate: avisa del mate y enseña la línea', () => {
    // 1.f3 e5 2.g4?? Qh4#
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'g2g4',
      userColor: 'w',
      best: { cp: -60, pv: ['e2e4'] },
      after: { cp: -MATE + 1, pv: ['d8h4'] },
    })!
    expect(e.motif).toBe('mate')
    expect(e.text).toMatch(/mate/i)
    expect(e.text).toMatch(/Qh4#/)
  })

  it('horquilla: detecta la pieza que ataca a dos a la vez', () => {
    // El alfil de b1 defiende c2. Si se va (Bh7??), el caballo da jaque en c2 y ataca la torre de a1.
    const fen = '4k3/8/8/8/3n4/8/8/RB2K3 w - - 0 1'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'b1h7',
      userColor: 'w',
      best: { cp: 0, pv: ['e1d2'] },
      after: { cp: -500, pv: ['d4c2', 'e1d2', 'c2a1'] },
    })!
    expect(e.motif).toBe('fork')
    expect(e.text).toMatch(/horquilla/)
    expect(e.text).toMatch(/caballo/)
    expect(e.text).toMatch(/torre/)
  })

  it('oportunidad perdida: el mejor movimiento ganaba material', () => {
    // La dama negra en d5 está colgada: blancas podían capturarla con el caballo de c3 y no lo hacen.
    const fen = 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR w KQkq - 0 3'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'a2a3',
      userColor: 'w',
      best: { cp: 900, pv: ['c3d5'] },
      after: { cp: 0, pv: ['d5e5'] },
    })!
    expect(e.motif).toBe('missed')
    expect(e.text).toMatch(/dama/)
    expect(e.text).toMatch(/Nxd5/)
  })

  it('en un puzzle (sin destripar): explica por qué falla tu jugada sin decir cuál era la buena', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'f1a6',
      userColor: 'w',
      best: { cp: 30, pv: ['g1f3', 'b8c6'] },
      after: { cp: -300, pv: ['b8a6', 'd2d4'] },
      hideBest: true,
    })!
    expect(e.motif).toBe('hanging')
    expect(e.text).toMatch(/alfil/)
    expect(e.text).not.toMatch(/Nf3/)
  })

  it('en un puzzle (sin destripar): si dejas escapar un mate, lo dice sin enseñar la jugada', () => {
    // Mate del pasillo: Re8#. Jugar Kg2 no pierde nada, pero deja escapar el mate.
    const fen = '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'g1h1',
      userColor: 'w',
      best: { cp: MATE - 1, pv: ['e1e8'] },
      after: { cp: 500, pv: ['g7g6'] },
      hideBest: true,
    })!
    expect(e.motif).toBe('missed')
    expect(e.text).toMatch(/mate en 1/)
    expect(e.text).not.toMatch(/Re8/)
    expect(e.line).toBeUndefined()
  })

  it('en un puzzle (sin destripar): si podías ganar material, dice qué pieza pero no cómo', () => {
    const fen = 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/3P4/PPP2PPP/RNBQKBNR w KQkq - 0 3'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'a2a3',
      userColor: 'w',
      best: { cp: 900, pv: ['c1g5'] },
      after: { cp: 0, pv: ['g5g6'] },
      hideBest: true,
    })!
    expect(e.motif).toBe('missed')
    expect(e.text).toMatch(/dama/)
    expect(e.text).not.toMatch(/Bxg5/)
  })

  it('en un puzzle (sin destripar): si solo es una idea posicional, no hay nada que decir', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'a2a3',
      userColor: 'w',
      best: { cp: 40, pv: ['g1f3'] },
      after: { cp: -40, pv: ['g8f6'] },
      hideBest: true,
    })
    expect(e).toBeNull()
  })

  it('concuerda el género: «la dama… la captura»', () => {
    const fen = 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 2 3'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'd1h5',
      userColor: 'w',
      best: { cp: 30, pv: ['g1f3'] },
      after: { cp: -800, pv: ['f6h5', 'g1f3'] },
    })!
    expect(e.text).toMatch(/la dama en h5 sin defender: el rival la captura con Nxh5/)
  })

  it('perder un peón también se explica', () => {
    // 1.e4 d5 2.a3?? dxe4
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'a2a3',
      userColor: 'w',
      best: { cp: 0, pv: ['e4d5', 'd8d5'] },
      after: { cp: -90, pv: ['d5e4', 'b1c3'] },
    })!
    expect(e.text).not.toMatch(/No pierdes material/)
    expect(e.text).toMatch(/peón/)
  })

  it('nombra la pieza ganada en neto, no la más valiosa de un cambio', () => {
    // Blancas: Qxd8+ Kxd8 Nxf7+ Ke8 Nxh8: se cambian las damas y se gana una torre.
    const fen = 'rnbqk2r/ppp2ppp/4p3/3pN3/3P4/8/PPP1QPPP/RNB1KB1R w KQkq - 0 1'
    const e = explainMove({
      fenBefore: 'r2qk2r/ppp2ppp/8/4N3/8/8/PPP2PPP/R2QK2R w KQkq - 0 1',
      playedUci: 'a2a3',
      userColor: 'w',
      best: { cp: 500, pv: ['d1d8', 'a8d8', 'e5f7', 'e8f8', 'f7d8'] },
      after: { cp: 0, pv: ['d8d1', 'a1d1'] },
    })!
    void fen
    expect(e.motif).toBe('missed')
    expect(e.text).not.toMatch(/la dama/)
  })

  it('no culpa de una pérdida que no se podía evitar', () => {
    // El caballo ya ataca rey y torre: cualquier jugada pierde la torre.
    const fen = '4k3/8/8/8/8/8/2n5/R3K3 w - - 0 1'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'e1f1',
      userColor: 'w',
      best: { cp: -400, pv: ['e1e2', 'c2a1'] },
      after: { cp: -420, pv: ['c2a1'] },
    })
    expect(e === null || !/sin defender/.test(e.text)).toBe(true)
  })

  it('ahogado: dice que es tablas', () => {
    // Blancas con dama de más ahogan al rey negro.
    const fen = 'k7/8/1K6/8/8/8/8/2Q5 w - - 0 1'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'c1c7',
      userColor: 'w',
      best: { cp: 10000 - 1, pv: ['c1c8'] },
      after: { cp: 0, pv: [] },
    })!
    expect(e.motif).toBe('draw')
    expect(e.text).toMatch(/ahogado/)
  })

  it('si Stockfish prefiere tu misma jugada, no hay nada que explicar', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    expect(
      explainMove({
        fenBefore: fen,
        playedUci: 'g1f3',
        userColor: 'w',
        best: { cp: 40, pv: ['g1f3'] },
        after: { cp: 38, pv: ['b8c6'] },
      }),
    ).toBeNull()
  })

  it('sin material en juego: explica la idea de la mejor jugada', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const e = explainMove({
      fenBefore: fen,
      playedUci: 'h2h3',
      userColor: 'w',
      best: { cp: 40, pv: ['g1f3', 'b8c6'] },
      after: { cp: -20, pv: ['g8f6', 'b1c3'] },
    })!
    expect(e.motif).toBe('positional')
    expect(e.text).toMatch(/desarroll/i)
    expect(e.text).toMatch(/Nf3/)
  })
})
