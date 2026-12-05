import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Chess, type Square } from 'chess.js'
import { Chessboard, type Arrow } from 'react-chessboard'
import { play } from '../lib/sound'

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
  /** Si se pasa, cada toque en una casilla la avisa (y no se mueven piezas al tocar). */
  onSquareTap?: (square: string) => void
  /** Casillas con una estrella que recoger (lecciones). */
  stars?: string[]
}

/** Píxeles que puede moverse el dedo y que siga contando como toque (y no como arrastre). */
const TAP_SLOP = 8
const STAR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.2l7.1-.6z" fill="#e8b34b" stroke="#7a5512" stroke-width="1"/></svg>',
)}")`
// Tablero de la casa: marfil y salvia, a juego con el fondo verde oscuro y el ámbar de la app.
const LIGHT = '#e8e1cd'
const DARK = '#7d9070'
const LAST = 'rgba(232, 179, 75, 0.45)'
const SELECTED = 'rgba(232, 179, 75, 0.62)'

export function Board({ fen, orientation, onMove, interactive = false, lastMove, arrows = [], highlights = [], onSquareTap, stars = [] }: Props) {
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

  // Cada casilla puede tener un color de fondo y varias capas de imagen (estrella, punto, aviso de jaque).
  // Se combinan en vez de pisarse, para que, por ejemplo, la estrella no desaparezca al seleccionar una pieza.
  const look: Record<string, { color?: string; images: string[]; ring?: string }> = {}
  const at = (sq: string) => (look[sq] ??= { images: [] })
  if (lastMove) for (const sq of lastMove) at(sq).color = LAST
  if (chess.inCheck()) {
    chess.board().forEach((row) =>
      row.forEach((p) => {
        if (p && p.type === 'k' && p.color === turn)
          at(p.square).images.push('radial-gradient(circle, rgba(228,72,58,.9) 0%, rgba(228,72,58,.35) 45%, transparent 75%)')
      }),
    )
  }
  for (const h of highlights) {
    at(h).color = 'rgba(127,194,138,.35)'
    at(h).ring = 'inset 0 0 0 4px rgba(127,194,138,.95)'
  }
  if (selected) at(selected).color = SELECTED
  for (const t of targets)
    at(t).images.push(
      chess.get(t as Square)
        ? 'radial-gradient(circle, transparent 58%, rgba(20,20,20,.38) 60%)'
        : 'radial-gradient(circle, rgba(20,20,20,.32) 22%, transparent 24%)',
    )
  for (const st of stars) at(st).images.push(STAR)
  const squareStyles: Record<string, CSSProperties> = {}
  for (const [sq, l] of Object.entries(look)) {
    const star = stars.includes(sq)
    squareStyles[sq] = {
      ...(l.color ? { backgroundColor: l.color } : {}),
      ...(l.ring ? { boxShadow: l.ring } : {}),
      ...(l.images.length
        ? {
            backgroundImage: l.images.join(', '),
            // La estrella (la última capa) va más pequeña y centrada; las demás ocupan la casilla.
            backgroundSize: l.images.map((img) => (star && img === STAR ? '62%' : '100%')).join(', '),
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }
        : {}),
    }
  }

  // Sonido de cada jugada nueva (la tuya y la del rival): captura si hay menos piezas, jaque si lo hay.
  // Cambiar de posición sin jugada (un puzzle nuevo, retroceder en el análisis) no suena.
  const prev = useRef<{ fen: string; move: string } | null>(null)
  const moveKey = lastMove ? lastMove.join('') : ''
  useEffect(() => {
    const before = prev.current
    prev.current = { fen, move: moveKey }
    if (!before || !moveKey || (before.fen === fen && before.move === moveKey)) return
    // Deshacer, reintentar o volver a empezar también cambian la posición: eso no es una jugada.
    const board = (f: string) => f.split(' ')[0]
    let real = false
    try {
      real = new Chess(before.fen)
        .moves({ verbose: true })
        .some((m) => m.from + m.to === moveKey && board(m.after) === board(fen))
    } catch {
      /* posición anterior no válida: no suena */
    }
    if (!real) return
    const pieces = (f: string) => f.split(' ')[0].replace(/[^a-zA-Z]/g, '').length
    play(chess.inCheck() ? 'check' : pieces(fen) < pieces(before.fen) ? 'capture' : 'move')
  }, [fen, moveKey, chess])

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
    // Una jugada imposible es un mal clic, no una jugada: ni llega al ejercicio ni cuenta como fallo.
    if (!chess.moves({ square: from as Square, verbose: true }).some((m) => m.to === to)) return false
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
    if (onSquareTap) {
      onSquareTap(square)
      return
    }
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
          darkSquareStyle: { backgroundColor: DARK },
          lightSquareStyle: { backgroundColor: LIGHT },
          // Coordenadas algo más gruesas (a 13 px y finas casi no se leían en el móvil), del color de la otra casilla.
          alphaNotationStyle: { fontWeight: 600 },
          numericNotationStyle: { fontWeight: 600 },
          darkSquareNotationStyle: { color: LIGHT },
          lightSquareNotationStyle: { color: DARK },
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
