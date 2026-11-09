// Notación con iconos: «Nf3» → «♞f3». No hay que saberse las letras inglesas de las piezas.
const ICON: Record<string, string> = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' }

// Una jugada de pieza: letra + (columna/fila de origen) + (x) + casilla de destino + (jaque/mate).
// Exigir la casilla evita confundir palabras como «Revisa» o «Bien» con jugadas.
const PIECE_MOVE = /\b([KQRBN])([a-h]?[1-8]?x?[a-h][1-8])/g
const PROMOTION = /=([QRBN])/g

export const fig = (text: string) =>
  text.replace(PIECE_MOVE, (_, p: string, rest: string) => ICON[p] + rest).replace(PROMOTION, (_, p: string) => '=' + ICON[p])
