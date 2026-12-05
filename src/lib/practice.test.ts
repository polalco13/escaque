import { describe, expect, it } from 'vitest'
import { parseMultiPv } from './engine'
import { LEVELS, deviates, levelFor, pickBook, pickHuman } from './practice'
import { openingById, treeOf } from './library'
import { nodeAt } from './tree'

const [low, mid, high] = LEVELS
/** Azar repetible para contar frecuencias. */
function seeded(seed = 1) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

describe('nivel del rival', () => {
  it('coge el nivel más cercano a tu Elo', () => {
    expect(levelFor(undefined).elo).toBe(800)
    expect(levelFor(1100).elo).toBe(1200)
    expect(levelFor(2000).elo).toBe(1600)
  })

  it('no se sale del libro antes de llegar a la apertura', () => {
    expect(deviates(3, 5, low, () => 0)).toBe(false)
    expect(deviates(5, 5, low, () => 0)).toBe(true)
    expect(deviates(5, 5, low, () => 0.99)).toBe(false)
  })
})

describe('jugadas del libro para el rival', () => {
  it('a menos Elo, más cae en las trampas', () => {
    // Italiana tras 5.exd5: el rival elige entre …Na5 (la buena) y …Nxd5? (Fried Liver).
    const it3 = nodeAt(treeOf(openingById('italiana')!), 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5')!
    const traps = (level: typeof low) => {
      const rand = seeded(7)
      let n = 0
      for (let i = 0; i < 2000; i++) if (pickBook(it3, level, rand)?.mark === '?') n++
      return n
    }
    expect(traps(low)).toBeGreaterThan(traps(high) * 2)
  })
})

describe('jugadas humanas fuera del libro', () => {
  const cands = [
    { uci: 'g1f3', cp: 40 },
    { uci: 'b1c3', cp: 25 },
    { uci: 'h2h4', cp: -150 },
  ]
  const count = (level: typeof low, mover: 'w' | 'b' = 'w', cs = cands) => {
    const rand = seeded(3)
    const n: Record<string, number> = {}
    for (let i = 0; i < 3000; i++) {
      const u = pickHuman(cs, mover, level, [], rand)!
      n[u] = (n[u] ?? 0) + 1
    }
    return n
  }

  it('casi siempre juega una de las buenas y, a menos nivel, más jugadas malas', () => {
    const l = count(low)
    const h = count(high)
    expect(h.g1f3).toBeGreaterThan(h.b1c3)
    expect((l.h2h4 ?? 0) / 3000).toBeGreaterThan((h.h2h4 ?? 0) / 3000)
    expect((h.h2h4 ?? 0) / 3000).toBeLessThan(0.02)
    expect(Object.keys(count(mid)).length).toBeGreaterThan(1)
  })

  it('con negras, la mejor es la de evaluación más baja', () => {
    const black = [
      { uci: 'e7e5', cp: 20 },
      { uci: 'g7g5', cp: 300 },
    ]
    const n = count(high, 'b', black)
    expect(n.e7e5).toBeGreaterThan(2900)
  })

  it('los despistes salen de las jugadas legales', () => {
    expect(pickHuman(cands, 'w', low, ['a2a3'], () => 0)).toBe('a2a3')
    expect(pickHuman([], 'w', high, ['a2a3'])).toBe('a2a3')
  })
})

describe('MultiPV', () => {
  it('se queda con la última línea de cada rango y da la vuelta a la evaluación si juegan negras', () => {
    const lines = [
      'info depth 9 seldepth 12 multipv 1 score cp 30 nodes 10 pv e7e5 g1f3',
      'info depth 9 seldepth 12 multipv 2 score cp 10 nodes 10 pv c7c5 g1f3',
      'info depth 10 seldepth 14 multipv 1 score cp 35 nodes 20 pv e7e5 g1f3',
      'info depth 10 seldepth 14 multipv 2 score cp 12 lowerbound nodes 20 pv d7d5',
      'info depth 10 seldepth 14 multipv 2 score mate -3 nodes 20 pv c7c5',
      'bestmove e7e5 ponder g1f3',
    ]
    expect(parseMultiPv(lines, false)).toEqual([
      { uci: 'e7e5', cp: -35 },
      { uci: 'c7c5', cp: 10000 - 3 },
    ])
  })
})
