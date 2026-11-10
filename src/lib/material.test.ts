import { describe, expect, it } from 'vitest'
import { materialOf } from './material'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('diferencia de material', () => {
  it('al empezar nadie tiene nada de más', () => {
    expect(materialOf(START)).toEqual({ w: [], b: [], diff: 0 })
  })

  it('los cambios se anulan: solo sale lo que un lado tiene de más', () => {
    // Faltan un caballo y un peón negros, y un peón blanco: las blancas van un caballo por delante.
    const fen = 'r1bqkbnr/ppp1pppp/8/8/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 5'
    expect(materialOf(fen)).toEqual({ w: ['n'], b: [], diff: 3 })
  })

  it('con ventaja de las negras, la diferencia es negativa', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 5'
    expect(materialOf(fen)).toEqual({ w: [], b: ['q'], diff: -9 })
  })

  it('una coronación cuenta como la pieza nueva', () => {
    // Las blancas han coronado (7 peones y 2 damas) y les falta una torre; a las negras, un peón.
    const fen = 'rnbqkbnr/ppppppp1/8/8/8/8/PPPPPPP1/RNBQKBNQ w Qkq - 0 30'
    expect(materialOf(fen)).toEqual({ w: ['q'], b: ['r'], diff: 4 })
  })

  it('de menos a más valiosa', () => {
    const fen = '4k3/8/8/8/8/8/PP6/RNB1K3 w - - 0 1'
    expect(materialOf(fen).w).toEqual(['p', 'p', 'n', 'b', 'r'])
  })
})
