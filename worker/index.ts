// API de sincronización de Escaque: guarda el progreso de cada código en D1.
// El progreso viaja comprimido (gzip) y opaco: el Worker no lo interpreta.
// Cada código es un secreto aleatorio; en la base de datos solo se guarda su hash SHA-256.

import { handleExplain } from './explain'

export interface Env {
  DB: D1Database
  /** Clave de la API de Claude (secreto de Wrangler). Sin ella, las explicaciones están desactivadas. */
  ANTHROPIC_API_KEY?: string
}

const MAX_BYTES = 1_900_000 // D1 admite valores de hasta 2 MB
export const CODE = /^[A-Za-z0-9_-]{22,64}$/

const SCHEMA = `CREATE TABLE IF NOT EXISTS progress (
  id TEXT PRIMARY KEY,
  state BLOB NOT NULL,
  version INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)`

let schemaReady = false

export async function ensureSchema(db: D1Database) {
  if (schemaReady) return
  await db.prepare(SCHEMA).run()
  schemaReady = true
}

export async function hash(code: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

// D1 devuelve los BLOB como ArrayBuffer o como lista de bytes, según la versión.
function blob(state: ArrayBuffer | number[], version: number, status = 200) {
  return new Response(new Uint8Array(state), {
    status,
    headers: {
      'content-type': 'application/octet-stream',
      'x-version': String(version),
      'cache-control': 'no-store',
    },
  })
}

type Row = { state: ArrayBuffer | number[]; version: number }

async function current(db: D1Database, id: string) {
  return db.prepare('SELECT state, version FROM progress WHERE id = ?').bind(id).first<Row>()
}

async function handleProgress(req: Request, env: Env): Promise<Response> {
  const code = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  if (!CODE.test(code)) return json({ error: 'Código no válido' }, 401)
  await ensureSchema(env.DB)
  const id = await hash(code)

  if (req.method === 'GET') {
    const row = await current(env.DB, id)
    return row ? blob(row.state, row.version) : json({ error: 'Sin progreso guardado' }, 404)
  }

  if (req.method === 'PUT') {
    const body = await req.arrayBuffer()
    if (!body.byteLength) return json({ error: 'Vacío' }, 400)
    if (body.byteLength > MAX_BYTES) return json({ error: 'Demasiado grande' }, 413)
    const base = Number(req.headers.get('x-base-version') ?? '0')
    if (!Number.isSafeInteger(base) || base < 0) return json({ error: 'Versión no válida' }, 400)
    const now = Date.now()
    // Escritura condicional: solo si nadie ha guardado otra versión desde la que tienes.
    const res =
      base === 0
        ? await env.DB.prepare('INSERT INTO progress (id, state, version, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT(id) DO NOTHING')
            .bind(id, body, now)
            .run()
        : await env.DB.prepare('UPDATE progress SET state = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
            .bind(body, now, id, base)
            .run()
    if (res.meta.changes === 1) return json({ version: base + 1 })
    const row = await current(env.DB, id)
    // Conflicto: devolvemos lo que hay para que el cliente lo fusione y vuelva a intentarlo.
    // Si la fila ya no existe, 404: el cliente la vuelve a crear con versión 0.
    return row ? blob(row.state, row.version, 409) : json({ error: 'Sin progreso guardado' }, 404)
  }

  return json({ error: 'Método no permitido' }, 405)
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname === '/api/progress') return handleProgress(req, env)
    if (url.pathname === '/api/explain') return handleExplain(req, env)
    return json({ error: 'No encontrado' }, 404)
  },
} satisfies ExportedHandler<Env>
