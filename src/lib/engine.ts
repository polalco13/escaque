// Envoltorio mínimo de Stockfish (WASM) en un Web Worker, hablando UCI.
export type EngineResult = {
  best: string | null
  /** centipeones desde el punto de vista de las blancas */
  cp: number
  /** Línea principal que calcula el motor (jugadas UCI). */
  pv: string[]
}

const MATE = 10000

export class Engine {
  private worker: Worker
  private handlers = new Set<(line: string) => void>()
  private chain: Promise<unknown>

  constructor() {
    this.worker = new Worker(`${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`)
    this.worker.onmessage = (e) => {
      const line = String(e.data)
      this.handlers.forEach((h) => h(line))
    }
    this.chain = this.waitFor('uciok', 'uci').then(() => this.waitFor('readyok', 'isready'))
  }

  private waitFor(token: string, command: string): Promise<string[]> {
    return new Promise((resolve) => {
      const lines: string[] = []
      const h = (line: string) => {
        lines.push(line)
        if (line.startsWith(token)) {
          this.handlers.delete(h)
          resolve(lines)
        }
      }
      this.handlers.add(h)
      this.worker.postMessage(command)
    })
  }

  /** Encadena las órdenes para que nunca se mezclen dos búsquedas. */
  private run<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.chain.then(fn)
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
  search(fen: string, go: string): Promise<EngineResult> {
    return this.run(async () => {
      this.worker.postMessage(`position fen ${fen}`)
      const lines = await this.waitFor('bestmove', `go ${go}`)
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

  terminate() {
    this.worker.terminate()
    this.handlers.clear()
  }
}

export const MATE_SCORE = MATE
