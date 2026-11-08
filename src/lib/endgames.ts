// Finales básicos que se juegan contra Stockfish a plena fuerza.
// Posiciones comprobadas con Stockfish: las de ganar son ganadas y la de Philidor es tablas.

export type Goal = 'mate' | 'promote' | 'draw'

export type Endgame = {
  id: string
  name: string
  fen: string
  color: 'w' | 'b'
  goal: Goal
  /** Máximo de jugadas tuyas (para ganar) o jugadas que debes aguantar (para tablas). */
  limit: number
  task: string
  hint: string
}

export const GOAL_TEXT: Record<Goal, string> = {
  mate: 'Da mate',
  promote: 'Corona y gana',
  draw: 'Haz tablas',
}

export const ENDGAMES: Endgame[] = [
  {
    id: 'mate-dama',
    name: 'Mate con dama',
    fen: '8/8/8/4k3/8/8/8/4K2Q w - - 0 1',
    color: 'w',
    goal: 'mate',
    limit: 30,
    task: 'Dale mate al rey con dama y rey en menos de 30 jugadas.',
    hint: 'Pon la dama a salto de caballo del rey rival para encerrarlo en una caja cada vez más pequeña. Acerca tu rey y cuidado con el rey ahogado.',
  },
  {
    id: 'mate-dos-torres',
    name: 'Mate con dos torres',
    fen: '8/8/8/4k3/8/8/8/R3K2R w - - 0 1',
    color: 'w',
    goal: 'mate',
    limit: 25,
    task: 'Dale mate con las dos torres (la «escalera»).',
    hint: 'Una torre corta una fila y la otra da jaque en la siguiente. Si el rey se acerca a una torre, llévala lejos por el otro lado.',
  },
  {
    id: 'mate-torre',
    name: 'Mate con torre',
    fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
    color: 'w',
    goal: 'mate',
    limit: 50,
    task: 'Dale mate con torre y rey en menos de 50 jugadas.',
    hint: 'La torre corta al rey; tu rey se pone en oposición (frente al otro, con una casilla en medio) y entonces la torre da jaque y le quita otra fila.',
  },
  {
    id: 'peon-sexta',
    name: 'Rey delante del peón',
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    color: 'w',
    goal: 'promote',
    limit: 20,
    task: 'Corona el peón. Tu rey en la sexta fila, delante del peón, gana siempre.',
    hint: 'No empujes el peón todavía: usa el rey para ganar la oposición y abrirle paso. Evita dejar al rival ahogado.',
  },
  {
    id: 'oposicion',
    name: 'La oposición',
    fen: '8/8/4k3/8/8/4K3/4P3/8 w - - 0 1',
    color: 'w',
    goal: 'promote',
    limit: 25,
    task: 'Corona el peón. Si mueves bien el rey primero, se gana; si empujas el peón demasiado pronto, son tablas.',
    hint: 'El rey va delante del peón y busca la oposición. El peón en e2 te da un tiempo de reserva (e3 o e4) para recuperar la oposición.',
  },
  {
    id: 'lucena',
    name: 'Posición de Lucena',
    fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1',
    color: 'w',
    goal: 'promote',
    limit: 25,
    task: 'Corona el peón de b7: es el final de torres ganado más importante.',
    hint: 'Primero aparta al rey rival con jaques de torre. Después «construye un puente»: la torre en la cuarta fila tapará los jaques laterales.',
  },
  {
    id: 'philidor',
    name: 'Defensa Philidor',
    fen: '4k3/8/r7/3KP3/8/8/8/7R b - - 0 1',
    color: 'b',
    goal: 'draw',
    limit: 25,
    task: 'Juegas con negras: aguanta las tablas 25 jugadas.',
    hint: 'Tu torre se queda en la sexta fila para que el rey blanco no entre. Cuando el peón avance a e6, pasa la torre a la primera fila y da jaques por detrás.',
  },
]
