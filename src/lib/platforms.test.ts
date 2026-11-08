import { describe, expect, it } from 'vitest'
import {
  compareWith,
  headToHead,
  mainRating,
  parseChesscomGame,
  parseChesscomStats,
  parseLichessGame,
  parseLichessUser,
  type Profile,
} from './platforms'
import { phaseErrors } from './analysis'
import type { GameRecord } from './store'

const lichessUser = {
  perfs: {
    blitz: { games: 120, rating: 1450, rd: 60 },
    bullet: { games: 500, rating: 1300, rd: 70 },
    rapid: { games: 40, rating: 1520, rd: 80, prov: false },
    classical: { games: 0, rating: 1500, rd: 500, prov: true },
    puzzle: { games: 900, rating: 1900, rd: 70 },
  },
}

const chesscomStats = {
  chess_rapid: { last: { rating: 1180, rd: 55 }, record: { win: 60, loss: 50, draw: 5 } },
  chess_blitz: { last: { rating: 990, rd: 120 }, record: { win: 3, loss: 4, draw: 0 } },
  tactics: { highest: { rating: 2000 } },
}

const lichessGame = {
  id: 'abc123',
  variant: 'standard',
  speed: 'rapid',
  status: 'mate',
  createdAt: 1_700_000_000_000,
  winner: 'black',
  players: {
    white: { user: { id: 'marc', name: 'Marc' }, rating: 1500 },
    black: { user: { id: 'pol', name: 'Pol' }, rating: 1400 },
  },
  pgn: '1. e4 e5 *',
}

const chesscomGame = {
  uuid: 'u-1',
  url: 'https://www.chess.com/game/live/1',
  rules: 'chess',
  time_class: 'blitz',
  end_time: 1_700_000_000,
  white: { username: 'Pol_13', rating: 1000, result: 'resigned' },
  black: { username: 'MarcGM', rating: 1100, result: 'win' },
  pgn: '1. d4 d5 *',
}

describe('perfiles', () => {
  it('lee los ratings de Lichess, sin puzzles ni modos sin partidas', () => {
    const rs = parseLichessUser(lichessUser)
    expect(rs.map((r) => r.speed).sort()).toEqual(['blitz', 'bullet', 'rapid'])
    expect(rs.find((r) => r.speed === 'rapid')).toMatchObject({ rating: 1520, rd: 80, games: 40 })
  })

  it('lee los ratings de Chess.com y cuenta partidas con el récord', () => {
    const rs = parseChesscomStats(chesscomStats)
    expect(rs.find((r) => r.speed === 'rapid')).toMatchObject({ rating: 1180, games: 115, provisional: false })
    expect(rs.find((r) => r.speed === 'blitz')?.provisional).toBe(true)
  })

  it('el rating principal es el modo con más partidas, dejando la bala de lado', () => {
    expect(mainRating(parseLichessUser(lichessUser))?.speed).toBe('blitz')
    expect(mainRating([])).toBeNull()
  })
})

describe('partidas', () => {
  it('Lichess: color, resultado, rival y motivo desde tu punto de vista', () => {
    const g = parseLichessGame(lichessGame, 'Pol')!
    expect(g).toMatchObject({
      id: 'lichess:abc123',
      color: 'b',
      result: 'win',
      opponent: 'Marc',
      opponentRating: 1500,
      reason: 'Jaque mate',
      source: 'lichess',
    })
    expect(parseLichessGame({ ...lichessGame, winner: undefined, status: 'draw' }, 'pol')!.result).toBe('draw')
    expect(parseLichessGame({ ...lichessGame, variant: 'chess960' }, 'pol')).toBeNull()
    expect(parseLichessGame({ ...lichessGame, status: 'aborted' }, 'pol')).toBeNull()
    expect(parseLichessGame(lichessGame, 'otro')).toBeNull()
  })

  it('Chess.com: el resultado sale del campo result de cada jugador', () => {
    const g = parseChesscomGame(chesscomGame, 'pol_13')!
    expect(g).toMatchObject({ id: 'chesscom:u-1', color: 'w', result: 'loss', reason: 'Abandono', opponent: 'MarcGM' })
    expect(g.ts).toBe(1_700_000_000_000)
    const tablas = {
      ...chesscomGame,
      white: { ...chesscomGame.white, result: 'repetition' },
      black: { ...chesscomGame.black, result: 'repetition' },
    }
    expect(parseChesscomGame(tablas, 'pol_13')!.result).toBe('draw')
    expect(parseChesscomGame({ ...chesscomGame, rules: 'chess960' }, 'pol_13')).toBeNull()
  })
})

describe('comparación con amigos', () => {
  const marc: Profile = {
    account: { platform: 'lichess', username: 'marc' },
    ratings: [{ speed: 'rapid', rating: 1600, rd: 60, games: 300, provisional: false }],
    fetchedAt: 0,
  }

  it('compara en la misma plataforma y modo si tienes cuenta allí', () => {
    const yo: Profile = {
      account: { platform: 'lichess', username: 'pol' },
      ratings: [{ speed: 'rapid', rating: 1400, rd: 60, games: 20, provisional: false }],
      fetchedAt: 0,
    }
    const c = compareWith(marc, [yo], 900)!
    expect(c.exact).toBe(true)
    expect(c.gap).toBe(200)
    expect(c.scoreChance).toBeCloseTo(0.24, 2)
  })

  it('sin cuenta en esa plataforma usa tu Elo estimado y lo marca como aproximado', () => {
    const c = compareWith(marc, [], 1600)!
    expect(c.exact).toBe(false)
    expect(c.gap).toBe(0)
    expect(c.scoreChance).toBeCloseTo(0.5)
    expect(compareWith(marc, [], null)).toBeNull()
  })

  it('cuenta el cara a cara solo contra esa cuenta', () => {
    const base = { ts: 0, color: 'w', reason: '', pgn: '', source: 'lichess' } as const
    const games: GameRecord[] = [
      { ...base, id: '1', result: 'win', opponent: 'Marc' },
      { ...base, id: '2', result: 'loss', opponent: 'marc' },
      { ...base, id: '3', result: 'loss', opponent: 'marc' },
      { ...base, id: '4', result: 'win', opponent: 'otro' },
      { ...base, id: '5', result: 'draw', opponent: 'marc', source: 'chesscom' },
    ]
    expect(headToHead(games, marc.account)).toEqual({ win: 1, draw: 0, loss: 2 })
  })
})

describe('dónde pierdes', () => {
  it('cuenta errores por cada 10 jugadas tuyas en cada fase', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const endgame = '8/8/4k3/8/8/4K3/4P3/8 w - - 0 50'
    const mv = (fenBefore: string, ply: number, tag?: 'blunder' | 'inaccuracy', color: 'w' | 'b' = 'w') => ({
      ply, san: '', uci: '', color, fenBefore, bestUci: null, bestSan: null, loss: 0, tag,
    })
    const g: GameRecord = {
      id: 'x', ts: 0, color: 'w', result: 'loss', reason: '', pgn: '',
      analysis: {
        evals: [],
        accuracy: 50,
        counts: { inaccuracy: 0, mistake: 0, blunder: 0 },
        moves: [
          mv(start, 1, 'blunder'),
          mv(start, 3),
          mv(start, 2, 'blunder', 'b'), // del rival: no cuenta
          mv(endgame, 99, 'inaccuracy'), // imprecisión: no cuenta como error
          mv(endgame, 101, 'blunder'),
        ],
      },
    }
    const p = phaseErrors([g])
    expect(p.apertura).toEqual({ moves: 2, errors: 1, per10: 5 })
    expect(p.final).toEqual({ moves: 2, errors: 1, per10: 5 })
    expect(p['medio juego'].moves).toBe(0)
  })
})
