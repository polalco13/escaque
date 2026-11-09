import { describe, expect, it } from 'vitest'
import { buildFacts, explainKey, lineToSan } from './explain'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('datos del motor para la explicación', () => {
  it('pasa una línea UCI a notación con números de jugada', () => {
    expect(lineToSan(START, ['e2e4', 'e7e5', 'g1f3'])).toBe('1. e4 e5 2. Nf3')
    const black = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    expect(lineToSan(black, ['e7e5', 'g1f3'])).toBe('1... e5 2. Nf3')
  })

  it('corta la línea en la primera jugada ilegal', () => {
    expect(lineToSan(START, ['e2e4', 'e2e4', 'g1f3'])).toBe('1. e4')
  })

  it('reúne la jugada, la mejor y lo que permite, con material y probabilidad', () => {
    // 1.e4 e5 2.Ba6?? regala el alfil
    const before = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const f = buildFacts({
      fenBefore: before,
      playedUci: 'f1a6',
      best: { cp: 30, pv: ['g1f3', 'b8c6'] },
      after: { cp: -300, pv: ['b8a6', 'd2d4'] },
      userColor: 'w',
    })
    expect(f.played).toBe('Ba6')
    expect(f.best).toBe('Nf3')
    expect(f.bestLine).toBe('2. Nf3 Nc6')
    expect(f.reply).toBe('2... Nxa6 3. d4')
    expect(f.winBefore).toBeGreaterThan(50)
    expect(f.winAfter).toBeLessThan(30)
    expect(f.side).toBe('blancas')
  })

  it('no corta la línea del rival a mitad de un cambio de piezas', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Nxe5?? Nxe5: el rival recupera; seguimos hasta que no hay captura
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
    const f = buildFacts({
      fenBefore: fen,
      playedUci: 'f3e5',
      best: { cp: 30, pv: ['f1b5'] },
      after: { cp: -250, pv: ['c6e5', 'd2d4', 'e5c6', 'd4d5', 'c6e7', 'g2g3', 'd7d6'] },
      userColor: 'w',
    })
    expect(f.reply.split(' ').filter((t) => !t.endsWith('.')).length).toBeGreaterThanOrEqual(5)
    expect(f.materialAfterReply - f.materialNow).toBe(-2)
  })

  it('la clave de caché depende de la posición y la jugada', () => {
    expect(explainKey('fen1', 'e2e4')).toBe(explainKey('fen1', 'e2e4'))
    expect(explainKey('fen1', 'e2e4')).not.toBe(explainKey('fen1', 'd2d4'))
  })
})
