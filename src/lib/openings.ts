import { libLine } from './library'

// Repertorio de aperturas para principiantes: pocas líneas, sólidas y con planes sencillos.
// Las jugadas van en notación SAN inglesa (la misma que el resto de la app).

export type Line = { id: string; name: string; moves: string[]; idea: string }
export type Repertoire = {
  id: string
  name: string
  color: 'w' | 'b'
  /** Para las de negras: contra qué primera jugada de blancas. */
  against?: 'e4' | 'd4'
  summary: string
  lines: Line[]
}

const san = (pgn: string) => pgn.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/)

export const REPERTOIRES: Repertoire[] = [
  {
    id: 'londres',
    name: 'Sistema Londres',
    color: 'w',
    summary: 'Con blancas: d4, Bf4, e3, c3, Nf3 y Bd3 casi contra todo. Poca teoría y planes claros.',
    lines: [
      {
        id: 'londres-e6',
        name: 'Contra …d5 y …e6',
        moves: san('1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 c5 5.c3 Nc6 6.Nbd2 Bd6 7.Bg3 O-O 8.Bd3'),
        idea: 'Siempre la misma estructura: d4, Bf4, e3, c3, Nf3, Nbd2 y Bd3. Si el rival pone …Bd6, retira a g3 para no cambiar tu alfil bueno.',
      },
      {
        id: 'londres-c5',
        name: 'Contra …c5 pronto',
        moves: san('1.d4 d5 2.Bf4 c5 3.e3 Nc6 4.c3 Nf6 5.Nd2 e6 6.Ngf3 Bd6 7.Bg3 O-O 8.Bd3'),
        idea: 'Contra …c5, c3 sujeta d4. El plan no cambia: Nd2, Ngf3, Bd3 y enroque.',
      },
      {
        id: 'londres-bf5',
        name: 'Contra …Bf5',
        moves: san('1.d4 d5 2.Bf4 Bf5 3.e3 e6 4.Nf3 Nf6 5.Bd3 Bxd3 6.Qxd3 c5 7.c3 Nc6 8.Nbd2'),
        idea: 'Si el rival saca su alfil a f5, cámbialo con Bd3: tu dama queda centralizada y tu desarrollo, cómodo.',
      },
      {
        id: 'londres-g6',
        name: 'Contra la india de rey (…g6)',
        moves: san('1.d4 Nf6 2.Bf4 g6 3.e3 Bg7 4.Nf3 O-O 5.Be2 d6 6.h3'),
        idea: 'Contra el fianchetto, h3 da una casilla de retirada a tu alfil (h2) y frena …Ng4 o …Bg4.',
      },
    ],
  },
  {
    id: 'italiana',
    name: 'Apertura Italiana',
    color: 'w',
    summary: 'Con blancas: 1.e4 y desarrollo rápido. Incluye respuestas sencillas a la Siciliana, la Francesa, la Caro-Kann y la Escandinava.',
    lines: [
      {
        id: 'italiana-piano',
        name: 'Giuoco Piano',
        moves: san('1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d3 d6 6.O-O O-O 7.Re1 a6 8.Bb3'),
        idea: 'c3 y d3 dan una posición sólida. Bb3 pone a salvo tu alfil de …d5 o …Na5.',
      },
      {
        id: 'italiana-2c',
        name: 'Contra …Nf6 (dos caballos)',
        moves: san('1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3 Be7 5.O-O O-O 6.Re1 d6 7.c3'),
        idea: 'd3 protege e4 sin complicaciones. Enroca, Re1 y c3 para preparar d4 más adelante.',
      },
      {
        id: 'italiana-alapin',
        name: 'Contra la Siciliana (Alapin)',
        moves: san('1.e4 c5 2.c3 d5 3.exd5 Qxd5 4.d4 Nf6 5.Nf3 e6 6.Be2'),
        idea: 'c3 prepara d4 y te ahorra la enorme teoría de la Siciliana.',
      },
      {
        id: 'italiana-francesa',
        name: 'Contra la Francesa (avance)',
        moves: san('1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.a3'),
        idea: 'e5 gana espacio; c3 y Nf3 sostienen d4. a3 prepara b4 para ganar aún más espacio.',
      },
      {
        id: 'italiana-caro',
        name: 'Contra la Caro-Kann (avance)',
        moves: san('1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6 5.Be2 c5 6.Be3'),
        idea: 'Ganas espacio con e5 y desarrollas sin prisa: Nf3, Be2 y Be3.',
      },
      {
        id: 'italiana-escandinava',
        name: 'Contra la Escandinava',
        moves: san('1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5 4.d4 Nf6 5.Nf3 c6 6.Bc4'),
        idea: 'Nc3 desarrolla con tempo atacando a la dama; luego d4, Nf3 y Bc4.',
      },
    ],
  },
  {
    id: 'caro',
    name: 'Defensa Caro-Kann',
    color: 'b',
    against: 'e4',
    summary: 'Con negras contra 1.e4: …c6 y …d5. Muy sólida, con estructuras que se repiten.',
    lines: [
      {
        id: 'caro-avance',
        name: 'Variante del avance',
        moves: san('1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6 5.Be2 c5 6.Be3 cxd4 7.Nxd4 Ne7'),
        idea: 'Tu alfil sale a f5 antes de …e6. Luego atacas el centro con …c5.',
      },
      {
        id: 'caro-cambio',
        name: 'Variante del cambio',
        moves: san('1.e4 c6 2.d4 d5 3.exd5 cxd5 4.Bd3 Nc6 5.c3 Nf6 6.Bf4 Bg4'),
        idea: 'Estructura simétrica: desarrolla con …Nc6, …Nf6 y saca el alfil a g4.',
      },
      {
        id: 'caro-clasica',
        name: 'Variante clásica',
        moves: san('1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6 6.h4 h6 7.Nf3 Nd7 8.h5 Bh7'),
        idea: '…Bf5 y …Bg6; cuando blancas empujan h4-h5, …h6 y …Bh7 conservan tu buen alfil.',
      },
      {
        id: 'caro-panov',
        name: 'Ataque Panov',
        moves: san('1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 5.Nc3 e6 6.Nf3 Be7'),
        idea: 'Contra c4, …Nf6 y …e6 dan una posición sólida con juego contra el peón de d4.',
      },
      {
        id: 'caro-2c',
        name: 'Dos caballos',
        moves: san('1.e4 c6 2.Nc3 d5 3.Nf3 Bg4 4.h3 Bxf3 5.Qxf3 e6'),
        idea: 'Cambia el alfil por el caballo de f3 y juega …e6: sólido y sin riesgos.',
      },
    ],
  },
  {
    id: 'gdr',
    name: 'Gambito de Dama Rehusado',
    color: 'b',
    against: 'd4',
    summary: 'Con negras contra 1.d4: …d5 y …e6. El centro aguanta y tus piezas salen con naturalidad.',
    lines: [
      {
        id: 'gdr-clasico',
        name: 'Línea clásica',
        moves: san('1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Be7 5.e3 O-O 6.Nf3 Nbd7'),
        idea: '…e6 y …Nf6 sostienen d5. Desarrolla el alfil a e7, enroca y luego …Nbd7.',
      },
      {
        id: 'gdr-cambio',
        name: 'Variante del cambio',
        moves: san('1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.cxd5 exd5 5.Bg5 c6 6.e3 Be7'),
        idea: 'Tras el cambio, …c6 da solidez a d5 y tu alfil sale a e7.',
      },
      {
        id: 'gdr-londres',
        name: 'Contra el Sistema Londres',
        moves: san('1.d4 d5 2.Bf4 c5 3.e3 Nc6 4.c3 Qb6 5.Qb3 c4 6.Qc2 Bf5'),
        idea: '…c5 y …Qb6 atacan b2. Si blancas ponen Qb3, …c4 gana espacio y …Bf5 echa a la dama.',
      },
      {
        id: 'gdr-nf3',
        name: 'Contra 2.Nf3',
        moves: san('1.d4 d5 2.Nf3 Nf6 3.c4 e6 4.Nc3 Be7'),
        idea: 'El mismo esquema: …Nf6, …e6 y …Be7. No necesitas nada nuevo.',
      },
      {
        id: 'gdr-catalana',
        name: 'Contra el fianchetto (Catalana)',
        moves: san('1.d4 d5 2.c4 e6 3.Nf3 Nf6 4.g3 Be7 5.Bg2 O-O'),
        idea: 'Contra g3 y Bg2, desarrollo tranquilo y enroque. El centro es tu prioridad.',
      },
    ],
  },
]

export const DEFAULT_REPERTOIRE = ['londres', 'caro', 'gdr']

export const repertoireOf = (lineId: string) => REPERTOIRES.find((r) => r.lines.some((l) => l.id === lineId))
export const lineById = (id: string) => REPERTOIRES.flatMap((r) => r.lines).find((l) => l.id === id)

/** Línea, color y grupo de cualquier línea repasable: del repertorio o de la biblioteca. */
export function lineInfo(id: string): { line: Line; color: 'w' | 'b'; group: string } | null {
  const lib = libLine(id)
  if (lib) return lib
  const rep = repertoireOf(id)
  const line = lineById(id)
  return rep && line ? { line, color: rep.color, group: rep.name } : null
}

/** Índices de las jugadas que te tocan a ti en una línea de `n` jugadas. */
export const userPlies = (n: number, color: 'w' | 'b') =>
  Array.from({ length: n }, (_, i) => i).filter((i) => (i % 2 === 0) === (color === 'w'))

// ——— Repaso espaciado (cajas de Leitner): 1, 2, 4, 8, 16, 32 y 64 días ———

export type Card = { box: number; due: number; reviews: number; lapses: number; last: number; added?: number }

const DAY = 24 * 60 * 60 * 1000
const MAX_BOX = 7

export function schedule(card: Card | undefined, ok: boolean, now: number): Card {
  // Practicar por tu cuenta una línea que aún no toca no la adelanta: solo cuenta el repaso.
  // Si la fallas, sí vuelve al principio (no la sabías tan bien).
  if (card && ok && card.due > now) return { ...card, reviews: card.reviews + 1, last: now }
  const prev = card ?? { box: 0, due: now, reviews: 0, lapses: 0, last: now }
  const box = ok ? Math.min(MAX_BOX, prev.box + 1) : 0
  return {
    box,
    // Si fallas, vuelve a salir en unas horas.
    due: now + (box === 0 ? DAY / 2 : 2 ** (box - 1) * DAY),
    reviews: prev.reviews + 1,
    lapses: prev.lapses + (ok ? 0 : 1),
    last: now,
    added: prev.added ?? now,
  }
}

/** Lo que toca hoy: las líneas pendientes de repaso y todas las que aún no has aprendido (sin límite). */
export function dueQueue(lineIds: string[], cards: Record<string, Card>, now: number) {
  // Las líneas que añadiste desde la biblioteca también se repasan (si siguen existiendo).
  const lib = Object.keys(cards).filter((id) => id.startsWith('lib:') && !lineIds.includes(id) && libLine(id))
  const review = [...lineIds, ...lib].filter((id) => cards[id] && cards[id].due <= now).sort((a, b) => cards[a].due - cards[b].due)
  const fresh = lineIds.filter((id) => !cards[id])
  return { review, fresh }
}

export const isToday = (ts: number) => new Date(ts).toDateString() === new Date().toDateString()

/** Líneas de los repertorios elegidos. */
export const chosenLines = (repertoire: string[]) =>
  REPERTOIRES.filter((r) => repertoire.includes(r.id)).flatMap((r) => r.lines.map((l) => l.id))

/** Lo que toca hoy según el estado guardado. */
export const todayQueue = (repertoire: string[], cards: Record<string, Card>, now = Date.now()) =>
  dueQueue(chosenLines(repertoire), cards, now)
