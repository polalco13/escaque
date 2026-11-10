// Diferencia de material en una posición, como la enseñan Lichess y Chess.com junto a cada jugador.
type Piece = 'p' | 'n' | 'b' | 'r' | 'q'

const ORDER: Piece[] = ['p', 'n', 'b', 'r', 'q']
export const VALUE: Record<Piece, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }

/**
 * `w`: las piezas que las blancas tienen de más (y `b`, las negras), de menos a más valiosa.
 * Los cambios se anulan (un caballo por un caballo no sale) y una coronación cuenta como la pieza nueva.
 * `diff`: material de las blancas menos el de las negras (peón 1, caballo y alfil 3, torre 5, dama 9).
 */
export function materialOf(fen: string) {
  const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } }
  for (const ch of fen.split(' ')[0]) {
    const t = ch.toLowerCase() as Piece
    if (!(t in VALUE)) continue
    count[ch === t ? 'b' : 'w'][t]++
  }
  const extra = (me: 'w' | 'b', them: 'w' | 'b') =>
    ORDER.flatMap((t) => Array<Piece>(Math.max(0, count[me][t] - count[them][t])).fill(t))
  const diff = ORDER.reduce((s, t) => s + VALUE[t] * (count.w[t] - count.b[t]), 0)
  return { w: extra('w', 'b'), b: extra('b', 'w'), diff }
}
