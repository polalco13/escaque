// «¿Por qué?»: datos del motor + explicación en palabras de Claude (vía el Worker).
import { Chess } from 'chess.js'
import { winPct } from './analysis'
import type { Engine } from './engine'

/** Lo que el motor sabe de una jugada. Claude solo explica esto: no calcula variantes propias. */
export type Facts = {
  fen: string
  side: 'blancas' | 'negras'
  played: string
  best: string | null
  /** Línea recomendada (SAN con números). */
  bestLine: string
  /** Lo que haría el rival tras tu jugada (SAN con números). */
  reply: string
  /** Probabilidad de ganar (%) antes y después de tu jugada, desde tu lado. */
  winBefore: number
  winAfter: number
  /** Material (peón 1, pieza menor 3, torre 5, dama 9) desde tu lado, ahora y al final de la línea del rival. */
  materialNow: number
  materialAfterReply: number
}

export type Explanation = { explicacion: string; regla: string }

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

function material(fen: string, color: 'w' | 'b') {
  let n = 0
  for (const row of new Chess(fen).board()) for (const p of row) if (p) n += (p.color === color ? 1 : -1) * VALUES[p.type]
  return n
}

/**
 * Juega una línea UCI y devuelve la SAN con números de jugada y la posición final.
 * Con `quiet`, sigue más allá de `max` mientras la última jugada sea una captura o un jaque
 * (hasta 10), para no cortar a mitad de un cambio de piezas.
 */
function playLine(fen: string, uci: string[], max = 6, quiet = false) {
  const c = new Chess(fen)
  const parts: string[] = []
  for (let i = 0; i < Math.min(uci.length, quiet ? 10 : max); i++) {
    const u = uci[i]
    if (i >= max) {
      const last = c.history({ verbose: true }).at(-1)
      if (!last || (!last.captured && !c.inCheck())) break
    }
    const n = c.moveNumber()
    const white = c.turn() === 'w'
    try {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
      parts.push(white ? `${n}. ${m.san}` : parts.length ? m.san : `${n}... ${m.san}`)
    } catch {
      break
    }
  }
  return { san: parts.join(' '), fen: c.fen() }
}

export const lineToSan = (fen: string, uci: string[], max = 6) => playLine(fen, uci, max).san

export function buildFacts(i: {
  fenBefore: string
  playedUci: string
  best: { cp: number; pv: string[] }
  after: { cp: number; pv: string[] }
  userColor: 'w' | 'b'
}): Facts {
  const c = new Chess(i.fenBefore)
  const m = c.move({ from: i.playedUci.slice(0, 2), to: i.playedUci.slice(2, 4), promotion: i.playedUci[4] })
  const fenAfter = c.fen()
  const pov = i.userColor === 'w' ? 1 : -1
  const reply = playLine(fenAfter, i.after.pv, 5, true)
  const bestFirst = i.best.pv[0]
  return {
    fen: i.fenBefore,
    side: i.userColor === 'w' ? 'blancas' : 'negras',
    played: m.san,
    best: bestFirst ? (playLine(i.fenBefore, [bestFirst], 1).san.split(' ').at(-1) ?? null) : null,
    bestLine: lineToSan(i.fenBefore, i.best.pv, 6),
    reply: reply.san,
    winBefore: Math.round(winPct(pov * i.best.cp)),
    winAfter: Math.round(winPct(pov * i.after.cp)),
    materialNow: material(i.fenBefore, i.userColor),
    materialAfterReply: material(reply.fen, i.userColor),
  }
}

/** Calcula con Stockfish lo necesario para explicar una jugada. */
export async function engineFacts(engine: Engine, fenBefore: string, playedUci: string, userColor: 'w' | 'b') {
  const best = await engine.search(fenBefore, 'depth 14')
  const c = new Chess(fenBefore)
  c.move({ from: playedUci.slice(0, 2), to: playedUci.slice(2, 4), promotion: playedUci[4] })
  const after = await engine.search(c.fen(), 'depth 14')
  return buildFacts({ fenBefore, playedUci, best, after, userColor })
}

export const explainKey = (fen: string, uci: string) => `${fen}|${uci}`

const memory = new Map<string, Explanation>()

export class ExplainError extends Error {}

/** Pide la explicación al Worker. Hace falta tener la nube activada (el código identifica tu cuota diaria). */
export async function fetchExplanation(code: string, facts: Facts, uci: string): Promise<Explanation> {
  const key = explainKey(facts.fen, uci)
  const cached = memory.get(key)
  if (cached) return cached
  const r = await fetch('/api/explain', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${code}` },
    body: JSON.stringify({ facts, uci }),
    signal: AbortSignal.timeout(60_000),
  })
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw new ExplainError(body.error ?? 'No se ha podido generar la explicación.')
  memory.set(key, body as Explanation)
  return body as Explanation
}
