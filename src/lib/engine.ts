// Envoltorio mínimo de Stockfish (WASM) en un Web Worker, hablando UCI.
export type EngineResult = {
  best: string | null
  /** centipeones desde el punto de vista de las blancas */
  cp: number
  /** Línea principal que calcula el motor (jugadas UCI). */
  pv: string[]
  /** true si la búsqueda se saltó porque ya nadie la esperaba. */
  skipped?: boolean
}

export class EngineError extends Error {}

type SearchOptions = {
  /** Se comprueba justo antes de empezar: si devuelve true, la búsqueda no se hace. */
  skip?: () => boolean
  /** Tiempo máximo desde que empieza la búsqueda (no desde que se pidió). */
  timeoutMs?: number
}

const MATE = 10000

export type Candidate = { uci: string; cp: number }

/**
 * Las mejores jugadas de una búsqueda con MultiPV, de la mejor a la peor, con su evaluación desde las blancas.
 * Se queda con la última línea de cada «multipv N» (la de más profundidad).
 */
export function parseMultiPv(lines: string[], whiteToMove: boolean): Candidate[] {
  const byRank = new Map<number, Candidate>()
  for (const line of lines) {
    const m = line.match(/ multipv (\d+).*? score (cp|mate) (-?\d+).*? pv (\S+)/)
    if (!m || / (lowerbound|upperbound)/.test(line)) continue
    const n = Number(m[3])
    const cp = m[2] === 'cp' ? n : n > 0 ? MATE - n : -MATE - n
    byRank.set(Number(m[1]), { uci: m[4], cp: whiteToMove ? cp : -cp })
  }
  return [...byRank.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c)
}

export class Engine {
  private worker: Worker
  private handlers = new Set<(line: string) => void>()
  private chain: Promise<unknown>
  private dead = false
  /** Esperas en curso: al cerrar el motor con `fail`, se les avisa. */
  private failers = new Set<(e: Error) => void>()

  constructor() {
    this.worker = new Worker(`${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`)
    this.worker.onmessage = (e) => {
      const line = String(e.data)
      this.handlers.forEach((h) => h(line))
    }
    this.chain = this.waitFor('uciok', 'uci').then(() => this.waitFor('readyok', 'isready'))
  }

  private waitFor(token: string, command: string, timeoutMs?: number): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const lines: string[] = []
      let timer: ReturnType<typeof setTimeout> | undefined
      const done = () => {
        clearTimeout(timer)
        this.handlers.delete(h)
        this.failers.delete(fail)
      }
      const fail = (e: Error) => {
        done()
        reject(e)
      }
      const h = (line: string) => {
        lines.push(line)
        if (line.startsWith(token)) {
          done()
          resolve(lines)
        }
      }
      if (timeoutMs) timer = setTimeout(() => fail(new EngineError('timeout')), timeoutMs)
      this.handlers.add(h)
      this.failers.add(fail)
      this.worker.postMessage(command)
    })
  }

  /** Encadena las órdenes para que nunca se mezclen dos búsquedas. */
  private run<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.chain.then(() => {
      if (this.dead) throw new EngineError('terminated')
      return fn()
    })
    this.chain = p.catch(() => undefined)
    return p
  }

  configure(options: Record<string, string | number | boolean>) {
    return this.run(async () => {
      for (const [k, v] of Object.entries(options)) this.worker.postMessage(`setoption name ${k} value ${v}`)
      this.worker.postMessage('ucinewgame')
      await this.waitFor('readyok', 'isready')
    })
  }

  /** go: por ejemplo "depth 12" o "movetime 500". */
  search(fen: string, go: string, opts: SearchOptions = {}): Promise<EngineResult> {
    return this.run(async () => {
      if (opts.skip?.()) return { best: null, cp: 0, pv: [], skipped: true }
      this.worker.postMessage(`position fen ${fen}`)
      const lines = await this.waitFor('bestmove', `go ${go}`, opts.timeoutMs)
      const best = lines[lines.length - 1].split(' ')[1]
      let cp = 0
      let pv: string[] = []
      for (let i = lines.length - 1; i >= 0; i--) {
        const m = lines[i].match(/ score (cp|mate) (-?\d+)/)
        if (!m) continue
        const n = Number(m[2])
        cp = m[1] === 'cp' ? n : n > 0 ? MATE - n : -MATE - n
        pv = lines[i].match(/ pv (.+)$/)?.[1].trim().split(/\s+/) ?? []
        break
      }
      const whiteToMove = fen.split(' ')[1] === 'w'
      return { best: best && best !== '(none)' ? best : null, cp: whiteToMove ? cp : -cp, pv }
    })
  }

  /** Las `n` mejores jugadas (MultiPV). Deja el motor como estaba (una sola línea). */
  searchMulti(fen: string, go: string, n: number, opts: SearchOptions = {}): Promise<Candidate[]> {
    return this.run(async () => {
      if (opts.skip?.()) return []
      this.worker.postMessage(`setoption name MultiPV value ${n}`)
      this.worker.postMessage(`position fen ${fen}`)
      try {
        const lines = await this.waitFor('bestmove', `go ${go}`, opts.timeoutMs)
        return parseMultiPv(lines, fen.split(' ')[1] === 'w')
      } finally {
        if (!this.dead) this.worker.postMessage('setoption name MultiPV value 1')
      }
    })
  }

  /**
   * Cierra el motor. Por defecto las búsquedas pendientes se quedan sin respuesta (quien lo cierra ya no las espera).
   * Con `fail`, se rechazan, para que quien espera pueda reintentar con otro motor.
   */
  terminate(opts: { fail?: boolean } = {}) {
    this.dead = true
    this.worker.terminate()
    this.handlers.clear()
    if (opts.fail) [...this.failers].forEach((f) => f(new EngineError('terminated')))
    else this.failers.clear()
  }
}

export const MATE_SCORE = MATE
