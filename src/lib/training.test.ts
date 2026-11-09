import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { REPERTOIRES, userPlies, schedule, dueQueue, type Card } from './openings'
import { ENDGAMES } from './endgames'

const DAY = 24 * 60 * 60 * 1000

describe('repertorios', () => {
  for (const rep of REPERTOIRES)
    for (const line of rep.lines)
      it(`${rep.name} · ${line.name}: jugadas legales y acaba en una jugada tuya`, () => {
        const c = new Chess()
        for (const san of line.moves) expect(() => c.move(san), `${san} en ${line.id}`).not.toThrow()
        const last = line.moves.length - 1
        expect(userPlies(line.moves.length, rep.color)).toContain(last)
      })

  it('los ids de las líneas no se repiten', () => {
    const ids = REPERTOIRES.flatMap((r) => r.lines.map((l) => l.id))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('tus jugadas son las de tu color', () => {
    expect(userPlies(5, 'w')).toEqual([0, 2, 4])
    expect(userPlies(5, 'b')).toEqual([1, 3])
  })
})

describe('repaso espaciado', () => {
  const now = 1_000 * DAY

  it('cada acierto alarga el intervalo y un fallo lo reinicia', () => {
    let c: Card | undefined
    c = schedule(c, true, now)
    expect(c).toMatchObject({ box: 1, due: now + DAY, reviews: 1, lapses: 0 })
    const t2 = now + DAY // el día que toca
    c = schedule(c, true, t2)
    expect(c.box).toBe(2)
    expect(c.due).toBe(t2 + 2 * DAY)
    const t3 = t2 + 2 * DAY
    c = schedule(c, false, t3)
    expect(c).toMatchObject({ box: 0, due: t3 + DAY / 2, lapses: 1, reviews: 3 })
  })

  it('practicar una línea que aún no toca no la sube de nivel; fallarla sí la reinicia', () => {
    const c: Card = { box: 3, due: now + 2 * DAY, reviews: 3, lapses: 0, last: now - DAY }
    const ok = schedule(c, true, now)
    expect(ok).toMatchObject({ box: 3, due: now + 2 * DAY, reviews: 4, last: now })
    expect(schedule(c, false, now)).toMatchObject({ box: 0, lapses: 1 })
  })

  it('cola: lo pendiente de repaso y todas las líneas nuevas, sin límite diario', () => {
    const lines = ['a', 'b', 'c', 'd', 'e', 'f']
    const cards: Record<string, Card> = {
      a: { box: 1, due: now - 1, reviews: 1, lapses: 0, last: now - DAY },
      b: { box: 2, due: now + DAY, reviews: 2, lapses: 0, last: now - DAY },
    }
    const q = dueQueue(lines, cards, now)
    expect(q.review).toEqual(['a'])
    expect(q.fresh).toEqual(['c', 'd', 'e', 'f'])
  })
})

describe('finales', () => {
  for (const e of ENDGAMES)
    it(`${e.name}: posición válida y mueves tú`, () => {
      const c = new Chess(e.fen)
      expect(c.turn()).toBe(e.color)
      expect(c.isGameOver()).toBe(false)
    })
})
