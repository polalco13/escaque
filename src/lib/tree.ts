// Árbol de variantes de una apertura: se escribe como líneas sueltas (PGN con comentarios)
// y aquí se juntan en un árbol, compartiendo las jugadas comunes.
import { Chess } from 'chess.js'

/** '!' jugada clave, '?' error (para castigarlo), '?!' dudosa pero jugable (gambitos y trucos), '' normal. */
export type Mark = '!' | '?' | '?!' | ''
export type Step = { san: string; mark: Mark; note?: string }

export type LibLine = {
  name: string
  /** El bando que aprende la línea (el que juegas en el repaso). */
  as: 'w' | 'b'
  /** 'trap': el rival cae en una trampa y tú la rematas. */
  kind?: 'line' | 'trap'
  pgn: string
  /** Lo que tienes que recordar al acabar la línea. */
  idea: string
}

export type Opening = {
  id: string
  name: string
  /** Jugadas que la definen (camino en el árbol): la posición que se enseña en su ficha. */
  start: string
  /** Quién la elige: las de blancas empiezan con 1.e4/1.d4, las de negras son respuestas. */
  side: 'w' | 'b'
  family: 'e4' | 'd4'
  /** Cuánto la verás entre 700 y 1500 (estimación): 3 muchísimo, 2 a menudo, 1 de vez en cuando. */
  freq: 1 | 2 | 3
  summary: string
  plans: { w: string; b: string }
  /** Las ideas clave, para la sesión de estudio: cada una con la posición (camino en el árbol) que la ilustra. */
  ideas?: { title: string; text: string; at: string }[]
  lines: LibLine[]
}

export type TreeNode = {
  /** Camino de jugadas desde el inicio, separadas por espacios ('' en la raíz). */
  id: string
  san: string
  mark: Mark
  note?: string
  ply: number
  fen: string
  from: string
  to: string
  children: TreeNode[]
  /** Índices de las líneas que pasan por aquí. */
  lines: number[]
  /** Índices de las líneas que acaban aquí. */
  ends: number[]
}

const MARK = /(\?\?|\?!|!\?|!!|\?|!)$/

export function parsePgn(pgn: string): Step[] {
  const steps: Step[] = []
  // Separa comentarios {…} del resto y recorre los trozos en orden.
  for (const part of pgn.split(/(\{[^}]*\})/)) {
    if (part.startsWith('{')) {
      const last = steps[steps.length - 1]
      if (!last) throw new Error(`Comentario sin jugada: ${part}`)
      last.note = part.slice(1, -1).trim()
      continue
    }
    for (const tok of part.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/)) {
      if (!tok) continue
      const m = tok.match(MARK)?.[0] ?? ''
      const mark: Mark = m === '?!' ? '?!' : m.startsWith('?') ? '?' : m === '!' || m === '!!' ? '!' : ''
      steps.push({ san: tok.slice(0, tok.length - m.length), mark })
    }
  }
  return steps
}

const START = new Chess().fen()

export function buildTree(op: Opening): TreeNode {
  const root: TreeNode = { id: '', san: '', mark: '', ply: 0, fen: START, from: '', to: '', children: [], lines: [], ends: [] }
  op.lines.forEach((line, li) => {
    const chess = new Chess()
    let node = root
    root.lines.push(li)
    for (const step of parsePgn(line.pgn)) {
      let child = node.children.find((c) => c.san === step.san)
      if (!child) {
        let m
        try {
          m = chess.move(step.san)
        } catch {
          throw new Error(`${op.name} · «${line.name}»: jugada ilegal ${step.san} tras «${node.id}»`)
        }
        // Guarda la jugada tal y como la escribe chess.js, para que siempre coincida.
        if (m.san !== step.san) throw new Error(`${op.name} · «${line.name}»: escribe ${m.san}, no ${step.san}`)
        child = {
          id: node.id ? `${node.id} ${m.san}` : m.san,
          san: m.san,
          mark: step.mark,
          note: step.note,
          ply: node.ply + 1,
          fen: chess.fen(),
          from: m.from,
          to: m.to,
          children: [],
          lines: [],
          ends: [],
        }
        node.children.push(child)
      } else {
        chess.move(step.san)
        // Si dos líneas marcan distinto la misma jugada, manda la más grave.
        const rank: Record<Mark, number> = { '?': 3, '?!': 2, '!': 1, '': 0 }
        if (rank[step.mark] > rank[child.mark]) child.mark = step.mark
        if (step.note && !child.note) child.note = step.note
      }
      child.lines.push(li)
      node = child
    }
    node.ends.push(li)
  })
  return root
}

export function nodeAt(root: TreeNode, id: string): TreeNode | null {
  if (!id) return root
  let node: TreeNode | undefined = root
  for (const san of id.split(' ')) {
    node = node.children.find((c) => c.san === san)
    if (!node) return null
  }
  return node
}

/** Nodos desde la raíz (sin incluirla) hasta `id`. */
export function trail(root: TreeNode, id: string): TreeNode[] {
  const out: TreeNode[] = []
  let node: TreeNode | undefined = root
  for (const san of id ? id.split(' ') : []) {
    node = node?.children.find((c) => c.san === san)
    if (!node) break
    out.push(node)
  }
  return out
}

export const pathOf = (op: Opening, lineIndex: number) =>
  parsePgn(op.lines[lineIndex].pgn)
    .map((s) => s.san)
    .join(' ')

/** Lo que puedes jugar tú desde aquí sin cometer un error. */
export const goodReplies = (node: TreeNode) => node.children.filter((c) => c.mark !== '?')

/** Lo que puede jugar el rival: todo, errores incluidos, pero solo si después sabes qué contestar. */
export const opponentChoices = (node: TreeNode) =>
  node.children.filter((c) => c.children.length === 0 || goodReplies(c).length > 0)

/** Elige la jugada del rival: las más jugadas salen más; los errores, de vez en cuando. */
export function pickOpponent(node: TreeNode, rand: () => number = Math.random): TreeNode | null {
  const options = opponentChoices(node)
  if (!options.length) return null
  const weight = (c: TreeNode) => (c.mark === '?' ? 1 : 2 + c.lines.length)
  let r = rand() * options.reduce((n, c) => n + weight(c), 0)
  for (const c of options) {
    r -= weight(c)
    if (r < 0) return c
  }
  return options[options.length - 1]
}

export type Verdict = { kind: 'good'; node: TreeNode } | { kind: 'mistake'; node: TreeNode } | { kind: 'offbook' }

/** Qué ha sido tu jugada: una del libro, un error conocido o algo que no está en el árbol. */
export function judge(node: TreeNode, from: string, to: string): Verdict {
  const child = node.children.find((c) => c.from === from && c.to === to)
  if (!child) return { kind: 'offbook' }
  return child.mark === '?' ? { kind: 'mistake', node: child } : { kind: 'good', node: child }
}

/** «3.Bc4» para las de blancas y «3…Nf6» para las de negras. */
export const moveLabel = (n: TreeNode) => `${Math.ceil(n.ply / 2)}${n.ply % 2 ? '.' : '…'}${n.san}`

/** Cuántas líneas y trampas tiene una apertura. */
export const countOf = (op: Opening) => ({
  lines: op.lines.filter((l) => l.kind !== 'trap').length,
  traps: op.lines.filter((l) => l.kind === 'trap').length,
})

export const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
