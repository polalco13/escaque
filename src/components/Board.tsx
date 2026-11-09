import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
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
  /** Casillas a resaltar (p. ej. la pieza que sugiere una pista). */
  highlights?: string[]
}

/** Píxeles que puede moverse el dedo y que siga contando como toque (y no como arrastre). */
const TAP_SLOP = 8
const LAST = 'rgba(232, 179, 75, 0.38)'
const SELECTED = 'rgba(232, 179, 75, 0.62)'

export function Board({ fen, orientation, onMove, interactive = false, lastMove, arrows = [], highlights = [] }: Props) {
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
  for (const h of highlights) squareStyles[h] = { boxShadow: 'inset 0 0 0 4px rgba(127,194,138,.95)', backgroundColor: 'rgba(127,194,138,.35)' }
  if (selected) squareStyles[selected] = { backgroundColor: SELECTED }
  for (const t of targets) {
    squareStyles[t] = chess.get(t as Square)
      ? { background: 'radial-gradient(circle, transparent 58%, rgba(20,20,20,.38) 60%)' }
      : { background: 'radial-gradient(circle, rgba(20,20,20,.32) 22%, transparent 24%)' }
  }

  /** Tocar una casilla: mover si hay pieza seleccionada y es legal; si no, seleccionar. */
  const tapSquare = (square: string, pieceType?: string) => {
    if (!interactive) return
    if (selected && targets.includes(square)) {
      tryMove(selected, square)
      return
    }
    setSelected(pieceType && pieceType[0] === turn && square !== selected ? square : null)
  }

  const tryMove = (from: string, to: string) => {
    setSelected(null)
    return interactive && onMove ? onMove(from, to) : false
  }

  // Toques propios con eventos pointer (iguales con dedo y con ratón): el manejo táctil de la
  // librería pierde toques en Safari de iOS. Si el dedo casi no se ha movido, es un toque.
  const down = useRef<{ x: number; y: number } | null>(null)
  const onPointerDown = (e: PointerEvent) => {
    down.current = { x: e.clientX, y: e.clientY }
  }
  const onPointerUp = (e: PointerEvent) => {
    const d = down.current
    down.current = null
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) >= TAP_SLOP) return
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-square]')
    const square = el?.dataset.square
    if (!square) return
    const p = chess.get(square as Square)
    tapSquare(square, p ? p.color : undefined)
  }

  return (
    <div className="board" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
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
          // Un toque corto no empieza un arrastre: así funciona «tocar y tocar».
          dragActivationDistance: TAP_SLOP,
          onPieceDrop: ({ sourceSquare, targetSquare, piece }) => {
            if (!targetSquare) return false
            // Soltar la pieza donde estaba equivale a tocarla.
            if (targetSquare === sourceSquare) {
              tapSquare(sourceSquare, piece.pieceType)
              return false
            }
            return tryMove(sourceSquare, targetSquare)
          },
        }}
      />
    </div>
  )
}
