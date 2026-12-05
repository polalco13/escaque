import type { TreeNode } from '../lib/tree'

export function MarkTag({ n }: { n: TreeNode }) {
  if (n.mark === '?') return <span className="mark bad">Error</span>
  if (n.mark === '?!') return <span className="mark dubious">Dudosa</span>
  if (n.mark === '!') return <span className="mark key">Clave</span>
  return null
}
