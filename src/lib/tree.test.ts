import { describe, expect, it } from 'vitest'
import { buildTree, goodReplies, judge, nodeAt, opponentChoices, parsePgn, pathOf, pickOpponent, type Opening } from './tree'

const OP: Opening = {
  id: 'prueba',
  name: 'Prueba',
  start: 'e4 e5',
  side: 'w',
  family: 'e4',
  freq: 3,
  summary: 'Resumen',
  plans: { w: 'Plan blancas', b: 'Plan negras' },
  lines: [
    { name: 'Principal', as: 'w', pgn: '1.e4 {Al centro.} e5 2.Nf3 Nc6 3.Bc4', idea: 'Idea 1' },
    { name: 'Error negro', as: 'w', kind: 'trap', pgn: '1.e4 e5 2.Nf3 f6? {Debilita el rey.} 3.Nxe5!', idea: 'Idea 2' },
    { name: 'Para negras', as: 'b', pgn: '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6', idea: 'Idea 3' },
  ],
}

describe('leer las líneas', () => {
  it('quita los números, guarda comentarios y marcas', () => {
    expect(parsePgn('1.e4 Nc6?! 2.d4!?')).toEqual([
      { san: 'e4', mark: '' },
      { san: 'Nc6', mark: '?!' },
      { san: 'd4', mark: '' },
    ])
    expect(parsePgn('1.e4 {Al centro.} e5 2.Nf3 f6?? {Mal.} 3.Nxe5! 3...Qe7')).toEqual([
      { san: 'e4', mark: '', note: 'Al centro.' },
      { san: 'e5', mark: '' },
      { san: 'Nf3', mark: '' },
      { san: 'f6', mark: '?', note: 'Mal.' },
      { san: 'Nxe5', mark: '!' },
      { san: 'Qe7', mark: '' },
    ])
  })

  it('un comentario puede ir al principio de la línea sin jugada', () => {
    expect(() => parsePgn('{Sin jugada} 1.e4')).toThrow()
  })
})

describe('árbol de variantes', () => {
  const root = buildTree(OP)

  it('junta las jugadas comunes y abre ramas donde las líneas se separan', () => {
    expect(root.children.map((c) => c.san)).toEqual(['e4'])
    const nf3 = nodeAt(root, 'e4 e5 Nf3')!
    expect(nf3.children.map((c) => c.san)).toEqual(['Nc6', 'f6'])
    expect(nodeAt(root, 'e4 e5 Nf3 Nc6')!.children.map((c) => c.san)).toEqual(['Bc4', 'Bb5'])
  })

  it('cada nodo sabe su posición, su jugada y qué líneas pasan por él', () => {
    const e4 = nodeAt(root, 'e4')!
    expect(e4.note).toBe('Al centro.')
    expect(e4.from).toBe('e2')
    expect(e4.to).toBe('e4')
    expect(e4.ply).toBe(1)
    expect(e4.lines).toEqual([0, 1, 2])
    expect(nodeAt(root, 'e4 e5 Nf3 f6 Nxe5')!.ends).toEqual([1])
    expect(nodeAt(root, 'e4 e5 Nf3 f6')!.mark).toBe('?')
  })

  it('una jugada ilegal rompe la construcción con el nombre de la línea', () => {
    const bad: Opening = { ...OP, lines: [{ name: 'Rota', as: 'w', pgn: '1.e4 e5 2.Ke3', idea: 'x' }] }
    expect(() => buildTree(bad)).toThrow(/Rota/)
  })

  it('el camino de una línea lleva a su último nodo', () => {
    expect(pathOf(OP, 2)).toBe('e4 e5 Nf3 Nc6 Bb5 a6')
  })
})

describe('practicar contra la app', () => {
  const root = buildTree(OP)

  it('tus jugadas buenas son las que no están marcadas como error', () => {
    const nf3 = nodeAt(root, 'e4 e5 Nf3')!
    expect(goodReplies(nf3).map((c) => c.san)).toEqual(['Nc6'])
  })

  it('el rival también juega errores, pero solo si después sabes qué hacer', () => {
    const nf3 = nodeAt(root, 'e4 e5 Nf3')!
    expect(opponentChoices(nf3).map((c) => c.san)).toEqual(['Nc6', 'f6'])
    // Elegir con un número aleatorio fijo da siempre lo mismo.
    expect(pickOpponent(nf3, () => 0)!.san).toBe('Nc6')
    expect(pickOpponent(nf3, () => 0.999)!.san).toBe('f6')
  })

  it('tu jugada puede ser del libro, un error conocido o algo que no está en el árbol', () => {
    const nf3 = nodeAt(root, 'e4 e5 Nf3')!
    expect(judge(nf3, 'b8', 'c6')).toMatchObject({ kind: 'good', node: { san: 'Nc6' } })
    expect(judge(nf3, 'f7', 'f6')).toMatchObject({ kind: 'mistake', node: { san: 'f6' } })
    expect(judge(nf3, 'd7', 'd6')).toEqual({ kind: 'offbook' })
  })

  it('al final de la rama no hay jugada que elegir', () => {
    expect(pickOpponent(nodeAt(root, 'e4 e5 Nf3 Nc6 Bc4')!, () => 0)).toBeNull()
  })
})
