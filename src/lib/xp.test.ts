import { describe, expect, it } from 'vitest'
import { DAILY_GOAL, dayKey, dayXp, daysAgo, levelOf, streakOf, totalXp } from './xp'

const day = (s: string, h = 12) => new Date(`${s}T${String(h).padStart(2, '0')}:00:00`).getTime()
/** Un día con XP de un solo dispositivo. */
const one = (n: number) => ({ movil: n })

describe('XP y racha', () => {
  it('el XP de un día es la suma de todos tus dispositivos', () => {
    expect(dayXp({ movil: 20, portatil: 20 })).toBe(40)
    expect(totalXp({ '2026-11-01': one(40), '2026-11-02': { a: 10, b: 5 } })).toBe(55)
    expect(totalXp({})).toBe(0)
  })

  it('cuenta los días seguidos que llegan al objetivo', () => {
    const days = { '2026-11-07': one(DAILY_GOAL), '2026-11-08': one(DAILY_GOAL + 5), '2026-11-09': one(DAILY_GOAL) }
    expect(streakOf(days, day('2026-11-09'))).toEqual({ days: 3, today: true })
  })

  it('si hoy aún no has llegado, la racha sigue viva desde ayer', () => {
    const days = { '2026-11-07': one(DAILY_GOAL), '2026-11-08': one(DAILY_GOAL), '2026-11-09': one(5) }
    expect(streakOf(days, day('2026-11-09'))).toEqual({ days: 2, today: false })
  })

  it('dos dispositivos que suman el objetivo entre los dos cuentan para la racha', () => {
    expect(streakOf({ '2026-11-09': { movil: 20, portatil: 15 } }, day('2026-11-09'))).toEqual({ days: 1, today: true })
  })

  it('un día sin llegar al objetivo rompe la racha', () => {
    const days = { '2026-11-05': one(DAILY_GOAL), '2026-11-07': one(DAILY_GOAL) }
    expect(streakOf(days, day('2026-11-09')).days).toBe(0)
    expect(streakOf(days, day('2026-11-08')).days).toBe(1)
  })

  it('los días se cuentan por calendario, también en los cambios de hora', () => {
    // 25 de octubre de 2026 tiene 25 horas en España; 29 de marzo, 23.
    expect(daysAgo(1, day('2026-10-25', 23))).toBe('2026-10-24')
    expect(daysAgo(1, day('2026-10-26', 0))).toBe('2026-10-25')
    expect(daysAgo(1, day('2026-03-30', 0))).toBe('2026-03-29')
    expect(daysAgo(2, day('2026-03-30', 0))).toBe('2026-03-28')
  })

  it('niveles de entrenamiento: cada nivel pide un poco más', () => {
    expect(levelOf(0)).toEqual({ level: 1, into: 0, need: 100 })
    expect(levelOf(100).level).toBe(2)
    expect(levelOf(250)).toEqual({ level: 2, into: 150, need: 200 })
    expect(levelOf(300).level).toBe(3)
  })

  it('la clave del día usa la fecha local', () => {
    expect(dayKey(day('2026-11-09'))).toBe('2026-11-09')
  })
})
