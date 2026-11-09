import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { GLOSSARY, PIECE_LESSONS, termsIn } from './learn'

describe('lecciones de piezas', () => {
  for (const l of PIECE_LESSONS)
    it(`${l.piece}: posición válida y todas las estrellas se pueden recoger`, () => {
      const c = new Chess(l.fen)
      expect(c.inCheck()).toBe(false)
      // Recorrido: desde la casilla de la pieza, cada estrella debe poder alcanzarse en una jugada
      // desde la anterior, sin dar jaque al rey rival.
      const start = c
        .board()
        .flat()
        .find((p) => p && p.color === 'w' && (l.id === 'rey' ? p.type === 'k' : p.type !== 'k'))!
      let from: string = start.square
      let fen = l.fen
      for (const t of l.targets) {
        const pos = new Chess(fen)
        const m = pos.moves({ verbose: true }).find((x) => x.from === from && x.to === t)
        expect(m, `${l.id}: ${from}→${t}`).toBeTruthy()
        pos.move(m!)
        expect(pos.inCheck(), `${l.id}: ${t} da jaque`).toBe(false)
        fen = pos.fen().replace(' b ', ' w ')
        from = t
      }
    })
})

describe('glosario', () => {
  it('reconoce los términos en una explicación', () => {
    const ids = termsIn('Tras Nf3, el rival juega una horquilla y dejas la dama sin defender.').map((t) => t.id)
    expect(ids).toEqual(expect.arrayContaining(['horquilla', 'colgada']))
    expect(termsIn('Juega tu plan.')).toEqual([])
  })

  it('los ids no se repiten', () => {
    expect(new Set(GLOSSARY.map((t) => t.id)).size).toBe(GLOSSARY.length)
  })
})
