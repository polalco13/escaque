// Lo que se saca de la biblioteca para entrenar: puzzles de «castiga el error», el veredicto de una jugada
// que no está en el libro y qué pasa con las aperturas en tus propias partidas.
import { Chess } from 'chess.js'
import { classify, TAG_LABEL, winPct } from './analysis'
import { LIBRARY, treeOf } from './library'
import { goodReplies, type Opening, type TreeNode } from './tree'
import type { GameRecord } from './store'

const sideAfter = (n: TreeNode) => n.fen.split(' ')[1] as 'w' | 'b'

// ——— Castiga el error ———

export type Punish = { op: Opening; node: TreeNode; parent: TreeNode; answers: TreeNode[]; color: 'w' | 'b' }

/** Todas las posiciones de la biblioteca justo después de un error conocido, con lo que lo castiga. */
export function punishPositions(): Punish[] {
  const out: Punish[] = []
  const seen = new Set<string>()
  for (const op of LIBRARY) {
    const walk = (parent: TreeNode) => {
      for (const n of parent.children) {
        const answers = goodReplies(n)
        if (n.mark === '?' && answers.length && !seen.has(n.fen)) {
          seen.add(n.fen)
          out.push({ op, node: n, parent, answers, color: sideAfter(n) })
        }
        walk(n)
      }
    }
    walk(treeOf(op))
  }
  return out
}

// ——— ¿Y si juego otra? ———

export type Verdict = { kind: 'good' | 'dubious' | 'bad'; label: string }

/** Juzga una jugada por lo que baja tu probabilidad de ganar (evaluaciones en centipeones, desde las blancas). */
export function verdictOf(bestCp: number, afterCp: number, mover: 'w' | 'b'): Verdict {
  const pov = mover === 'w' ? 1 : -1
  const tag = classify(winPct(pov * bestCp) - winPct(pov * afterCp))
  if (!tag) return { kind: 'good', label: 'Jugable' }
  if (tag === 'inaccuracy') return { kind: 'dubious', label: 'Imprecisa' }
  return { kind: 'bad', label: TAG_LABEL[tag] }
}

// ——— Tus aperturas en tus partidas ———

export type Finding = {
  gameId: string
  ts: number
  op: Opening
  /** La posición en la que tocaba jugar (antes de la jugada que se comenta). */
  node: TreeNode
  /** La jugada que se hizo, en SAN. */
  played: string
  /** left: te saliste del libro · fell: caíste en un error conocido · missed: no castigaste el error del rival · punished: lo castigaste. */
  kind: 'left' | 'fell' | 'missed' | 'punished'
}

export type Faced = { op: Opening; games: number; wins: number; losses: number; draws: number }

function movesOf(pgn: string): string[] | null {
  try {
    const c = new Chess()
    c.loadPgn(pgn)
    return c.history()
  } catch {
    return null
  }
}

/** La apertura de la biblioteca que más jugadas sigue la partida (tiene que llegar a sus jugadas definitorias). */
function matchOpening(moves: string[]) {
  let best: { op: Opening; path: TreeNode[] } | null = null
  for (const op of LIBRARY) {
    const path: TreeNode[] = [treeOf(op)]
    for (const san of moves) {
      const next = path[path.length - 1].children.find((c) => c.san === san)
      if (!next) break
      path.push(next)
    }
    const startLen = op.start.split(' ').length
    if (path.length - 1 < startLen || path[startLen].id !== op.start) continue
    if (!best || path.length > best.path.length) best = { op, path }
  }
  return best
}

export function bookReport(games: GameRecord[]): { faced: Faced[]; findings: Finding[] } {
  const faced = new Map<string, Faced>()
  const findings: Finding[] = []
  for (const g of [...games].sort((a, b) => b.ts - a.ts)) {
    const moves = movesOf(g.pgn)
    if (!moves) continue
    const m = matchOpening(moves)
    if (!m) continue
    const f = faced.get(m.op.id) ?? { op: m.op, games: 0, wins: 0, losses: 0, draws: 0 }
    f.games++
    if (g.result === 'win') f.wins++
    else if (g.result === 'loss') f.losses++
    else f.draws++
    faced.set(m.op.id, f)

    const add = (node: TreeNode, played: string, kind: Finding['kind']) =>
      findings.push({ gameId: g.id, ts: g.ts, op: m.op, node, played, kind })
    const { path } = m
    let handled = -1
    // Errores conocidos dentro del libro: los tuyos y los del rival (¿los castigaste?).
    for (let i = 1; i < path.length; i++) {
      const n = path[i]
      if (n.mark !== '?') continue
      const mover = sideAfter(path[i - 1])
      if (mover === g.color) {
        add(path[i - 1], n.san, 'fell')
        continue
      }
      const reply = moves[i]
      if (!reply) continue
      const answer = n.children.find((c) => c.san === reply)
      add(n, reply, answer && answer.mark !== '?' ? 'punished' : 'missed')
      handled = i
    }
    // Dónde se salió del libro: solo cuenta si fuiste tú y el libro tenía algo bueno que jugar.
    const last = path[path.length - 1]
    const dev = path.length - 1
    if (dev < moves.length && dev !== handled && sideAfter(last) === g.color && goodReplies(last).length)
      add(last, moves[dev], 'left')
  }
  const order: Faced[] = [...faced.values()].sort((a, b) => b.games - a.games)
  return { faced: order, findings }
}
