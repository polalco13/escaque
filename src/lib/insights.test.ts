import { describe, expect, it } from 'vitest'
import { bookReport, punishPositions, verdictOf } from './insights'
import type { GameRecord } from './store'

const game = (id: string, pgn: string, color: 'w' | 'b', result: GameRecord['result'] = 'win', ts = 1): GameRecord => ({
  id,
  ts,
  color,
  result,
  reason: '',
  pgn,
  source: 'lichess',
})

describe('castiga el error', () => {
  const all = punishPositions()

  it('salen las posiciones justo después de un error conocido, con la jugada que lo castiga', () => {
    expect(all.length).toBeGreaterThan(20)
    const fried = all.find((p) => p.node.id === 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5')!
    expect(fried.op.id).toBe('italiana')
    expect(fried.answers.map((a) => a.san)).toEqual(['Nxf7'])
    expect(fried.color).toBe('w')
  })

  it('cada posición tiene al menos una respuesta y ninguna es un error', () => {
    for (const p of all) {
      expect(p.answers.length, p.node.id).toBeGreaterThan(0)
      for (const a of p.answers) expect(a.mark, a.id).not.toBe('?')
    }
  })

  it('no repite la misma posición', () => {
    expect(new Set(all.map((p) => p.node.fen)).size).toBe(all.length)
  })
})

describe('¿y si juego otra?', () => {
  it('juzga una jugada fuera del libro por lo que pierde', () => {
    // Evaluaciones desde las blancas: antes +0,30; después de la jugada de blancas.
    expect(verdictOf(30, 20, 'w').kind).toBe('good')
    expect(verdictOf(30, -60, 'w').kind).toBe('dubious')
    expect(verdictOf(30, -400, 'w')).toMatchObject({ kind: 'bad', label: 'Error grave' })
    // Para negras, una evaluación que sube es mala.
    expect(verdictOf(-30, 400, 'b').kind).toBe('bad')
    expect(verdictOf(-30, -20, 'b').kind).toBe('good')
  })
})

describe('tus aperturas en tus partidas', () => {
  it('reconoce la apertura y dónde te saliste del libro', () => {
    // Italiana con blancas: 4.Nc3 en vez de las del libro tras 3…Bc5.
    const r = bookReport([game('g1', '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Nc3 Nf6 5. d3 *', 'w', 'loss')])
    expect(r.faced[0]).toMatchObject({ op: { id: 'italiana' }, games: 1, losses: 1 })
    expect(r.findings).toHaveLength(1)
    expect(r.findings[0]).toMatchObject({ kind: 'left', played: 'Nc3', gameId: 'g1' })
    expect(r.findings[0].node.id).toBe('e4 e5 Nf3 Nc6 Bc4 Bc5')
  })

  it('avisa si caíste en una trampa conocida', () => {
    const r = bookReport([game('g2', '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 *', 'b', 'loss')])
    expect(r.findings[0]).toMatchObject({ kind: 'fell', played: 'Nxd5' })
  })

  it('distingue si castigaste o no el error del rival', () => {
    const punished = bookReport([game('g3', '1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nxe4 4. Qe2 Nf6 5. Nc6+ *', 'w')])
    // 3…Nxe4 solo es dudosa (?!): cuenta el error de verdad, 4…Nf6?.
    expect(punished.findings.map((f) => f.kind)).toEqual(['punished'])
    const missed = bookReport([game('g4', '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. d3 *', 'w')])
    expect(missed.findings).toHaveLength(1)
    expect(missed.findings[0]).toMatchObject({ kind: 'missed', played: 'd3' })
  })

  it('ignora partidas sin PGN válido o que no empiezan por ninguna apertura de la biblioteca', () => {
    const r = bookReport([game('x', 'basura', 'w'), game('y', '1. a3 e5 *', 'w')])
    expect(r.faced).toEqual([])
    expect(r.findings).toEqual([])
  })
})
