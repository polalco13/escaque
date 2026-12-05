// Biblioteca de aperturas para pasar de unos 700 a 1500 de Elo: las que más vas a jugar y las que más te van a jugar.
// Cada línea es PGN en notación inglesa (la de la app). {comentario} explica la jugada anterior;
// «?» marca un error (para aprender a castigarlo) y «!» la jugada clave.
// Todas las líneas se comprueban con Stockfish: ENGINE=1 npx vitest run src/lib/library.engine.test.ts
import type { Line } from './openings'
import { buildTree, slug, type Opening, type TreeNode } from './tree'

export const LIBRARY: Opening[] = [
  // ——— Con blancas, 1.e4 ———
  {
    id: 'italiana',
    start: 'e4 e5 Nf3 Nc6 Bc4',
    name: 'Apertura Italiana',
    side: 'w',
    family: 'e4',
    freq: 3,
    summary: '1.e4 e5 2.Nf3 Nc6 3.Bc4: el alfil apunta a f7, la casilla más débil de negras. Es la apertura que más vas a ver a tu nivel.',
    plans: {
      w: 'Desarrolla rápido, enroca y prepara d4 con c3. Vigila f7: ♘g5 y ♗c4 juntos lo atacan.',
      b: 'Desarrolla igual de rápido (…Bc5 o …Nf6), enroca pronto y no dejes que ♘g5 y ♗c4 castiguen f7.',
    },
    lines: [
      {
        name: 'Giuoco Piano tranquilo',
        as: 'w',
        pgn: '1.e4 {Ocupa el centro y abre paso a la dama y al alfil.} e5 2.Nf3 {Desarrolla atacando e5.} Nc6 {Lo defiende.} 3.Bc4 {El alfil mira a f7.} Bc5 {Negras copian la idea.} 4.c3! {Prepara d4 para quedarte con el centro.} Nf6 5.d3 {La versión tranquila: sólida y fácil.} d6 6.O-O O-O 7.Re1 a6 8.Bb3 {Aparta el alfil antes de que …Na5 o …d5 lo molesten.} Ba7 9.h3 {Quita la casilla g4 al alfil y al caballo negros.}',
        idea: 'c3 y d3, enroque, ♖e1 y h3. Después ♘bd2-f1-g3 y, cuando todo esté listo, d4.',
      },
      {
        name: 'Giuoco Piano con 5.d4',
        as: 'w',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d4 {La versión directa: abre el centro ya.} exd4 6.cxd4 Bb4+ 7.Bd2 Bxd2+ 8.Nbxd2 d5! {Negras golpean el centro a tiempo: es lo correcto.} 9.exd5 Nxd5 10.Qb3 {Presiona d5 y b7.} Nce7 11.O-O O-O',
        idea: 'Si abres con d4, negras deben contestar …d5 enseguida. Te queda un peón aislado en d4 pero piezas muy activas.',
      },
      {
        name: 'Dos caballos con 4.d3',
        as: 'w',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 {Defensa de los dos caballos: contraataca e4.} 4.d3 {Defiende e4 sin complicaciones.} Be7 5.O-O O-O 6.Re1 d6 7.c3',
        idea: 'd3 protege e4. Enroca, ♖e1 y c3 para preparar d4 más adelante.',
      },
      {
        name: 'Fried Liver: castigar 5…Nxd5',
        as: 'w',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 {Ataque doble a f7, con caballo y alfil.} d5 {La única buena: tapa el alfil.} 5.exd5 Nxd5? {Natural, pero es un error.} 6.Nxf7! {Sacrificio: el rey negro tiene que salir al centro.} Kxf7 7.Qf3+ Ke6 {El rey defiende el caballo de d5.} 8.Nc3 {Más presión sobre d5.} Nb4 9.Bb3 {Mantén el alfil apuntando a d5.} c6 10.a3 {Echa al caballo: d5 vuelve a quedarse sin defensa.}',
        idea: 'No gana a la fuerza, pero el rey negro queda en medio del tablero: a tu nivel suele decidir la partida. Si negras juegan …Na5, no hay Fried Liver.',
      },
      {
        name: 'Contra 4.Ng5: la defensa buena',
        as: 'b',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5! {Lo correcto: echa al alfil. Das un peón pero ganas tiempo.} 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 {Echa al caballo.} 9.Nf3 e4 {Y otra vez.} 10.Ne5 Bd6',
        idea: 'Con negras, nunca …Nxd5 tras 4.Ng5 d5 5.exd5: juega …Na5. Por el peón tienes piezas activas que ganan tiempo.',
      },
      {
        name: 'Blackburne-Shilling: no comas en e5',
        as: 'w',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4?! {Un truco: deja el peón de e5 colgando.} 4.Nxd4! {Lo sencillo: cambia el caballo.} exd4 5.O-O {Desarrollas con ventaja; luego c3 o d3.}',
        idea: 'Si el caballo negro salta a d4 en la Italiana, cámbialo con ♘xd4. Comer en e5 es caer en la trampa.',
      },
      {
        name: 'Blackburne-Shilling: la trampa',
        as: 'b',
        kind: 'trap',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4 4.Nxe5? {Parece que gana un peón…} Qg5! {Ataca el caballo y g2 a la vez.} 5.Nxf7? Qxg2 6.Rf1 Qxe4+ 7.Be2? Nf3#',
        idea: 'Un truco para rivales confiados. Contra alguien que juegue ♘xd4 no funciona: úsalo poco.',
      },
      {
        name: 'Trampa de Légal',
        as: 'w',
        kind: 'trap',
        pgn: '1.e4 e5 2.Nf3 d6 3.Bc4 Bg4 {Clava el caballo a la dama… o eso parece.} 4.Nc3 g6? 5.Nxe5! {Entrega la dama.} Bxd1? 6.Bxf7+ Ke7 7.Nd5#',
        idea: 'Una clavada contra la dama no es absoluta: si el rival se come la dama, puede haber mate.',
      },
    ],
  },
  {
    id: 'pastor',
    start: 'e4 e5 Qh5',
    name: 'Mate del pastor',
    side: 'w',
    family: 'e4',
    freq: 3,
    summary: 'Blancas sacan la dama pronto (♕h5 o ♕f3) con ♗c4 para dar mate en f7. Entre 700 y 1000 lo vas a ver muchísimo: aprende a pararlo y a sacarle partido.',
    plans: {
      w: 'No es recomendable: contra una defensa correcta pierdes tiempo con la dama. Está aquí para que lo reconozcas.',
      b: 'Defiende f7, desarrolla atacando a la dama (…g6, …Nf6, …Bg4) y aprovecha los tiempos que pierde.',
    },
    lines: [
      {
        name: 'El mate en f7',
        as: 'w',
        kind: 'trap',
        pgn: '1.e4 e5 2.Bc4 Nc6 3.Qh5 {Dama y alfil apuntan a f7.} Nf6? {Ataca la dama, pero no defiende f7.} 4.Qxf7#',
        idea: 'f7 solo lo defiende el rey. Dama más alfil contra f7 es mate si nadie más lo protege.',
      },
      {
        name: 'Defensa contra 2.Qh5',
        as: 'b',
        pgn: '1.e4 e5 2.Qh5 {Ataca e5 y apunta a f7.} Nc6! {Defiende e5.} 3.Bc4 g6! {Echa a la dama y tapa la diagonal.} 4.Qf3 Nf6! {Vuelve a tapar f7 y desarrolla.} 5.Ne2 Bg7 6.Nbc3 d6 7.d3 Bg4 {Gana otro tiempo atacando la dama.}',
        idea: 'Primero …Nc6 (defiende e5), luego …g6 y …Nf6. Cada ataque a la dama es un tiempo que ganas.',
      },
      {
        name: 'Defensa contra 3.Qf3',
        as: 'b',
        pgn: '1.e4 e5 2.Bc4 Nc6 3.Qf3 {Amenaza ♕xf7#.} Nf6! {El caballo tapa la columna f: ya no hay mate.} 4.Ne2 Bc5 5.c3 O-O {Rey a salvo antes de abrir el juego.} 6.d3 d5! {Abre el centro: tus piezas están mejor colocadas.} 7.Bxd5 Bg4 {Gana tiempo contra la dama.} 8.Qg3 Bxe2 9.Kxe2 Nxd5',
        idea: 'Contra ♕f3, …Nf6 cierra la columna f. Enroca y abre con …d5: la dama blanca está mal colocada.',
      },
    ],
  },
  {
    id: 'escocesa',
    start: 'e4 e5 Nf3 Nc6 d4',
    name: 'Escocesa',
    side: 'w',
    family: 'e4',
    freq: 2,
    summary: '1.e4 e5 2.Nf3 Nc6 3.d4: abres el centro ya. Juego directo, con poca teoría y piezas activas.',
    plans: {
      w: 'Cambia en d4 y centraliza el caballo. Desarrolla rápido (♗e3, ♗c4, ♘c3) y enroca.',
      b: 'Ataca el caballo de d4 (…Bc5 o …Nf6) y desarrolla con tempo.',
    },
    lines: [
      {
        name: 'Clásica 4…Bc5',
        as: 'w',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.d4 {Abre el centro de inmediato.} exd4 4.Nxd4 {El caballo manda en el centro.} Bc5 {Lo ataca.} 5.Be3 {Lo defiende.} Qf6 6.c3 {Otra defensa más para d4.} Nge7 7.Bc4 O-O 8.O-O',
        idea: '♗e3 y c3 sostienen el caballo de d4. Luego ♗c4 y enroque.',
      },
      {
        name: 'Mieses 4…Nf6',
        as: 'w',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6 {Ataca e4.} 5.Nxc6 bxc6 6.e5 {Echa al caballo.} Qe7 7.Qe2 Nd5 8.c4 {Y otra vez.}',
        idea: 'Tras ♘xc6, e5 y c4 empujan al caballo negro: ganas espacio.',
      },
      {
        name: 'Gambito escocés',
        as: 'w',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Bc4 {No recuperas el peón enseguida: primero desarrollas.} Nf6 5.e5 d5! {Lo mejor para negras.} 6.Bb5 Ne4 7.Nxd4 Bd7 8.Bxc6 bxc6 9.O-O',
        idea: 'Desarrollo rápido a cambio del peón, que suele volver. Ideal para partidas rápidas.',
      },
    ],
  },
  {
    id: 'vienesa',
    start: 'e4 e5 Nc3',
    name: 'Vienesa',
    side: 'w',
    family: 'e4',
    freq: 2,
    summary: '1.e4 e5 2.Nc3: flexible y con trampas. Prepara f4 para abrir la columna f.',
    plans: {
      w: 'Juega f4 en el momento justo, desarrolla con ♘f3 y ♗c4 y ataca por el flanco de rey.',
      b: 'Golpea el centro con …d5 en cuanto puedas. Cuidado con copiar las jugadas de blancas.',
    },
    lines: [
      {
        name: 'Gambito vienés',
        as: 'w',
        pgn: '1.e4 e5 2.Nc3 {Defiende e4 y prepara f4.} Nf6 3.f4 {Abre la columna f.} d5! {Lo mejor para negras: golpea el centro.} 4.fxe5 Nxe4 5.Nf3 Be7 6.d4 O-O 7.Bd3 f5 8.exf6 Bxf6 9.O-O',
        idea: 'f4 abre la columna f para tu torre. Si negras juegan …d5, cambia y desarrolla rápido.',
      },
      {
        name: 'Castigar al copión',
        as: 'w',
        pgn: '1.e4 e5 2.Nc3 Nc6 3.Bc4 Bc5 4.Qg4 {Ataca g7 y el alfil de c5 a la vez.} Qf6? {Copiar la jugada es un error.} 5.Nd5! {Ataca la dama y c7.} Qxf2+ 6.Kd1 {Amenazas ♕xg7 y ♘xc7+.} Kf8 7.Nh3 {Echa a la dama: tu rey en d1 está más seguro de lo que parece.}',
        idea: '♕g4 ataca dos cosas. Si negras contestan …Qf6, ♘d5 ataca la dama y c7 y quedas claramente mejor.',
      },
      {
        name: 'Contra 4.Qg4: defenderse bien',
        as: 'b',
        pgn: '1.e4 e5 2.Nc3 Nc6 3.Bc4 Bc5 4.Qg4 g6! {Defiende g7. Nunca …Qf6.} 5.Qf3 Nf6 {Desarrolla y tapa la columna f.} 6.Nge2 d6 7.h3 Be6',
        idea: 'Contra ♕g4, …g6 (o …Kf8) defiende g7. Luego …Nf6 y …Be6, ganando tiempo.',
      },
    ],
  },
  {
    id: 'gambito-rey',
    start: 'e4 e5 f4',
    name: 'Gambito de Rey',
    side: 'w',
    family: 'e4',
    freq: 2,
    summary: '1.e4 e5 2.f4: blancas dan un peón para abrir la columna f y quedarse con el centro. A tu nivel es frecuente y peligroso.',
    plans: {
      w: 'Desarrollo rápido, d4 para el centro y ataque por la columna f.',
      b: 'Acepta y devuelve el peón con …d5, o recházalo con …Bc5 (impide el enroque). Nada de codicia.',
    },
    lines: [
      {
        name: 'Aceptado: devolver con …d5',
        as: 'b',
        pgn: '1.e4 e5 2.f4 {Ofrece un peón.} exf4 {Aceptarlo es lo natural.} 3.Nf3 {Impide …Qh4+.} d5! {Devuelve el peón para liberar el juego.} 4.exd5 Nf6 5.Bb5+ c6 6.dxc6 Nxc6 7.d4 Bd6',
        idea: 'Con …d5 devuelves el peón, pero tus piezas salen enseguida y el peón de f4 sigue siendo tuyo un rato.',
      },
      {
        name: 'Rehusado con …Bc5',
        as: 'b',
        pgn: '1.e4 e5 2.f4 Bc5! {Rehúsalo: el alfil impide que el rey blanco enroque.} 3.Nf3 d6 4.c3 Nf6 5.d4 exd4 6.cxd4 Bb4+ 7.Bd2 Bxd2+ 8.Nbxd2 O-O',
        idea: '…Bc5 apunta a g1: blancas no pueden enrocar con comodidad.',
      },
      {
        name: 'Rehusado: la trampa de …Qh4+',
        as: 'b',
        kind: 'trap',
        pgn: '1.e4 e5 2.f4 Bc5 3.Nf3 d6 4.fxe5?! dxe5 5.Nxe5? {Se come el peón… y deja el rey desnudo.} Qh4+! 6.g3 Qxe4+ {Jaque doble: al rey y a la torre de h1.} 7.Qe2 Qxh1',
        idea: 'Tras f4 la diagonal e1-h4 queda abierta: …Qh4+ y …Qxe4+ ganan la torre.',
      },
      {
        name: 'Kieseritzky (para blancas)',
        as: 'w',
        pgn: '1.e4 e5 2.f4?! {Objetivamente dudoso, pero muy peligroso si negras no lo conocen.} exf4 3.Nf3 g5 {Negras defienden el peón de f4.} 4.h4! {Ataca la cadena de peones.} g4 5.Ne5 Nf6 6.d4 d6 7.Nd3 Nxe4 8.Bxf4',
        idea: 'Contra …g5, h4 rompe la cadena. Recuperas el peón y tus piezas quedan activas.',
      },
    ],
  },
  {
    id: 'espanola',
    start: 'e4 e5 Nf3 Nc6 Bb5',
    name: 'Española (Ruy López)',
    side: 'w',
    family: 'e4',
    freq: 2,
    summary: '1.e4 e5 2.Nf3 Nc6 3.Bb5: atacas al defensor de e5. La apertura más clásica: presión lenta y duradera.',
    plans: {
      w: 'Enroca, ♖e1, c3 y d4. El alfil en b3 presiona f7 desde lejos.',
      b: 'Echa al alfil con …a6 y …b5, desarrolla y enroca. Cuidado con comer en e4 antes de tiempo.',
    },
    lines: [
      {
        name: 'Cerrada',
        as: 'w',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.Bb5 {Ataca al caballo que defiende e5.} a6 4.Ba4 Nf6 5.O-O Be7 6.Re1 b5 7.Bb3 d6 8.c3 O-O 9.h3 {Prepara d4 sin que te claven con …Bg4.}',
        idea: 'Enroque, ♖e1, c3 y h3 antes de d4. Es la estructura más jugada de la historia.',
      },
      {
        name: 'Variante del cambio',
        as: 'w',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Bxc6 {Cambias y doblas los peones negros.} dxc6 5.O-O f6 6.d4 exd4 7.Nxd4 c5 8.Nb3 Qxd1 9.Rxd1',
        idea: 'Tu mayoría 4 contra 3 en el flanco de rey vale mucho en el final.',
      },
      {
        name: 'Variante del cambio: si comen en e5',
        as: 'b',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Bxc6 dxc6 5.Nxe5?! {Parece que gana un peón…} Qd4! {Ataca el caballo y e4 a la vez.} 6.Nf3 Qxe4+ {Recuperas el peón y tienes la pareja de alfiles.}',
        idea: 'Tras ♗xc6 dxc6, e5 está defendido de forma indirecta: …Qd4 recupera el peón y te quedas la pareja de alfiles.',
      },
      {
        name: 'Berlinesa',
        as: 'b',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6 {La defensa más sólida.} 4.O-O Nxe4 5.d4 Nd6 6.Bxc6 dxc6 7.dxe5 Nf5 8.Qxd8+ Kxd8',
        idea: 'Se cambian damas muy pronto. Negras tienen la pareja de alfiles y una posición difícil de romper.',
      },
      {
        name: 'Trampa del arca de Noé',
        as: 'b',
        kind: 'trap',
        pgn: '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 d6 5.d4 b5 6.Bb3 Nxd4 7.Nxd4 exd4 8.Qxd4? {Recupera el peón… y cae.} c5! 9.Qd5 Be6 10.Qc6+ Bd7 11.Qd5 c4 {El alfil de b3 queda atrapado.}',
        idea: 'Con peones en a6, b5 y c5-c4, el alfil de b3 no tiene salida.',
      },
    ],
  },
  // ——— Con blancas, 1.d4 ———
  {
    id: 'londres',
    start: 'd4 d5 Bf4',
    name: 'Sistema Londres',
    side: 'w',
    family: 'd4',
    freq: 3,
    summary: 'd4, ♗f4, e3, c3, ♘f3 y ♗d3 casi contra todo. Poca teoría y un plan que se repite. Muy popular a tu nivel, con blancas y en contra.',
    plans: {
      w: 'Siempre la misma estructura. Saca el alfil a f4 antes de e3 para que no quede encerrado.',
      b: 'Ataca b2 con …c5 y …Qb6: el alfil de f4 ya no lo defiende. O cambia ese alfil con …Bd6.',
    },
    lines: [
      {
        name: 'Contra …d5 y …e6',
        as: 'w',
        pgn: '1.d4 d5 2.Bf4 {El alfil sale antes de e3: es la idea del Londres.} Nf6 3.e3 e6 4.Nf3 c5 5.c3 {Sujeta d4.} Nc6 6.Nbd2 Bd6 7.Bg3 {No cambies tu alfil bueno.} O-O 8.Bd3',
        idea: 'd4, ♗f4, e3, c3, ♘f3, ♘bd2 y ♗d3. Si negras ponen …Bd6, retira a g3.',
      },
      {
        name: 'Contra …c5 y …Qb6',
        as: 'w',
        pgn: '1.d4 d5 2.Bf4 c5 3.e3 Nc6 4.c3 Qb6 {Ataca b2.} 5.Qb3 {Lo más sencillo: ofrece cambiar damas.} c4 6.Qc2 e5 7.dxe5 {Cambia: no dejes que negras cierren el centro con ventaja.} Bf5 8.Qc1 {La dama se aparta y sigue defendiendo b2.}',
        idea: 'Contra …Qb6, ♕b3 defiende b2. Si negras juegan …c4 y …e5, cambia en e5 y lleva la dama a c1.',
      },
      {
        name: 'Contra …Bf5',
        as: 'w',
        pgn: '1.d4 d5 2.Bf4 Bf5 3.e3 e6 4.Nf3 Nf6 5.Bd3 {Ofrece cambiar alfiles.} Bxd3 6.Qxd3 c5 7.c3 Nc6 8.Nbd2',
        idea: 'Si negras sacan su alfil a f5, cámbialo con ♗d3: tu dama queda centralizada.',
      },
      {
        name: 'Contra la india de rey',
        as: 'w',
        pgn: '1.d4 Nf6 2.Bf4 g6 3.e3 Bg7 4.Nf3 O-O 5.Be2 d6 6.h3 {Casilla de retirada para el alfil y freno a …Ng4.}',
        idea: 'Contra el fianchetto, h3 da casilla al alfil (h2) y frena …Ng4 y …Bg4.',
      },
      {
        name: 'Con negras contra el Londres',
        as: 'b',
        pgn: '1.d4 d5 2.Bf4 c5! {Ataca d4 enseguida.} 3.e3 Nc6 4.c3 Qb6 {Y b2, que ya no defiende el alfil.} 5.Qb3 c4 {Gana espacio y echa a la dama.} 6.Qc2 e5! {Golpea el centro antes de que blancas se organicen.} 7.dxe5 Bf5 {Con tempo: ataca la dama otra vez.} 8.Qc1',
        idea: '…c5 y …Qb6 castigan que el alfil haya salido de c1. Luego …c4, …e5 y …Bf5 con tempo.',
      },
    ],
  },
  {
    id: 'gambito-dama',
    start: 'd4 d5 c4',
    name: 'Gambito de Dama',
    side: 'w',
    family: 'd4',
    freq: 3,
    summary: '1.d4 d5 2.c4: ofreces un peón de flanco para quitar a negras del centro. Aceptado, rehusado o eslava: aquí están las tres.',
    plans: {
      w: 'Presiona d5 con c4, ♘c3 y ♗g5. Si negras aceptan el peón, toma el centro con e4.',
      b: 'Sostén d5 con …e6 o …c6. Si aceptas el peón, no intentes quedártelo.',
    },
    lines: [
      {
        name: 'Rehusado clásico',
        as: 'w',
        pgn: '1.d4 d5 2.c4 {Ofrece el peón de c4.} e6 {Rehusado: sólido.} 3.Nc3 Nf6 4.Bg5 {Clava el caballo que defiende d5.} Be7 5.e3 O-O 6.Nf3 Nbd7 7.Rc1 c6 8.Bd3 dxc4 9.Bxc4 Nd5',
        idea: 'Presión sobre d5 con ♘c3 y ♗g5, torre a c1 y desarrollo completo antes de atacar.',
      },
      {
        name: 'Rehusado: variante del cambio',
        as: 'w',
        pgn: '1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.cxd5 exd5 5.Bg5 c6 6.e3 Be7 7.Bd3 Nbd7 8.Qc2 O-O 9.Nge2',
        idea: 'Estructura fija: más adelante, b4-b5 (ataque de minorías) crea debilidades en el flanco de dama negro.',
      },
      {
        name: 'Aceptado con 3.e4',
        as: 'w',
        pgn: '1.d4 d5 2.c4 dxc4 {Gambito aceptado.} 3.e4 {Toma el centro: el peón de c4 lo recuperarás.} e5 4.Nf3 exd4 5.Bxc4 Nc6 6.O-O Be6 7.Bxe6 fxe6 8.Qb3',
        idea: 'Contra el gambito aceptado, e4 y ♗xc4. Tu centro y tu desarrollo valen más que el peón.',
      },
      {
        name: 'Aceptado: castigar …b5',
        as: 'w',
        kind: 'trap',
        pgn: '1.d4 d5 2.c4 dxc4 3.e3 b5?! {Intenta quedarse el peón.} 4.a4 c6 5.axb5 cxb5? {Lo natural… y pierde una pieza.} 6.Qf3! {Ataca la torre de a8: negras pierden una pieza.}',
        idea: 'Si negras defienden el peón de c4 con …b5, a4 y ♕f3 por la gran diagonal.',
      },
      {
        name: 'Eslava (para negras)',
        as: 'b',
        pgn: '1.d4 d5 2.c4 c6 {Defensa eslava: sostiene d5 sin encerrar el alfil de c8.} 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5 6.e3 e6 7.Bxc4 Bb4 8.O-O O-O',
        idea: 'Tu alfil sale a f5 antes de …e6. Estructura sólida y sin piezas encerradas.',
      },
      {
        name: 'Trampa del elefante (para negras)',
        as: 'b',
        kind: 'trap',
        pgn: '1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Nbd7 {Parece que deja caer d5…} 5.cxd5 exd5 6.Nxd5? Nxd5! {Entrega la dama.} 7.Bxd8 Bb4+ 8.Qd2 Bxd2+ 9.Kxd2 Kxd8 {Negras ganan una pieza.}',
        idea: 'El caballo de f6 parece clavado, pero …Bb4+ recupera la dama con una pieza de más.',
      },
      {
        name: 'Contragambito Albin',
        as: 'w',
        pgn: '1.d4 d5 2.c4 e5 {Contragambito Albin: agresivo pero dudoso.} 3.dxe5 d4 4.Nf3! {Desarrolla sin caer en trampas.} Nc6 5.g3 Be6 6.Nbd2 Qd7 7.Bg2',
        idea: 'Contra el Albin, ♘f3, g3 y ♗g2. Nunca e3 pronto: hay una trampa famosa.',
      },
      {
        name: 'Trampa de Lasker (para negras)',
        as: 'b',
        kind: 'trap',
        pgn: '1.d4 d5 2.c4 e5 3.dxe5 d4 4.e3?! Bb4+ 5.Bd2 dxe3 6.Bxb4? exf2+ 7.Ke2 fxg1=N+! {Corona caballo con jaque.} 8.Ke1 Qh4+',
        idea: 'La coronación en caballo da jaque y gana tiempo: blancas pierden mucho material.',
      },
    ],
  },
  // ——— Con negras contra 1.e4 ———
  {
    id: 'siciliana',
    start: 'e4 c5',
    name: 'Siciliana',
    side: 'b',
    family: 'e4',
    freq: 3,
    summary: '1.e4 c5: la defensa más jugada del mundo. Desequilibrada: negras juegan para ganar, no solo para igualar.',
    plans: {
      w: 'Abre con ♘f3 y d4, o evita la teoría con c3 (Alapin) o ♘c3 y f4.',
      b: 'Cambia tu peón c por el d blanco (…cxd4) y usa la columna c. Desarrollo con …d6, …Nf6 y …g6.',
    },
    lines: [
      {
        name: 'Dragón',
        as: 'b',
        pgn: '1.e4 c5 2.Nf3 d6 3.d4 cxd4 {Cambias un peón de flanco por uno central.} 4.Nxd4 Nf6 5.Nc3 g6 {Dragón: el alfil irá a g7, a la gran diagonal.} 6.Be3 Bg7 7.f3 O-O 8.Qd2 Nc6',
        idea: 'Alfil en g7, enroque y …Nc6. Tu juego está en la columna c y en la gran diagonal.',
      },
      {
        name: 'Dragón contra 6.Be2',
        as: 'b',
        pgn: '1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 g6 6.Be2 {La línea tranquila.} Bg7 7.O-O O-O 8.Be3 Nc6',
        idea: 'Mismo plan: …Bg7, enroque y …Nc6. Luego …d5 si puedes.',
      },
      {
        name: 'Contra la Alapin (2.c3)',
        as: 'b',
        pgn: '1.e4 c5 2.c3 {Prepara d4.} Nf6! {Ataca e4 antes de que llegue d4.} 3.e5 Nd5 4.d4 cxd4 5.Nf3 Nc6 6.cxd4 d6',
        idea: 'Contra 2.c3, …Nf6 y …Nd5. Luego atacas el peón de e5 con …d6.',
      },
      {
        name: 'Alapin (para blancas)',
        as: 'w',
        pgn: '1.e4 c5 2.c3 {Evita toda la teoría de la Siciliana.} d5 3.exd5 Qxd5 4.d4 Nf6 5.Nf3 e6 6.Be2',
        idea: 'c3 prepara d4 y te deja un centro de peones. Desarrollo sencillo y enroque.',
      },
      {
        name: 'Contra el gambito Smith-Morra',
        as: 'b',
        pgn: '1.e4 c5 2.d4 cxd4 3.c3 {Gambito Smith-Morra.} Nf6! {No hace falta comer: ataca e4.} 4.e5 Nd5 5.cxd4 d6 6.Nf3 Nc6',
        idea: 'Contra el Smith-Morra, …Nf6 en vez de comer: pasas a una Alapin sin riesgos.',
      },
      {
        name: 'Smith-Morra: trampa siberiana',
        as: 'b',
        kind: 'trap',
        pgn: '1.e4 c5 2.d4 cxd4 3.c3 dxc3 4.Nxc3 Nc6 5.Nf3 e6 6.Bc4 Qc7 7.O-O Nf6 8.Qe2 Ng4! {Amenaza ♛h2#.} 9.h3? Nd4! {Ataca la dama y vuelve a amenazar mate.} 10.Nxd4? Qh2#',
        idea: 'Dama en c7 y caballo en g4 apuntan a h2. Si blancas juegan h3, …Nd4 decide.',
      },
      {
        name: 'Contra el Gran Premio',
        as: 'b',
        pgn: '1.e4 c5 2.Nc3 Nc6 3.f4 {Ataque Gran Premio.} g6 4.Nf3 Bg7 5.Bb5 Nd4! {Ataca el alfil y gana la pareja.} 6.O-O Nxb5 7.Nxb5 d6',
        idea: 'Contra ♗b5, …Nd4 cambia el alfil y te quedas con la pareja de alfiles.',
      },
    ],
  },
  {
    id: 'francesa',
    start: 'e4 e6 d4 d5',
    name: 'Francesa',
    side: 'b',
    family: 'e4',
    freq: 2,
    summary: '1.e4 e6 y 2…d5: atacas e4 con un peón protegido. Sólida, con planes claros contra la cadena de peones blanca.',
    plans: {
      w: 'Gana espacio con e5 y ataca en el flanco de rey.',
      b: 'Ataca la base de la cadena con …c5 y …f6. Tu alfil de c8 es el problema: sácalo o cámbialo.',
    },
    lines: [
      {
        name: 'Avance',
        as: 'b',
        pgn: '1.e4 e6 2.d4 d5 {Ataca e4.} 3.e5 {Avance: gana espacio.} c5! {Ataca la base de la cadena.} 4.c3 Nc6 5.Nf3 Qb6 {Más presión sobre d4.} 6.Be2 cxd4 7.cxd4 Nh6 {El caballo va a f5, a atacar d4.}',
        idea: 'Contra la cadena e5-d4, ataca d4 con …c5, …Nc6, …Qb6 y …Nf5.',
      },
      {
        name: 'Avance (para blancas)',
        as: 'w',
        pgn: '1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.a3 {Prepara b4 para ganar aún más espacio.} c4 7.Nbd2',
        idea: 'e5 gana espacio; c3 y ♘f3 sostienen d4. a3 y b4 ganan más terreno.',
      },
      {
        name: 'Cambio',
        as: 'b',
        pgn: '1.e4 e6 2.d4 d5 3.exd5 exd5 {Estructura simétrica.} 4.Bd3 Nc6 5.c3 Bd6 6.Nf3 Nge7 7.O-O Bg4',
        idea: 'Tras el cambio, tu alfil de c8 queda libre: sácalo a g4 o f5.',
      },
      {
        name: 'Clásica 3.Nc3 Nf6',
        as: 'b',
        pgn: '1.e4 e6 2.d4 d5 3.Nc3 Nf6 4.e5 Nfd7 5.f4 c5 6.Nf3 Nc6 7.Be3 cxd4 8.Nxd4 Bc5',
        idea: 'Contra e5, el caballo vuelve a d7 y …c5 ataca la cadena.',
      },
      {
        name: 'Clásica con 4.Bg5',
        as: 'b',
        pgn: '1.e4 e6 2.d4 d5 3.Nc3 Nf6 4.Bg5 Be7 5.e5 Nfd7 6.Bxe7 Qxe7 7.f4 O-O 8.Nf3 c5',
        idea: 'Cambia alfiles en e7 y ataca el centro con …c5.',
      },
      {
        name: 'Tarrasch 3.Nd2',
        as: 'b',
        pgn: '1.e4 e6 2.d4 d5 3.Nd2 c5 4.exd5 Qxd5 5.Ngf3 cxd4 6.Bc4 Qd6 7.O-O Nf6 8.Nb3 Nc6',
        idea: 'Contra 3.♘d2, …c5 abre el centro enseguida. Tu dama aguanta bien en d6.',
      },
    ],
  },
  {
    id: 'caro-kann',
    start: 'e4 c6 d4 d5',
    name: 'Caro-Kann',
    side: 'b',
    family: 'e4',
    freq: 2,
    summary: '1.e4 c6 y 2…d5: muy sólida, con estructuras que se repiten. Tu alfil sale antes de …e6.',
    plans: {
      w: 'Gana espacio con e5 o juega por las casillas que deja libres …c6.',
      b: 'Saca el alfil a f5 o g4 antes de …e6, desarrolla y rompe con …c5.',
    },
    lines: [
      {
        name: 'Avance',
        as: 'b',
        pgn: '1.e4 c6 2.d4 d5 3.e5 Bf5 {El alfil sale antes de …e6.} 4.Nf3 e6 5.Be2 c5 {Ataca el centro.} 6.Be3 cxd4 7.Nxd4 Ne7',
        idea: 'Alfil a f5, …e6 y …c5 contra la cadena.',
      },
      {
        name: 'Cambio',
        as: 'b',
        pgn: '1.e4 c6 2.d4 d5 3.exd5 cxd5 4.Bd3 Nc6 5.c3 Nf6 6.Bf4 Bg4',
        idea: 'Estructura simétrica: …Nc6, …Nf6 y alfil a g4.',
      },
      {
        name: 'Clásica',
        as: 'b',
        pgn: '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6 6.h4 h6 7.Nf3 Nd7 8.h5 Bh7',
        idea: '…Bf5 y …Bg6; cuando blancas empujan h4-h5, …h6 y …Bh7 conservan tu alfil.',
      },
      {
        name: 'Ataque Panov',
        as: 'b',
        pgn: '1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 5.Nc3 e6 6.Nf3 Be7',
        idea: 'Contra c4, …Nf6 y …e6: sólido, con juego contra el peón de d4.',
      },
      {
        name: 'Dos caballos',
        as: 'b',
        pgn: '1.e4 c6 2.Nc3 d5 3.Nf3 Bg4 4.h3 Bxf3 5.Qxf3 e6',
        idea: 'Cambia el alfil por el caballo de f3 y juega …e6: sólido y sin riesgos.',
      },
      {
        name: 'Avance (para blancas)',
        as: 'w',
        pgn: '1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6 5.Be2 c5 6.Be3',
        idea: 'Ganas espacio con e5 y desarrollas sin prisa: ♘f3, ♗e2 y ♗e3.',
      },
      {
        name: 'Trampa del mate ahogado',
        as: 'w',
        kind: 'trap',
        pgn: '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nd7 5.Qe2 {Jugada rara que prepara una trampa.} Ngf6? {Natural… y pierde.} 6.Nd6#',
        idea: 'El peón de e7 está clavado por la dama de e2: no puede comer en d6.',
      },
    ],
  },
  {
    id: 'escandinava',
    start: 'e4 d5',
    name: 'Escandinava',
    side: 'b',
    family: 'e4',
    freq: 3,
    summary: '1.e4 d5: atacas e4 desde la primera jugada. Muy popular a tu nivel porque evita la teoría.',
    plans: {
      w: 'Desarrolla con tempo atacando a la dama (♘c3) y ocupa el centro con d4.',
      b: 'Pon la dama a salvo (a5 o d6), desarrolla los alfiles fuera de la cadena y juega …c6 y …e6.',
    },
    lines: [
      {
        name: 'Con …Qa5',
        as: 'b',
        pgn: '1.e4 d5 {Ataca e4.} 2.exd5 Qxd5 3.Nc3 {Ataca la dama.} Qa5 {Casilla segura.} 4.d4 Nf6 5.Nf3 c6 6.Bc4 Bf5 7.Bd2 e6',
        idea: 'Dama en a5, …c6, …Bf5 y …e6: una estructura sólida tipo Caro-Kann.',
      },
      {
        name: 'Con …Qd6',
        as: 'b',
        pgn: '1.e4 d5 2.exd5 Qxd5 3.Nc3 Qd6 {Más moderna: la dama vigila el centro.} 4.d4 Nf6 5.Nf3 a6 {Quita b5 al caballo.} 6.Be2 Nc6 7.O-O Bf5',
        idea: 'Con la dama en d6, …a6 evita ♘b5. Luego …Nc6 y …Bf5.',
      },
      {
        name: 'Moderna 2…Nf6',
        as: 'b',
        pgn: '1.e4 d5 2.exd5 Nf6 {Recuperas el peón con el caballo.} 3.d4 Nxd5 4.Nf3 g6 5.Be2 Bg7 6.O-O O-O',
        idea: 'Recupera con el caballo y haz el fianchetto: posición sana.',
      },
      {
        name: 'Para blancas',
        as: 'w',
        pgn: '1.e4 d5 2.exd5 Qxd5 3.Nc3 {Desarrolla con tempo.} Qa5 4.d4 Nf6 5.Nf3 c6 6.Bc4',
        idea: '♘c3 ataca la dama; luego d4, ♘f3 y ♗c4.',
      },
    ],
  },
  {
    id: 'petrov',
    start: 'e4 e5 Nf3 Nf6',
    name: 'Petrov y gambito Stafford',
    side: 'b',
    family: 'e4',
    freq: 2,
    summary: '1.e4 e5 2.Nf3 Nf6: contraatacas e4. La Petrov es muy sólida; el gambito Stafford, un truco muy visto en partidas online.',
    plans: {
      w: 'Tras ♘xe5, no copies: no comas en e4 a ciegas. Contra el Stafford, desarrollo tranquilo y h3.',
      b: 'Primero …d6 para echar al caballo, luego …Nxe4. Nunca …Nxe4 directo.',
    },
    lines: [
      {
        name: 'Petrov principal',
        as: 'b',
        pgn: '1.e4 e5 2.Nf3 Nf6 {Contraataca e4.} 3.Nxe5 d6! {Primero echa al caballo.} 4.Nf3 Nxe4 {Ahora sí.} 5.d4 d5 6.Bd3 Nc6 7.O-O Be7',
        idea: 'El orden importa: …d6 primero, …Nxe4 después.',
      },
      {
        name: 'Petrov: castigar 3…Nxe4?',
        as: 'w',
        pgn: '1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nxe4?! {Copiar es una imprecisión.} 4.Qe2! {Ataca el caballo por la columna e.} Qe7 5.Qxe4 d6 6.d4 dxe5 7.dxe5 {Te quedas con un peón de más.}',
        idea: 'Tras …Nxe4, ♕e2: si el caballo se aparta, ♘c6+ descubre jaque y gana la dama.',
      },
      {
        name: 'Petrov: el jaque descubierto',
        as: 'w',
        kind: 'trap',
        pgn: '1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nxe4?! 4.Qe2! Nf6? 5.Nc6+ {Jaque descubierto: la dama de d8 cae.}',
        idea: 'El caballo se aparta con jaque de la dama y ataca la dama negra.',
      },
      {
        name: 'Gambito Stafford: la trampa',
        as: 'b',
        kind: 'trap',
        pgn: '1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nc6?! {Gambito Stafford: da un peón para atacar rápido.} 4.Nxc6 dxc6 5.d3 Bc5 6.Bg5? Nxe4! {Entrega la dama.} 7.Bxd8? Bxf2+ 8.Ke2 Bg4#',
        idea: 'Con alfiles en c5 y g4 y caballo en e4, el rey blanco queda sin casillas.',
      },
      {
        name: 'Gambito Stafford: otra trampa',
        as: 'b',
        kind: 'trap',
        pgn: '1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nc6 4.Nxc6 dxc6 5.e5 Ne4?! 6.d3? Bc5! 7.dxe4? Bxf2+ 8.Ke2 Bg4+ {Jaque y la dama de d1 cae.}',
        idea: 'El caballo de e4 es cebo: …Bxf2+ y …Bg4+ ganan la dama.',
      },
      {
        name: 'Contra el Stafford (para blancas)',
        as: 'w',
        pgn: '1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nc6 4.Nxc6 dxc6 5.Nc3 {Defiende e4 con calma.} Bc5 6.h3! {Quita g4 a las piezas negras: sin …Ng4 ni …Bg4 no hay ataque.} O-O 7.d3 Re8 8.Be2',
        idea: 'Contra el Stafford: ♘c3, h3, d3 y ♗e2. Sin prisas, y el peón de más es tuyo.',
      },
    ],
  },
  // ——— Con negras contra 1.d4 ———
  {
    id: 'india-rey',
    start: 'd4 Nf6 c4 g6',
    name: 'India de Rey',
    side: 'b',
    family: 'd4',
    freq: 2,
    summary:
      '1.d4 Nf6 2.c4 g6: dejas que blancas ocupen el centro y luego lo atacas con …e5. El mismo esquema casi contra todo, y un ataque al rey cuando el centro se cierra.',
    plans: {
      w: 'Ocupa el centro con c4, e4 y d4, y ataca en el flanco de dama con b4 y c5.',
      b: 'Fianchetto, enroque, …d6 y …e5. Si blancas cierran el centro con d5, ataca al rey con …f5, …f4 y …g5.',
    },
    ideas: [
      {
        title: 'El esquema',
        at: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O',
        text: 'Alfil a g7, enroque y …d6. Dejas que blancas pongan tres peones en el centro: no es un descuido, es el plan. El alfil de g7 los mira desde lejos y en cuanto puedas los vas a atacar.',
      },
      {
        title: 'La ruptura …e5',
        at: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5',
        text: 'Con …e5 discutes el centro y abres la diagonal del alfil de c8. Contra casi todo lo que haga blancas, esta es tu jugada: si cambian en e5, el final es igual; si cierran con d5, empieza tu ataque.',
      },
      {
        title: 'Si cierran con d5: …f5',
        at: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5',
        text: 'Con el centro cerrado, el caballo se va a e7, el otro a d7 para dejar paso al peón f, y …f5. Tu ataque va contra el rey blanco.',
      },
      {
        title: 'Carrera de ataques',
        at: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5 Bd2 Nf6 f3 f4 g4 g5',
        text: 'Blancas atacan en el flanco de dama (c5, cxd6) y tú en el de rey (…g4, …h5, …Ng6). No pierdas tiempo defendiendo el otro lado: gana quien llega antes al rey.',
      },
      {
        title: 'Contra el Londres y los sistemas tranquilos',
        at: 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3 c5',
        text: 'Si blancas no juegan c4, el esquema es el mismo: …g6, …Bg7, enroque y …d6. Luego golpea el centro con …c5 (o …e5 si tienes la casilla preparada).',
      },
    ],
    lines: [
      {
        // El nombre es el id de la tarjeta de repaso: no cambiarlo (es el ataque Mar del Plata).
        name: 'Clásica',
        as: 'b',
        pgn: '1.d4 Nf6 2.c4 g6 {El alfil irá a g7, apuntando al centro.} 3.Nc3 Bg7 4.e4 d6 {No discutas e4 todavía: prepara …e5.} 5.Nf3 O-O 6.Be2 e5! {La ruptura de la India de Rey: golpea d4.} 7.O-O Nc6 {Más presión sobre d4.} 8.d5 {Blancas cierran el centro.} Ne7 {El caballo se va al flanco de rey, donde vas a atacar.} 9.Ne1 Nd7 {Deja libre el peón f para jugar …f5.} 10.Nd3 f5! {Empieza el ataque.} 11.Bd2 Nf6 12.f3 f4 {Gana espacio y encierra al alfil de d2.} 13.g4 g5! {Los peones avanzan: siguen …h5, …Ng6 y …Rf7.}',
        idea: 'Blancas atacan en el flanco de dama y tú en el de rey (…f5, …f4, …g5, …g4). Gana quien llega antes: no pierdas tiempo defendiendo el otro lado.',
      },
      {
        name: 'Si blancas juegan 9.c5 demasiado pronto',
        as: 'b',
        pgn: '1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Nf3 O-O 6.Be2 e5 7.O-O Nc6 8.d5 Ne7 9.c5? {Sin preparar con b4, el peón de c5 se puede comer.} dxc5! {Un peón más: blancas tendrán que buscar compensación.}',
        idea: 'c5 es el plan de blancas, pero necesita b4 antes. Si lo juegan sin preparar, cómete el peón.',
      },
      {
        name: 'Clásica: blancas cierran con 7.d5',
        as: 'b',
        pgn: '1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Nf3 O-O 6.Be2 e5 7.d5 a5 {Frena b4 y deja la casilla c5 para tu caballo.} 8.Bg5 h6 {Pregunta al alfil.} 9.Bh4 Na6 {Camino de c5.} 10.Nd2 Qe8 {Quita la clavada del caballo de f6.} 11.O-O Nh7 12.a3 f5 {La ruptura de siempre.}',
        idea: 'Contra d5 temprano: …a5 para frenar b4, el caballo a c5 y, cuando puedas, …f5.',
      },
      {
        name: 'Clásica: cambio de damas 7.dxe5',
        as: 'b',
        pgn: '1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Nf3 O-O 6.Be2 e5 7.dxe5 dxe5 8.Qxd8 Rxd8 {Sin damas no hay ataque, pero tampoco problemas.} 9.Bg5 Re8 {La torre defiende e5.} 10.Nd5 Nxd5 11.cxd5 c6 12.Bc4 cxd5 13.Bxd5 Nd7 {Igualdad: tu alfil de g7 será bueno en el final.}',
        idea: 'El cambio de damas no da nada a blancas: defiende e5 con la torre, cambia caballos y el final está igualado.',
      },
      {
        name: 'Si blancas empujan 6.e5',
        as: 'b',
        pgn: '1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Nf3 O-O 6.e5? {Empuja antes de tiempo: el peón se quedará flojo.} dxe5! 7.dxe5?! Qxd1+ 8.Nxd1 Ng4! {Ataca e5 y no hay forma buena de defenderlo.} 9.Bf4 Nc6 {El peón de e5 cae: te quedas con uno de más.}',
        idea: 'Si blancas empujan e5 sin apoyo, cambia en e5, cambia damas y ataca el peón con …Ng4 y …Nc6.',
      },
      {
        name: 'Sämisch 5.f3',
        as: 'b',
        pgn: '1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.f3 {Refuerza e4 y prepara Be3, Qd2 y g4.} O-O 6.Be3 e5 7.d5 Nh5 {Mira a f4 y deja paso al peón f.} 8.Qd2 f5 {La ruptura de siempre.} 9.O-O-O Nd7 {Con los reyes en lados opuestos, también puedes atacar con …a6 y …b5.}',
        idea: 'Contra f3 también …e5. Si blancas cierran con d5, …Nh5 y …f5; si enrocan largo, ataca su rey con los peones del flanco de dama.',
      },
      {
        name: 'Contra los Cuatro Peones (5.f4)',
        as: 'b',
        pgn: '1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.f4 {Mucho centro… y mucho que defender.} O-O 6.Nf3 c5! {Golpea d4 antes de que blancas se organicen.} 7.d5 e6 {Abre la columna e.} 8.Be2 exd5 9.cxd5 Re8 {La torre presiona e4.}',
        idea: 'Contra tanto centro, golpéalo enseguida con …c5 y …e6. La torre en e8 apunta a e4 y el alfil de g7 respira.',
      },
      {
        name: 'Averbakh (5.Be2 y 6.Bg5)',
        as: 'b',
        pgn: '1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Be2 O-O 6.Bg5 {Clava el caballo y frena …e5.} c5 {Golpea d4 por el otro lado.} 7.d5 h6 8.Be3 e6 9.Qd2 exd5 10.exd5 Kh7 {El rey sale de la diagonal del alfil; luego …Re8.}',
        idea: 'Si el alfil de g5 frena …e5, ataca el centro con …c5 y …e6.',
      },
      {
        name: 'Fianchetto blanco',
        as: 'b',
        pgn: '1.d4 Nf6 2.c4 g6 3.Nf3 Bg7 4.g3 O-O 5.Bg2 d6 6.O-O Nbd7 {El caballo apoya …e5.} 7.Nc3 e5 8.e4 c6 {Da aire a la dama y prepara …Qb6.} 9.h3 Qb6',
        idea: 'Mismo esquema: …d6, …Nbd7 y …e5. Luego …c6 y …Qb6 o …Re8.',
      },
      {
        name: 'Contra el Londres (2.Bf4)',
        as: 'b',
        pgn: '1.d4 Nf6 2.Bf4 {El Londres: muy común a tu nivel.} g6 3.e3 Bg7 4.Nf3 O-O 5.Be2 d6 6.h3 c5! {Golpea d4: el alfil de f4 ya no defiende b2.} 7.O-O Qb6 {Ataca b2 y d4. Ojo: si blancas juegan Nbd2, no te comas b2, porque Nc4 te complica.} 8.Qc1 Be6 9.c3 cxd4 10.exd4 Nc6 {Desarrollo cómodo y presión en la columna c.}',
        idea: 'Contra el Londres, el mismo esquema y …c5 con …Qb6: el alfil de f4 dejó b2 sin defensa.',
      },
      {
        name: 'Contra el Colle (2.Nf3 y e3)',
        as: 'b',
        pgn: '1.d4 Nf6 2.Nf3 g6 3.e3 Bg7 4.Bd3 O-O 5.O-O d6 6.c3 Nbd7 7.e4 e5 {El esquema de siempre: …d6, …Nbd7 y …e5.} 8.Re1 Re8',
        idea: 'Contra los sistemas tranquilos no cambies nada: enroca, …d6, …Nbd7 y …e5.',
      },
    ],
  },
  {
    id: 'englund',
    start: 'd4 e5',
    name: 'Gambito Englund',
    side: 'b',
    family: 'd4',
    freq: 1,
    summary: '1.d4 e5: un gambito dudoso con una trampa famosa. Aprende a no caer y, si quieres, a tenderla.',
    plans: {
      w: 'Quédate el peón con calma: ♘f3, ♕d5 o ♘c3, y no dejes b2 colgando.',
      b: 'Recuperar el peón de e5 y tender la trampa de …Qb4+.',
    },
    lines: [
      {
        name: 'La trampa',
        as: 'b',
        kind: 'trap',
        pgn: '1.d4 e5?! {Gambito Englund.} 2.dxe5 Nc6 3.Nf3 Qe7 {Presiona e5… y prepara …Qb4+.} 4.Bf4 Qb4+ {Jaque y ataque a b2.} 5.Bd2 Qxb2 6.Bc3? {Ataca la dama… y cae.} Bb4! 7.Qd2? Bxc3 8.Qxc3? Qc1#',
        idea: 'Solo funciona si blancas juegan ♗c3: con la dama en b2, …Bb4 y …Qc1# aprovechan que el rey no tiene casillas.',
      },
      {
        name: 'Cómo pararlo (para blancas)',
        as: 'w',
        pgn: '1.d4 e5 2.dxe5 Nc6 3.Nf3 Qe7 4.Bf4 Qb4+ 5.Bd2 Qxb2 6.Nc3! {Desarrolla y amenaza ♖b1, atrapando la dama.} Bb4 7.Rb1 Qa3 8.Nd5 {Ataca el alfil y c7: blancas ganan.}',
        idea: 'Si negras se comen b2, ♘c3 y ♖b1 cazan la dama. Lo único prohibido es ♗c3.',
      },
    ],
  },
]

export const openingById = (id: string) => LIBRARY.find((o) => o.id === id)

// Los árboles se construyen una vez, cuando hacen falta.
const trees = new Map<string, TreeNode>()
export function treeOf(op: Opening): TreeNode {
  let t = trees.get(op.id)
  if (!t) {
    t = buildTree(op)
    trees.set(op.id, t)
  }
  return t
}

/** Líneas por sesión de estudio: las que aún no sabes primero; si ya las sabes todas, se repasan. */
const LINES_PER_SESSION = 4

/** Las líneas de una sesión de estudio: las de tu bando que aún no has aprendido, en el orden de la biblioteca. */
export function sessionLines(op: Opening, cards: Record<string, unknown>): { id: string; learn: boolean }[] {
  const ids = op.lines.filter((l) => l.as === op.side && l.kind !== 'trap').map((l) => libLineId(op, l.name))
  const fresh = ids.filter((id) => !cards[id])
  const pick = fresh.length ? fresh : ids
  return pick.slice(0, LINES_PER_SESSION).map((id) => ({ id, learn: !cards[id] }))
}

/** Id estable de una línea de la biblioteca para el repaso espaciado: «lib:<apertura>:<línea>». */
export const libLineId = (op: Opening, name: string) => `lib:${op.id}:${slug(name)}`

export type LibLineInfo = { line: Line; color: 'w' | 'b'; group: string; trap: boolean }

export function libLine(id: string): LibLineInfo | null {
  if (!id.startsWith('lib:')) return null
  const [, opId, ls] = id.split(':')
  const op = openingById(opId)
  const l = op?.lines.find((x) => slug(x.name) === ls)
  if (!op || !l) return null
  // El repaso usa la misma línea sin comentarios ni marcas.
  const moves = l.pgn
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .trim()
    .split(/\s+/)
    .map((m) => m.replace(/[?!]+$/, ''))
  return { line: { id, name: l.name, moves, idea: l.idea }, color: l.as, group: op.name, trap: l.kind === 'trap' }
}

/** Ruta recomendada para pasar de 700 a 1500 (orden de estudio). */
export const ROUTE = [
  { title: 'Defiéndete de los ataques rápidos', text: 'Mate del pastor y las trampas más comunes. Es lo que más partidas decide a tu nivel.', ids: ['pastor'] },
  { title: 'Una apertura con blancas', text: 'Italiana (si te gusta atacar) o Londres (si prefieres un plan fijo).', ids: ['italiana', 'londres'] },
  { title: 'Una defensa contra 1.e4', text: '…e5 (estudia la Italiana y el Mate del pastor desde el lado negro) o la Caro-Kann si quieres algo sólido.', ids: ['italiana', 'caro-kann'] },
  { title: 'Una defensa contra 1.d4', text: 'Gambito de Dama Rehusado (…d5 y …e6, sólido) o la India de Rey (…g6, …d6 y …e5, para atacar), las dos con su versión contra el Londres.', ids: ['gambito-dama', 'india-rey'] },
  { title: 'Lo que te van a jugar', text: 'Siciliana, Francesa, Gambito de Rey, Stafford: no hace falta jugarlas, sí saber contestarlas.', ids: ['siciliana', 'francesa', 'gambito-rey', 'petrov'] },
]
