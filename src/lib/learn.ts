// Contenido de «Aprende»: lecciones de piezas y glosario para quien empieza.

export type PieceLesson = {
  id: string
  piece: string
  icon: string
  fen: string
  /** Casillas con estrella que hay que recoger moviendo la pieza. */
  targets: string[]
  how: string
  value: string
}

// En todas las posiciones los reyes están donde no molestan y ninguna estrella da jaque al rey rival.
export const PIECE_LESSONS: PieceLesson[] = [
  {
    id: 'torre',
    piece: 'La torre',
    icon: '♜',
    fen: '7k/8/8/8/3R4/8/8/K7 w - - 0 1',
    targets: ['d7', 'b7', 'b2'],
    how: 'Se mueve en línea recta, en horizontal o vertical, todas las casillas que quiera mientras no haya nada en medio.',
    value: 'Vale 5 peones.',
  },
  {
    id: 'alfil',
    piece: 'El alfil',
    icon: '♝',
    fen: '7k/8/8/8/8/8/8/K1B5 w - - 0 1',
    targets: ['e3', 'g5', 'd8'],
    how: 'Se mueve en diagonal, todas las casillas que quiera. Siempre se queda en casillas del mismo color.',
    value: 'Vale 3 peones.',
  },
  {
    id: 'dama',
    piece: 'La dama',
    icon: '♛',
    fen: '7k/8/8/8/8/8/8/K2Q4 w - - 0 1',
    targets: ['d6', 'a3', 'e7'],
    how: 'Es la pieza más fuerte: se mueve como la torre y como el alfil a la vez, en cualquier línea recta o diagonal.',
    value: 'Vale 9 peones. ¡Cuídala!',
  },
  {
    id: 'caballo',
    piece: 'El caballo',
    icon: '♞',
    fen: '7k/8/8/8/8/8/8/KN6 w - - 0 1',
    targets: ['c3', 'e4', 'f6'],
    how: 'Salta en forma de L: dos casillas en una dirección y una hacia el lado. Es la única pieza que puede saltar por encima de otras.',
    value: 'Vale 3 peones.',
  },
  {
    id: 'rey',
    piece: 'El rey',
    icon: '♚',
    fen: 'k7/8/8/8/8/8/8/4K3 w - - 0 1',
    targets: ['e2', 'f3', 'g4'],
    how: 'Se mueve una sola casilla en cualquier dirección. Nunca puede ir a una casilla atacada: si lo atacan es jaque, y si no puede escapar, jaque mate.',
    value: 'No tiene precio: si lo pierdes, pierdes la partida.',
  },
  {
    id: 'peon',
    piece: 'El peón',
    icon: '♟',
    fen: '7k/8/3p4/8/8/8/4P3/K7 w - - 0 1',
    targets: ['e4', 'e5', 'd6'],
    how: 'Avanza una casilla hacia delante (dos en su primer movimiento) y captura en diagonal. Si llega al final, se convierte en otra pieza (normalmente dama).',
    value: 'Vale 1. Es la unidad para medir las demás.',
  },
]

export type Term = { id: string; word: string; match: RegExp; def: string }

export const GLOSSARY: Term[] = [
  { id: 'jaque', word: 'Jaque', match: /\bjaques?\b/i, def: 'Atacar al rey rival. Está obligado a salir del jaque en su siguiente jugada.' },
  { id: 'mate', word: 'Jaque mate', match: /\bmate\b/i, def: 'Jaque del que el rey no puede escapar de ninguna forma. Se acaba la partida.' },
  { id: 'ahogado', word: 'Rey ahogado', match: /\bahogad[oa]\b/i, def: 'El rey no está en jaque pero quien tiene que mover no tiene ninguna jugada legal. Es tablas, aunque tengas mucha ventaja.' },
  { id: 'tablas', word: 'Tablas', match: /\btablas\b/i, def: 'Empate. Por acuerdo, rey ahogado, triple repetición de la posición, falta de material o 50 jugadas sin capturas ni movimientos de peón.' },
  { id: 'colgada', word: 'Pieza colgada', match: /\bsin defender\b|\bcolgad[oa]s?\b/i, def: 'Una pieza que el rival puede capturar gratis porque ninguna de las tuyas la protege.' },
  { id: 'horquilla', word: 'Horquilla', match: /\bhorquillas?\b/i, def: 'Una pieza ataca a dos (o más) piezas rivales a la vez. El rival solo puede salvar una.' },
  { id: 'clavada', word: 'Clavada', match: /\bclavad[oa]s?\b/i, def: 'Una pieza no puede moverse porque dejaría detrás otra más valiosa (o el rey) a merced del rival.' },
  { id: 'desarrollar', word: 'Desarrollar', match: /\bdesarroll\w*\b/i, def: 'Sacar caballos y alfiles de su casilla inicial para que participen en la partida.' },
  { id: 'enroque', word: 'Enroque', match: /\benroc\w*|enroque\b/i, def: 'Jugada especial: el rey se mueve dos casillas hacia una torre y la torre salta a su otro lado. Pone el rey a salvo. Se anota O-O (corto) u O-O-O (largo).' },
  { id: 'centro', word: 'Centro', match: /\bcentro\b/i, def: 'Las casillas d4, e4, d5 y e5. Las piezas que las controlan tienen más movilidad.' },
  { id: 'coronar', word: 'Coronar', match: /\bcorona\w*\b/i, def: 'Cuando un peón llega a la última fila se convierte en dama, torre, alfil o caballo (casi siempre dama).' },
  { id: 'alpaso', word: 'Captura al paso', match: /\bal paso\b/i, def: 'Si un peón avanza dos casillas y queda al lado de un peón rival, este puede capturarlo como si hubiera avanzado una. Solo en la jugada siguiente.' },
  { id: 'material', word: 'Material', match: /\bmaterial\b/i, def: 'El valor de tus piezas: peón 1, caballo 3, alfil 3, torre 5, dama 9. Tener más material suele ser ventaja.' },
  { id: 'oposicion', word: 'Oposición', match: /\boposición\b/i, def: 'En los finales, los dos reyes enfrentados con una casilla en medio. Quien no tiene que mover suele tener ventaja.' },
]

/** Términos del glosario que aparecen en un texto (para enseñarlos al lado). */
export const termsIn = (text: string) => GLOSSARY.filter((t) => t.match.test(text))

export const NOTATION_HELP = [
  { sym: '♚ ♛ ♜ ♝ ♞', text: 'Rey, dama, torre, alfil y caballo. Si no hay icono, es un peón.' },
  { sym: 'e4', text: 'La casilla de destino: columna (a–h, de izquierda a derecha desde las blancas) y fila (1–8, desde las blancas).' },
  { sym: 'x', text: 'Captura. ♞xe5 = el caballo captura en e5. exd5 = el peón de la columna e captura en d5.' },
  { sym: '+', text: 'Jaque.' },
  { sym: '#', text: 'Jaque mate.' },
  { sym: 'O-O', text: 'Enroque corto (hacia el lado del rey). O-O-O es el largo.' },
  { sym: '=♛', text: 'Coronación: el peón se convierte en dama.' },
  { sym: '1. e4 e5', text: 'Número de jugada: primero mueven las blancas y luego las negras. «1... e5» es la jugada de las negras.' },
]
