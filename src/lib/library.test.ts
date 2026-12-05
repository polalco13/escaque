import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { LIBRARY, libLine, libLineId, openingById, sessionLines, treeOf } from './library'
import { nodeAt, parsePgn, slug, type TreeNode } from './tree'
import { schedule, todayQueue } from './openings'

const walk = (n: TreeNode, f: (n: TreeNode) => void) => {
  f(n)
  n.children.forEach((c) => walk(c, f))
}

describe('biblioteca de aperturas', () => {
  it('todas las jugadas de todas las líneas son legales', () => {
    for (const op of LIBRARY) expect(() => treeOf(op), op.name).not.toThrow()
  })

  it('las jugadas que definen cada apertura existen en su árbol', () => {
    for (const op of LIBRARY) expect(nodeAt(treeOf(op), op.start), op.name).not.toBeNull()
    for (const op of LIBRARY) for (const idea of op.ideas ?? []) expect(nodeAt(treeOf(op), idea.at), `${op.name}: ${idea.title}`).not.toBeNull()
  })

  it('ids de aperturas y de líneas únicos', () => {
    expect(new Set(LIBRARY.map((o) => o.id)).size).toBe(LIBRARY.length)
    for (const op of LIBRARY) expect(new Set(op.lines.map((l) => slug(l.name))).size, op.name).toBe(op.lines.length)
  })

  it('cada línea tiene idea y al menos una jugada del bando que la aprende', () => {
    for (const op of LIBRARY)
      for (const l of op.lines) {
        expect(l.idea.length, l.name).toBeGreaterThan(10)
        const n = parsePgn(l.pgn).length
        expect(n, l.name).toBeGreaterThanOrEqual(l.as === 'w' ? 1 : 2)
      }
  })

  it('en una trampa, el error es del rival y el remate es tuyo', () => {
    for (const op of LIBRARY)
      for (const l of op.lines.filter((x) => x.kind === 'trap')) {
        const steps = parsePgn(l.pgn)
        const errors = steps.map((s, i) => ({ ...s, i })).filter((s) => s.mark === '?')
        expect(errors.length, l.name).toBeGreaterThan(0)
        // Los errores son jugadas del rival (ply par = blancas).
        for (const e of errors) expect(e.i % 2 === 0 ? 'w' : 'b', `${l.name}: ${e.san}`).not.toBe(l.as)
        // La línea acaba con una jugada tuya.
        expect((steps.length - 1) % 2 === 0 ? 'w' : 'b', l.name).toBe(l.as)
      }
  })

  it('ninguna línea recomienda al bando que aprende una jugada marcada como error', () => {
    for (const op of LIBRARY)
      op.lines.forEach((l) => {
        parsePgn(l.pgn).forEach((s, i) => {
          if (s.mark === '?') expect(i % 2 === 0 ? 'w' : 'b', `${l.name}: ${s.san}`).not.toBe(l.as)
        })
      })
  })

  it('las líneas que acaban en mate acaban de verdad en mate', () => {
    for (const op of LIBRARY)
      walk(treeOf(op), (n) => {
        if (n.san.endsWith('#')) expect(new Chess(n.fen).isCheckmate(), n.id).toBe(true)
      })
  })

  it('una línea de la biblioteca se puede repasar como las del repertorio', () => {
    const op = openingById('italiana')!
    const id = libLineId(op, 'Trampa de Légal')
    const info = libLine(id)!
    expect(info.color).toBe('w')
    expect(info.trap).toBe(true)
    expect(info.line.moves.slice(0, 4)).toEqual(['e4', 'e5', 'Nf3', 'd6'])
    expect(info.line.moves).toContain('Bxd1')
    expect(libLine('lib:nada:x')).toBeNull()
  })

  it('las líneas de la biblioteca que añades entran en el repaso de hoy', () => {
    const op = openingById('pastor')!
    const id = libLineId(op, 'Defensa contra 2.Qh5')
    const now = 1_800_000_000_000
    const card = { ...schedule(undefined, true, now - 10 * 86_400_000), due: now - 1 }
    const q = todayQueue([], { [id]: card }, now)
    expect(q.review).toContain(id)
    // Una tarjeta de una línea que ya no existe no rompe nada.
    expect(todayQueue([], { 'lib:borrada:x': card }, now).review).toEqual([])
  })
})

describe('sesión de estudio', () => {
  const kid = openingById('india-rey')!

  it('trae primero las líneas de negras que aún no sabes, sin trampas', () => {
    const items = sessionLines(kid, {})
    expect(items).toHaveLength(4)
    expect(items.every((i) => i.learn)).toBe(true)
    for (const i of items) expect(libLine(i.id)?.color, i.id).toBe('b')
  })

  it('salta las que ya están en el repaso y, si las sabes todas, las repasa', () => {
    const first = sessionLines(kid, {})
    const cards = Object.fromEntries(first.map((i) => [i.id, {}]))
    const second = sessionLines(kid, cards)
    expect(second.some((i) => cards[i.id])).toBe(false)
    const all = Object.fromEntries(kid.lines.map((l) => [libLineId(kid, l.name), {}]))
    expect(sessionLines(kid, all).every((i) => !i.learn)).toBe(true)
  })

  it('las tarjetas de repaso que ya existían siguen encontrando su línea', () => {
    for (const id of ['lib:india-rey:clasica', 'lib:india-rey:fianchetto-blanco', 'lib:india-rey:samisch-5-f3']) expect(libLine(id), id).not.toBeNull()
  })

  it('la India de Rey tiene ideas, líneas y errores de blancas que castigar', () => {
    expect(kid.ideas?.length).toBeGreaterThanOrEqual(4)
    expect(kid.lines.filter((l) => l.as === 'b').length).toBeGreaterThanOrEqual(10)
  })
})
