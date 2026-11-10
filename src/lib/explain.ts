// «¿Por qué?» sin IA: explicaciones a partir de lo que calcula Stockfish y de reglas de ajedrez.
import { Chess, type Move, type Square } from 'chess.js'
import { winPct } from './analysis'
import { MATE_SCORE, type Engine } from './engine'

export type Motif = 'mate' | 'draw' | 'fork' | 'hanging' | 'loses' | 'missed' | 'positional'
export type Explanation = { motif: Motif; text: string; rule: string; line?: string }

type Line = { cp: number; pv: string[] }

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const NAME: Record<string, string> = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' }
const ART: Record<string, string> = { p: 'el', n: 'el', b: 'el', r: 'la', q: 'la', k: 'el' }
/** Pronombre de objeto: «lo captura» / «la captura». */
const PRON: Record<string, string> = { p: 'lo', n: 'lo', b: 'lo', r: 'la', q: 'la', k: 'lo' }
const TYPES = ['q', 'r', 'b', 'n', 'p'] as const

const RULES: Record<Motif, string> = {
  mate: 'Antes de cada jugada, mira los jaques que puede darte el rival, sobre todo cerca de tu rey.',
  draw: 'Con mucha ventaja, antes de mover comprueba que el rey rival tiene alguna casilla libre.',
  fork: 'Vigila las casillas desde donde un caballo o un peón del rival puede atacar dos piezas a la vez.',
  hanging: 'Antes de mover, comprueba que la pieza no se queda sin defender en su nueva casilla.',
  loses: 'Antes de mover, piensa qué capturas y qué jaques tendrá el rival en la jugada siguiente.',
  missed: 'En cada jugada, busca primero jaques, capturas y amenazas: a veces el rival te regala algo.',
  positional: 'En la apertura: desarrolla caballos y alfiles, controla el centro y enroca pronto.',
}
const POSITIONAL_LATER = 'Cuando no hay nada que capturar, busca la pieza que peor está y mejórala.'

const mateIn = (cp: number) => (Math.abs(cp) >= MATE_SCORE - 200 ? MATE_SCORE - Math.abs(cp) : null)
const piece = (t: string) => `${ART[t]} ${NAME[t]}`
const toMove = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })

function material(c: Chess, color: 'w' | 'b') {
  let n = 0
  for (const row of c.board()) for (const p of row) if (p) n += (p.color === color ? 1 : -1) * VALUE[p.type]
  return n
}

function counts(c: Chess, color: 'w' | 'b') {
  const n: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 }
  for (const row of c.board()) for (const p of row) if (p && p.color === color && p.type !== 'k') n[p.type]++
  return n
}

/**
 * Balance neto entre dos posiciones, por tipo de pieza, desde tu lado: lo que has ganado de más
 * (positivo) o perdido de más (negativo). Si se cambian las damas, la dama no cuenta.
 */
function netPiece(from: Chess, to: Chess, me: 'w' | 'b', want: 'won' | 'lost') {
  const opp = me === 'w' ? 'b' : 'w'
  const [m0, m1, o0, o1] = [counts(from, me), counts(to, me), counts(from, opp), counts(to, opp)]
  for (const t of TYPES) {
    const d = o0[t] - o1[t] - (m0[t] - m1[t]) // > 0: ganaste piezas de este tipo
    if (want === 'won' ? d > 0 : d < 0) return t
  }
  return null
}

/**
 * Juega una línea UCI. Con `quiet`, sigue más allá de `max` mientras la última jugada sea una captura
 * o un jaque (hasta 10), para medir el material cuando el cambio de piezas ha terminado.
 */
function playLine(fen: string, uci: string[], max = 6, quiet = false) {
  const c = new Chess(fen)
  const moves: Move[] = []
  for (let i = 0; i < Math.min(uci.length, quiet ? 10 : max); i++) {
    if (i >= max) {
      const last = moves.at(-1)
      if (!last || (!last.captured && !c.inCheck())) break
    }
    try {
      moves.push(c.move(toMove(uci[i])))
    } catch {
      break
    }
  }
  return { c, moves }
}

function sanLine(fen: string, moves: Move[]) {
  const c = new Chess(fen)
  const parts: string[] = []
  for (const m of moves) {
    const n = c.moveNumber()
    const white = c.turn() === 'w'
    c.move(m.san)
    parts.push(white ? `${n}. ${m.san}` : parts.length ? m.san : `${n}... ${m.san}`)
  }
  return parts.join(' ')
}

export const lineToSan = (fen: string, uci: string[], max = 6) => sanLine(fen, playLine(fen, uci, max).moves)

/** ¿La pieza que acaba de mover ataca a la vez a dos piezas valiosas del otro bando (o a su rey y otra)? */
function forkTargets(c: Chess, m: Move) {
  const victim = m.color === 'w' ? 'b' : 'w'
  const targets: { square: string; type: string }[] = []
  for (const row of c.board())
    for (const p of row) {
      if (!p || p.color !== victim) continue
      if (p.type !== 'k' && VALUE[p.type] < 3) continue
      if (c.attackers(p.square as Square, m.color).includes(m.to as Square)) targets.push({ square: p.square, type: p.type })
    }
  return targets.length >= 2 ? targets : null
}

/**
 * Explica una jugada tuya con los datos del motor: antes (mejor línea) y después (respuesta del rival).
 * Devuelve null si no hay nada claro que explicar (p. ej. Stockfish prefiere tu misma jugada).
 */
export function explainMove(i: {
  fenBefore: string
  playedUci: string
  userColor: 'w' | 'b'
  best: Line
  after: Line
  /** En un puzzle que aún puedes reintentar: explica por qué falla tu jugada sin decir cuál era la buena. */
  hideBest?: boolean
}): Explanation | null {
  const me = i.userColor
  const pov = me === 'w' ? 1 : -1
  const start = new Chess(i.fenBefore)
  const c0 = new Chess(i.fenBefore)
  const played = c0.move(toMove(i.playedUci))
  const fenAfter = c0.fen()
  const reply = playLine(fenAfter, i.after.pv, 5, true)
  const replySan = sanLine(fenAfter, reply.moves)
  const bestRun = playLine(i.fenBefore, i.best.pv, 5, true)
  const bestSan = bestRun.moves[0]?.san ?? null
  const bestLine = sanLine(i.fenBefore, bestRun.moves)
  const same = !bestSan || bestSan === played.san
  const better = same || i.hideBest ? '' : ` Era mejor ${bestSan}.`

  const base = material(start, me)
  const lossAfter = base - material(reply.c, me)
  const gainBest = material(bestRun.c, me) - base
  /** Cuánto material de más te daba la mejor línea frente a la tuya. */
  const rel = material(bestRun.c, me) - material(reply.c, me)

  // 1. Tablas sin querer: ahogado o sin material para dar mate.
  if (c0.isStalemate())
    return {
      motif: 'draw',
      text: `Con ${played.san} el rey rival queda ahogado: no está en jaque y no puede mover, así que es tablas.${better}`,
      rule: RULES.draw,
    }
  if (c0.isInsufficientMaterial())
    return {
      motif: 'draw',
      text: `Tras ${played.san} ya no queda material para dar mate: la partida acaba en tablas.${better}`,
      rule: RULES.draw,
    }

  // 2. Te dan mate.
  const mAfter = mateIn(i.after.cp)
  if (mAfter !== null && pov * i.after.cp < 0)
    return {
      motif: 'mate',
      text: `Tras ${played.san}, el rival tiene mate en ${mAfter}: ${replySan}.${better}`,
      rule: RULES.mate,
      line: replySan,
    }

  const first = reply.moves[0]
  // Solo hablamos de pérdidas que tu jugada provoca (no de las que ya no se podían evitar).
  const avoidable = lossAfter >= 1 && rel >= 1

  // 3. Horquilla: la primera respuesta del rival ataca dos piezas a la vez y acaba ganando material.
  if (first && lossAfter >= 2 && rel >= 2) {
    const c1 = new Chess(fenAfter)
    c1.move(first.san)
    const targets = forkTargets(c1, first)
    if (targets) {
      const names = targets
        .sort((a, b) => (a.type === 'k' ? -1 : b.type === 'k' ? 1 : VALUE[b.type] - VALUE[a.type]))
        .map((t) => `${piece(t.type)} de ${t.square}`)
      const lost = netPiece(start, reply.c, me, 'lost')
      return {
        motif: 'fork',
        text: `Tras ${played.san}, el rival juega ${first.san}: una horquilla de ${NAME[first.piece]} que ataca a la vez ${names.slice(0, 2).join(' y ')}.${lost ? ` Acabas perdiendo ${piece(lost)}.` : ''}${better}`,
        rule: RULES.fork,
        line: replySan,
      }
    }
  }

  // 4. Pieza colgada: el rival captura enseguida algo que vale la mayor parte de lo que pierdes.
  if (first?.captured && avoidable && VALUE[first.captured] >= Math.min(lossAfter, 3)) {
    const own = first.to === played.to
    // Captura al paso: el peón capturado no estaba en la casilla de destino.
    const where = first.flags.includes('e') ? played.to : first.to
    const t = first.captured
    return {
      motif: 'hanging',
      text: own
        ? `Dejas ${piece(t)} en ${played.to} sin defender: el rival ${PRON[t]} captura con ${first.san}${lossAfter > VALUE[t] ? '' : ` y pierdes ${lossAfter} ${lossAfter === 1 ? 'punto' : 'puntos'} de material`}.${better}`
        : `Tu jugada deja ${piece(t)} de ${where} sin defender: el rival ${PRON[t]} captura con ${first.san}.${better}`,
      rule: RULES.hanging,
      line: replySan,
    }
  }

  // 5. Pierdes material más adelante en la línea.
  if (avoidable) {
    const lost = netPiece(start, reply.c, me, 'lost')
    return {
      motif: 'loses',
      text: `Tras ${played.san}, el rival sigue con ${replySan} y ${lost ? `te gana ${piece(lost)}` : `pierdes ${lossAfter} puntos de material`}.${better}`,
      rule: RULES.loses,
      line: replySan,
    }
  }

  // 6. Oportunidad perdida: la mejor jugada daba mate o ganaba material que tú no ganaste.
  const mBest = mateIn(i.best.cp)
  if (mBest !== null && pov * i.best.cp > 0 && !same)
    return i.hideBest
      ? { motif: 'missed', text: `Tu jugada no pierde nada, pero dejas escapar un mate en ${mBest}.`, rule: RULES.missed }
      : { motif: 'missed', text: `Tenías mate en ${mBest}: ${bestLine}.`, rule: RULES.missed, line: bestLine }
  if (gainBest >= 2 && rel >= 2 && !same) {
    const won = netPiece(start, bestRun.c, me, 'won')
    if (i.hideBest)
      return {
        motif: 'missed',
        text: `Tu jugada no pierde nada, pero podías ganar ${won ? piece(won) : `${gainBest} puntos de material`}.`,
        rule: RULES.missed,
      }
    return {
      motif: 'missed',
      text: `Podías ganar ${won ? piece(won) : `${gainBest} puntos de material`} con ${bestSan}${bestRun.moves.length > 1 ? ` (${bestLine})` : ''}.`,
      rule: RULES.missed,
      line: bestLine,
    }
  }

  // 7. Sin material en juego: la idea de la mejor jugada (si de verdad es mejor).
  const drop = Math.round(winPct(pov * i.best.cp) - winPct(pov * i.after.cp))
  // Sin la jugada buena no queda nada que contar: la idea es precisamente esa jugada.
  if (same || drop < 2 || i.hideBest) return null
  const opening = start.moveNumber() <= 12
  const intro =
    lossAfter >= 1
      ? 'El material que pierdes no se podía evitar, pero había una jugada mejor.'
      : `No pierdes material, pero tu posición empeora (−${drop}% de probabilidad de ganar).`
  return {
    motif: 'positional',
    text: `${intro} Stockfish prefiere ${bestSan}: ${idea(opening, bestRun.moves[0])}.`,
    rule: opening ? RULES.positional : POSITIONAL_LATER,
    line: bestLine,
  }
}

/** La idea de una jugada en palabras sencillas. */
function idea(opening: boolean, m: Move | undefined) {
  if (!m) return 'mejora tu posición'
  if (m.san.startsWith('O-O')) return 'enrocar y poner tu rey a salvo'
  if (m.san.includes('+')) return 'dar jaque y obligar al rival a responder'
  if (m.captured) return `capturar ${piece(m.captured)}`
  const backRank = m.color === 'w' ? '1' : '8'
  if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === backRank) return `desarrollar ${piece(m.piece)} y meterlo en juego`
  if (m.piece === 'p' && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(m.to)) return 'ocupar el centro con un peón'
  if (opening && m.piece === 'q') return 'activar la dama, aunque sin exponerla'
  if (m.piece === 'r') return 'activar la torre'
  if (m.piece === 'k') return 'mejorar la posición del rey'
  return `mejorar ${piece(m.piece)}`
}

/**
 * Calcula con Stockfish lo necesario y devuelve la explicación.
 * Devuelve undefined si ya nadie la espera (`stale`): así no se gastan búsquedas.
 */
export async function explainWithEngine(
  engine: Engine,
  fenBefore: string,
  playedUci: string,
  userColor: 'w' | 'b',
  stale: () => boolean = () => false,
  /** La mejor jugada que ya ha visto el usuario: la explicación usa esa misma (y no otra igual de buena). */
  knownBest?: string | null,
  timeoutMs?: number,
  hideBest?: boolean,
) {
  const opts = { skip: stale, timeoutMs }
  const best = await engine.search(fenBefore, knownBest ? `depth 14 searchmoves ${knownBest}` : 'depth 14', opts)
  if (best.skipped) return undefined
  const c = new Chess(fenBefore)
  c.move(toMove(playedUci))
  const after = c.isGameOver() ? { cp: 0, pv: [] } : await engine.search(c.fen(), 'depth 14', opts)
  if ('skipped' in after && after.skipped) return undefined
  return explainMove({ fenBefore, playedUci, userColor, best, after, hideBest })
}
