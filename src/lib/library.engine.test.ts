// Revisión de la biblioteca con Stockfish (lenta, no va en `npm test`):
//   ENGINE=1 npx vitest run src/lib/library.engine.test.ts   (ONLY=india-rey para una sola apertura)
// Señala jugadas recomendadas que pierden mucho, «errores» que no lo son y trampas que no ganan.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { describe, expect, it } from 'vitest'
import { LIBRARY, treeOf } from './library'
import { parsePgn, type TreeNode } from './tree'

const DEPTH = Number(process.env.DEPTH ?? 14)

function engine() {
  const p = spawn('node', ['node_modules/stockfish/bin/stockfish-19-lite-single.js'])
  const rl = createInterface({ input: p.stdout })
  let waiter: ((l: string) => void) | null = null
  rl.on('line', (l) => waiter?.(l))
  const send = (c: string) => p.stdin.write(c + '\n')
  send('uci')
  send('setoption name Hash value 64')
  const cache = new Map<string, number>()
  /** Evaluación en centipeones desde el punto de vista del bando que mueve. */
  const evalFen = (fen: string) =>
    new Promise<number>((resolve) => {
      const hit = cache.get(fen)
      if (hit !== undefined) return resolve(hit)
      let score = 0
      waiter = (l) => {
        const m = l.match(/score (cp|mate) (-?\d+)/)
        if (m) score = m[1] === 'cp' ? Number(m[2]) : Math.sign(Number(m[2]) || -1) * 10000
        if (l.startsWith('bestmove')) {
          cache.set(fen, score)
          resolve(score)
        }
      }
      send(`position fen ${fen}`)
      send(`go depth ${DEPTH}`)
    })
  return { evalFen, quit: () => p.kill() }
}

const sideOf = (fen: string) => fen.split(' ')[1] as 'w' | 'b'

describe.skipIf(!process.env.ENGINE)('biblioteca revisada con Stockfish', () => {
  it('no hay jugadas sospechosas', { timeout: 30 * 60 * 1000 }, async () => {
    const sf = engine()
    const issues: string[] = []
    // ONLY=<id> revisa una sola apertura.
    for (const op of LIBRARY.filter((o) => !process.env.ONLY || o.id === process.env.ONLY)) {
      const root = treeOf(op)
      const learners = (n: TreeNode) => new Set(n.lines.map((i) => op.lines[i].as))
      const visit = async (parent: TreeNode) => {
        for (const n of parent.children) {
          const mover = sideOf(parent.fen)
          const finished = /#$/.test(n.san)
          const best = await sf.evalFen(parent.fen)
          const after = finished ? 10000 : -(await sf.evalFen(n.fen))
          const loss = best - after
          const who = learners(n).has(mover) ? 'tuya' : 'rival'
          const tag = `${op.name} · ${n.id} (${who}, pierde ${loss}, eval ${mover === 'w' ? after : -after})`
          if (n.mark === '?' && loss < 70) issues.push(`ERROR QUE NO LO ES  ${tag}`)
          // Una jugada tuya no tiene que ser la mejor, pero no puede tirar la ventaja (salvo que siga siendo decisiva).
          const sound = n.mark === '' || n.mark === '!'
          if (sound && who === 'tuya' && loss > 90 && after < 300) issues.push(`RECOMENDADA FLOJA   ${tag}`)
          if (n.mark !== '?' && who === 'rival' && loss > 180) issues.push(`RIVAL SIN MARCAR    ${tag}`)
          await visit(n)
        }
      }
      await visit(root)
      // Las trampas tienen que acabar ganando para quien las tiende.
      for (const l of op.lines.filter((x) => x.kind === 'trap')) {
        let node = root
        for (const s of parsePgn(l.pgn)) node = node.children.find((c) => c.san.replace(/[+#]/g, '') === s.san.replace(/[+#]/g, ''))!
        if (node.san.endsWith('#')) continue
        const e = await sf.evalFen(node.fen)
        const forLearner = sideOf(node.fen) === l.as ? e : -e
        if (forLearner < 200) issues.push(`TRAMPA QUE NO GANA  ${op.name} · ${l.name} (eval ${forLearner})`)
      }
    }
    sf.quit()
    console.log(issues.length ? issues.join('\n') : 'Todo en orden')
    expect(issues).toEqual([])
  })
})
