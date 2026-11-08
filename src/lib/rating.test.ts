import { describe, expect, it } from 'vitest'
import { newRating, rate, combine } from './rating'
import { tierOf } from './levels'
import { winPct, moveAccuracy, classify } from './analysis'

describe('Glicko-2', () => {
  it('sube al ganar y baja al perder', () => {
    const p = newRating(1000, 350)
    expect(rate(p, 1000, 60, 1).r).toBeGreaterThan(1000)
    expect(rate(p, 1000, 60, 0).r).toBeLessThan(1000)
  })

  it('con RD alta se mueve mucho más que con RD baja', () => {
    const insegura = rate(newRating(1000, 350), 1000, 60, 1).r - 1000
    const segura = rate(newRating(1000, 60), 1000, 60, 1).r - 1000
    expect(insegura).toBeGreaterThan(segura * 3)
  })

  it('la RD se reduce con cada resultado y nunca baja del mínimo', () => {
    let p = newRating(1000, 350)
    for (let i = 0; i < 200; i++) p = rate(p, 1000, 60, i % 2)
    expect(p.rd).toBeGreaterThanOrEqual(45)
    expect(p.rd).toBeLessThan(80)
  })

  it('combina dos ratings dando más peso al más seguro', () => {
    const c = combine([{ r: 1000, rd: 50, vol: 0.06 }, { r: 1400, rd: 300, vol: 0.06 }])!
    expect(c.r).toBeGreaterThan(1000)
    expect(c.r).toBeLessThan(1100)
    expect(combine([])).toBeNull()
  })
})

describe('niveles', () => {
  it('asigna nivel y progreso hacia el siguiente', () => {
    const t = tierOf(950)
    expect(t.tier.name).toBe('Novato')
    expect(t.next?.name).toBe('Aficionado')
    expect(t.progress).toBeCloseTo(0.5)
    expect(tierOf(2600).next).toBeNull()
  })
})

describe('análisis', () => {
  it('probabilidad de ganar: 50 % con igualdad, casi 100 % con mate', () => {
    expect(winPct(0)).toBeCloseTo(50)
    expect(winPct(10000)).toBeGreaterThan(99)
    expect(winPct(-10000)).toBeLessThan(1)
  })

  it('clasifica según la caída de probabilidad (umbrales de Lichess)', () => {
    expect(classify(3)).toBeUndefined()
    expect(classify(6)).toBe('inaccuracy')
    expect(classify(12)).toBe('mistake')
    expect(classify(20)).toBe('blunder')
  })

  it('precisión 100 sin pérdida y baja con pérdidas grandes', () => {
    expect(moveAccuracy(0)).toBeCloseTo(100, 0)
    expect(moveAccuracy(30)).toBeLessThan(30)
  })
})
