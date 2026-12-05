import { describe, expect, it } from 'vitest'
import { parentOf, restoreView, saveView } from './nav'

const MIN = 60 * 1000
const NOW = 1_800_000_000_000

describe('volver atrás', () => {
  it('cada pantalla vuelve a la que la contiene', () => {
    expect(parentOf({ name: 'puzzles', mode: 'train' })).toEqual({ name: 'train' })
    expect(parentOf({ name: 'puzzles', mode: 'review', gameId: 'g1' })).toEqual({ name: 'review', gameId: 'g1' })
    expect(parentOf({ name: 'openings' })).toEqual({ name: 'train' })
    expect(parentOf({ name: 'library' })).toEqual({ name: 'train' })
    expect(parentOf({ name: 'opening', id: 'italiana' })).toEqual({ name: 'library' })
    expect(parentOf({ name: 'punish' })).toEqual({ name: 'library' })
    expect(parentOf({ name: 'review', gameId: 'g1' })).toEqual({ name: 'games' })
    expect(parentOf({ name: 'play' })).toEqual({ name: 'home' })
    expect(parentOf({ name: 'settings' })).toEqual({ name: 'home' })
    expect(parentOf({ name: 'home' })).toBeNull()
    expect(parentOf({ name: 'friends' })).toBeNull()
  })
})

describe('volver donde estabas al reabrir la app', () => {
  it('reabre la última pantalla si hace menos de media hora', () => {
    const raw = saveView({ name: 'openings' }, NOW)
    expect(restoreView(raw, NOW + 10 * MIN)).toEqual({ name: 'openings' })
    expect(restoreView(raw, NOW + 31 * MIN)).toBeNull()
  })

  it('reabre una apertura de la biblioteca, pero no sin saber cuál', () => {
    expect(restoreView(saveView({ name: 'opening', id: 'italiana' }, NOW), NOW + MIN)).toEqual({ name: 'opening', id: 'italiana' })
    expect(restoreView(JSON.stringify({ v: { name: 'opening' }, at: NOW }), NOW + MIN)).toBeNull()
  })

  it('Puzzle Rush no se reabre: el reloj ya no tiene sentido', () => {
    expect(restoreView(saveView({ name: 'rush' }, NOW), NOW + MIN)).toBeNull()
  })

  it('ignora lo que no sabe leer', () => {
    expect(restoreView(null, NOW)).toBeNull()
    expect(restoreView('{roto', NOW)).toBeNull()
    expect(restoreView(JSON.stringify({ v: { name: 'nope' }, at: NOW }), NOW)).toBeNull()
    expect(restoreView(JSON.stringify({ v: { name: 'review' }, at: NOW }), NOW)).toBeNull()
  })
})
