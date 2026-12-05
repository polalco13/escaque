import type { TreeNode } from './tree'

/** Colores de las flechas: verde la buena, ámbar la dudosa, rojo el error. */
export const COLOR = { good: 'rgba(127,194,138,.9)', dubious: 'rgba(235,154,74,.9)', bad: 'rgba(228,107,93,.9)' }
export const kindOf = (n: TreeNode) => (n.mark === '?' ? 'bad' : n.mark === '?!' ? 'dubious' : 'good')
export const arrowsFor = (nodes: TreeNode[]) => nodes.map((c) => ({ startSquare: c.from, endSquare: c.to, color: COLOR[kindOf(c)] }))
