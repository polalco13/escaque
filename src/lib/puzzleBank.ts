// Banco de puzzles de Lichess (public/puzzles.json), cargado una sola vez.
export type Puzzle = { id: string; fen: string; moves: string[]; rating: number; themes: string[] }

let bank: Promise<Puzzle[]> | null = null

export const loadBank = () =>
  (bank ??= fetch(`${import.meta.env.BASE_URL}puzzles.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json()
    })
    .catch((e) => {
      bank = null // que el siguiente intento vuelva a descargarlo
      throw e
    }))

/** Un puzzle cercano a un rating, entre los 25 más cercanos que no hayas visto (de un tema, si se pide). */
export function pick(all: Puzzle[], target: number, seen: Set<string>, theme?: string) {
  const themed = theme ? all.filter((p) => p.themes.includes(theme)) : all
  const base = themed.length ? themed : all
  const pool = base.filter((p) => !seen.has(p.id))
  const list = pool.length ? pool : base
  const closest = [...list].sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 25)
  return closest[Math.floor(Math.random() * closest.length)]
}
