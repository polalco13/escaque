// «¿Por qué?»: Claude explica una jugada a partir de los datos de Stockfish que manda la app.
// El servidor no se fía de esos datos: comprueba con chess.js que todas las jugadas son legales,
// recalcula el material y solo acepta notación de ajedrez, así nadie puede colar texto en el prompt.
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { Chess } from 'chess.js'
import { z } from 'zod'
import { CODE, ensureSchema, hash, json, type Env } from './index'

const MODEL = 'claude-opus-5-5'
/** Explicaciones nuevas por código y día (las que ya están en caché no cuentan). */
const PER_CODE_DAILY = 40
/** Tope global diario, para que el gasto nunca se dispare. */
const GLOBAL_DAILY = 400

const Explanation = z.object({
  explicacion: z.string().max(700).describe('Por qué la jugada es buena o mala, en 2-4 frases cortas'),
  regla: z.string().max(200).describe('Una idea práctica para recordar en próximas partidas, en una frase'),
})

const SYSTEM = `Eres el entrenador de ajedrez de un jugador aficionado (unos 1000-1300 de Elo) que quiere mejorar para ganar a sus amigos.
Te paso los datos que ha calculado Stockfish sobre una jugada suya. Explícale en castellano, de tú a tú y sin tecnicismos innecesarios:
- qué estaba mal (o bien) de su jugada y qué consigue el rival gracias a ella;
- por qué la jugada recomendada es mejor.

Reglas:
- Usa solo las jugadas que aparecen en los datos. No inventes variantes, piezas ni casillas que no salgan ahí.
- Si el material cambia, di qué se pierde o se gana. Si hay mate, dilo claro.
- Nombra las piezas en castellano (rey, dama, torre, alfil, caballo, peón). Puedes citar las jugadas tal como vienen (notación inglesa: N = caballo, B = alfil, R = torre, Q = dama, K = rey).
- Sé breve: 2-4 frases en la explicación y una sola frase en la regla.`

/** Solo caracteres de notación de ajedrez (jugadas, números de jugada y espacios). */
const SAN_TEXT = /^[a-hKQRBNOx0-9+#=.\- ]*$/

const Input = z.object({
  facts: z.object({
    fen: z.string().max(100),
    played: z.string().max(12).regex(SAN_TEXT),
    bestLine: z.string().max(160).regex(SAN_TEXT),
    reply: z.string().max(200).regex(SAN_TEXT),
    winBefore: z.number().min(0).max(100),
    winAfter: z.number().min(0).max(100),
  }),
  uci: z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/),
})

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

function material(c: Chess, color: 'w' | 'b') {
  let n = 0
  for (const row of c.board()) for (const p of row) if (p) n += (p.color === color ? 1 : -1) * VALUES[p.type]
  return n
}

/** Reproduce una línea en SAN («2. Nf3 Nc6 3. d4») desde una posición. Devuelve null si algo es ilegal. */
function replay(c: Chess, line: string) {
  const moves = line.split(/\s+/).filter((t) => t && !/^\d+\.+$/.test(t))
  try {
    for (const san of moves) c.move(san)
    return moves
  } catch {
    return null
  }
}

/** Datos verificados con los que se construye el prompt (y la clave de caché). */
type Checked = {
  fen: string
  side: 'blancas' | 'negras'
  played: string
  best: string | null
  bestLine: string
  reply: string
  winBefore: number
  winAfter: number
  materialChange: number
}

function check(input: z.infer<typeof Input>): Checked | null {
  const { facts, uci } = input
  let c: Chess
  try {
    c = new Chess(facts.fen)
  } catch {
    return null
  }
  const color = c.turn()
  // La jugada tiene que ser legal y coincidir con la que dice el cliente.
  let played: string
  try {
    played = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
  } catch {
    return null
  }
  if (played !== facts.played) return null
  const before = material(new Chess(facts.fen), color)
  // Lo que haría el rival tras tu jugada: legal desde la posición resultante.
  if (!replay(c, facts.reply)) return null
  const materialChange = material(c, color) - before
  // La línea recomendada: legal desde la posición inicial.
  const bestMoves = replay(new Chess(facts.fen), facts.bestLine)
  if (!bestMoves) return null
  return {
    fen: facts.fen,
    side: color === 'w' ? 'blancas' : 'negras',
    played,
    best: bestMoves[0] ?? null,
    bestLine: facts.bestLine,
    reply: facts.reply,
    winBefore: Math.round(facts.winBefore),
    winAfter: Math.round(facts.winAfter),
    materialChange,
  }
}

function describe(f: Checked) {
  const m = f.materialChange
  return [
    `Posición (FEN) antes de la jugada: ${f.fen}`,
    `Juega con: ${f.side}`,
    `Jugada que hizo: ${f.played}`,
    `Mejor jugada según Stockfish: ${f.best ?? 'no disponible'}`,
    `Línea recomendada: ${f.bestLine || 'no disponible'}`,
    `Lo que haría el rival tras su jugada: ${f.reply || 'no disponible'}`,
    `Probabilidad de ganar antes: ${f.winBefore} %. Después de su jugada: ${f.winAfter} %.`,
    `Material tras la línea del rival: ${m === 0 ? 'igual' : m > 0 ? `gana ${m}` : `pierde ${-m}`} (peón 1, caballo/alfil 3, torre 5, dama 9).`,
  ].join('\n')
}

const EXTRA_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS explanations (key TEXT PRIMARY KEY, body TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS explain_usage (who TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (who, day))`,
]

let extraReady = false

/** Suma un uso si queda cuota. Devuelve false si se ha llegado al límite. */
async function takeQuota(db: D1Database, who: string, day: string, limit: number) {
  const r = await db
    .prepare(
      `INSERT INTO explain_usage (who, day, n) VALUES (?, ?, 1)
       ON CONFLICT(who, day) DO UPDATE SET n = n + 1 WHERE n < ?`,
    )
    .bind(who, day, limit)
    .run()
  return r.meta.changes === 1
}

/** Devuelve un uso que no ha llegado a servir. */
async function refund(db: D1Database, who: string, day: string) {
  await db.prepare('UPDATE explain_usage SET n = n - 1 WHERE who = ? AND day = ? AND n > 0').bind(who, day).run()
}

export async function handleExplain(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'Las explicaciones con IA aún no están activadas.' }, 503)
  const code = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  if (!CODE.test(code)) return json({ error: 'Activa la nube para usar las explicaciones.' }, 401)

  const parsed = Input.safeParse(await req.json().catch(() => null))
  const facts = parsed.success ? check(parsed.data) : null
  if (!facts) return json({ error: 'Datos no válidos' }, 400)

  await ensureSchema(env.DB)
  if (!extraReady) {
    for (const sql of EXTRA_SCHEMA) await env.DB.prepare(sql).run()
    extraReady = true
  }

  // Solo códigos con progreso guardado.
  const id = await hash(code)
  const exists = await env.DB.prepare('SELECT 1 FROM progress WHERE id = ?').bind(id).first()
  if (!exists) return json({ error: 'Activa la nube para usar las explicaciones.' }, 403)

  // La clave depende de todos los datos verificados: unos datos distintos nunca reciben la explicación de otros.
  const key = await hash(JSON.stringify(facts))
  const cached = await env.DB.prepare('SELECT body FROM explanations WHERE key = ?').bind(key).first<{ body: string }>()
  if (cached) return new Response(cached.body, { headers: { 'content-type': 'application/json' } })

  const day = new Date().toISOString().slice(0, 10)
  // Primero la cuota del código: así un solo código no puede gastar la global.
  if (!(await takeQuota(env.DB, id, day, PER_CODE_DAILY)))
    return json({ error: `Has llegado a las ${PER_CODE_DAILY} explicaciones de hoy. Vuelve mañana.` }, 429)
  if (!(await takeQuota(env.DB, '*', day, GLOBAL_DAILY))) {
    await refund(env.DB, id, day)
    return json({ error: 'Hoy ya se han usado todas las explicaciones. Vuelve mañana.' }, 429)
  }

  let body: string | null = null
  try {
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY })
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 1500,
      // Explicar una jugada con los datos ya calculados no necesita pensar mucho.
      output_config: { effort: 'low', format: betaZodOutputFormat(Explanation) },
      // Si el modelo rechazara la petición, la API la repite en otro modelo adecuado.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM,
      messages: [{ role: 'user', content: describe(facts) }],
    })
    if (response.stop_reason === 'refusal' || !response.parsed_output)
      return json({ error: 'No se ha podido generar la explicación de esta jugada.' }, 502)
    body = JSON.stringify(response.parsed_output)
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'Demasiadas peticiones. Prueba en un momento.' }, 429)
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'La clave de la API no es válida.' }, 503)
    return json({ error: 'El servicio de IA no responde. Prueba en un momento.' }, 502)
  } finally {
    // Si no ha salido explicación, la petición no gasta cuota.
    if (!body) {
      await refund(env.DB, id, day)
      await refund(env.DB, '*', day)
    }
  }

  try {
    await env.DB.prepare('INSERT OR REPLACE INTO explanations (key, body, created_at) VALUES (?, ?, ?)')
      .bind(key, body, Date.now())
      .run()
  } catch {
    /* sin caché no pasa nada: la explicación se devuelve igual */
  }
  return new Response(body, { headers: { 'content-type': 'application/json' } })
}
