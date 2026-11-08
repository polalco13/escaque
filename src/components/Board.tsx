import { useMemo, useState, type CSSProperties } from 'react'
import { Chess, type Square } from 'chess.js'
import { Chessboard, type Arrow } from 'react-chessboard'

type Props = {
  fen: string
  orientation: 'white' | 'black'
  /** Devuelve true si la jugada se ha aceptado. */
  onMove?: (from: string, to: string) => boolean
  interactive?: boolean
  lastMove?: [string, string] | null
  arrows?: Arrow[]
}

const LAST = 'rgba(232, 179, 75, 0.38)'
const SELECTED = 'rgba(232, 179, 75, 0.62)'

export function Board({ fen, orientation, onMove, interactive = false, lastMove, arrows = [] }: Props) {
  // La selección va ligada a la posición: si cambia el FEN, desaparece sola.
  const [selection, setSelection] = useState<{ fen: string; square: string } | null>(null)
  const selected = selection?.fen === fen ? selection.square : null
  const setSelected = (square: string | null) => setSelection(square ? { fen, square } : null)
  const chess = useMemo(() => new Chess(fen), [fen])
  const turn = chess.turn()

  const targets = useMemo(
    () => (selected ? chess.moves({ square: selected as Square, verbose: true }).map((m) => m.to as string) : []),
    [chess, selected],
  )

  const squareStyles: Record<string, CSSProperties> = {}
  if (lastMove) for (const sq of lastMove) squareStyles[sq] = { backgroundColor: LAST }
  if (chess.inCheck()) {
    chess.board().forEach((row) =>
      row.forEach((p) => {
        if (p && p.type === 'k' && p.color === turn)
          squareStyles[p.square] = { background: 'radial-gradient(circle, rgba(228,72,58,.9) 0%, rgba(228,72,58,.35) 45%, transparent 75%)' }
      }),
    )
  }
  if (selected) squareStyles[selected] = { backgroundColor: SELECTED }
  for (const t of targets) {
    squareStyles[t] = chess.get(t as Square)
      ? { background: 'radial-gradient(circle, transparent 58%, rgba(20,20,20,.38) 60%)' }
      : { background: 'radial-gradient(circle, rgba(20,20,20,.32) 22%, transparent 24%)' }
  }

  const tryMove = (from: string, to: string) => {
    setSelected(null)
    return interactive && onMove ? onMove(from, to) : false
  }

  return (
    <div className="board">
      <Chessboard
        options={{
          position: fen,
          boardOrientation: orientation,
          allowDragging: interactive,
          squareStyles,
          arrows,
          animationDurationInMs: 180,
          darkSquareStyle: { backgroundColor: '#b58863' },
          lightSquareStyle: { backgroundColor: '#ecdab9' },
          boardStyle: { borderRadius: '6px', overflow: 'hidden', boxShadow: '0 24px 60px -20px rgba(0,0,0,.7)' },
          canDragPiece: ({ piece }) => interactive && piece.pieceType[0] === turn,
          onPieceDrop: ({ sourceSquare, targetSquare }) => (targetSquare ? tryMove(sourceSquare, targetSquare) : false),
          onSquareClick: ({ square, piece }) => {
            if (!interactive) return
            if (selected && targets.includes(square)) {
              tryMove(selected, square)
              return
            }
            setSelected(piece && piece.pieceType[0] === turn && square !== selected ? square : null)
          },
        }}
      />
    </div>
  )
}
