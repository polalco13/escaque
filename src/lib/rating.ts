// Glicko-2 (Glickman, 2013), el mismo sistema que usa Lichess.
export type Rating = { r: number; rd: number; vol: number }

const Q = 173.7178
const TAU = 0.5
const MIN_RD = 45
const MAX_VOL = 0.1

export const newRating = (r = 1000, rd = 350): Rating => ({ r, rd, vol: 0.06 })

/** Actualiza un rating tras un resultado (score: 1 gana, 0.5 tablas, 0 pierde). */
export function rate(p: Rating, oppR: number, oppRd: number, score: number): Rating {
  const mu = (p.r - 1500) / Q
  const phi = p.rd / Q
  const muJ = (oppR - 1500) / Q
  const phiJ = oppRd / Q
  const g = 1 / Math.sqrt(1 + (3 * phiJ * phiJ) / (Math.PI * Math.PI))
  const E = 1 / (1 + Math.exp(-g * (mu - muJ)))
  const v = 1 / (g * g * E * (1 - E))
  const delta = v * g * (score - E)

  const a = Math.log(p.vol * p.vol)
  const f = (x: number) => {
    const ex = Math.exp(x)
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * (phi * phi + v + ex) ** 2) - (x - a) / (TAU * TAU)
  }
  let A = a
  let B: number
  if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v)
  else {
    let k = 1
    while (f(a - k * TAU) < 0) k++
    B = a - k * TAU
  }
  let fA = f(A)
  let fB = f(B)
  while (Math.abs(B - A) > 1e-6) {
    const C = A + ((A - B) * fA) / (fB - fA)
    const fC = f(C)
    if (fC * fB <= 0) {
      A = B
      fA = fB
    } else fA /= 2
    B = C
    fB = fC
  }
  const vol = Math.min(MAX_VOL, Math.exp(A / 2))
  const phiStar = Math.sqrt(phi * phi + vol * vol)
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v)
  const muNew = mu + phiNew * phiNew * g * (score - E)
  return { r: Math.max(100, 1500 + Q * muNew), rd: Math.max(MIN_RD, Q * phiNew), vol }
}

/** Media ponderada por la inversa de la varianza: pesa más el rating más fiable. */
export function combine(ratings: Rating[]): { r: number; rd: number } | null {
  if (!ratings.length) return null
  const w = ratings.map((x) => 1 / (x.rd * x.rd))
  const sw = w.reduce((s, x) => s + x, 0)
  return { r: ratings.reduce((s, x, i) => s + x.r * w[i], 0) / sw, rd: Math.sqrt(1 / sw) }
}
