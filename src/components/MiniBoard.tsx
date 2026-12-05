// Tablero pequeño y estático para las fichas de la biblioteca: 64 casillas con las piezas en texto.
const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }

export function MiniBoard({ fen, flip = false }: { fen: string; flip?: boolean }) {
  const rows = fen
    .split(' ')[0]
    .split('/')
    .map((r) => r.replace(/\d/g, (n) => '.'.repeat(Number(n))).split(''))
  const cells = rows.flatMap((row, r) => row.map((p, c) => ({ p, dark: (r + c) % 2 === 1 })))
  if (flip) cells.reverse()
  return (
    <span className="mini-board" aria-hidden>
      {cells.map((x, i) => (
        <span key={i} className={x.dark ? 'd' : 'l'}>
          {x.p !== '.' && <span className={x.p === x.p.toUpperCase() ? 'pw' : 'pb'}>{GLYPH[x.p.toLowerCase()]}</span>}
        </span>
      ))}
    </span>
  )
}
