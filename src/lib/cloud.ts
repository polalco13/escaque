// Sincronización del progreso con la API del Worker (D1).
// Sin cuentas: un código secreto aleatorio identifica tu progreso. Quien tenga el código, lo tiene.
import { useSyncExternalStore } from 'react'
import { isOlderState, mergeStates } from './merge'
import { totalXp } from './xp'
import { getState, normalize, onLocalChange, replaceState, type State } from './store'

const META_KEY = 'escaque:sync'
const DEBOUNCE_MS = 2500

type Meta = { code: string; version: number; dirty: boolean; lastSync?: number }
export type SyncStatus = 'off' | 'syncing' | 'ok' | 'error'
export type SyncSnapshot = { status: SyncStatus; code?: string; lastSync?: number; error?: string }

let meta: Meta | null = loadMeta()
let snapshot: SyncSnapshot = meta ? { status: 'ok', code: meta.code, lastSync: meta.lastSync } : { status: 'off' }
const subs = new Set<() => void>()
let running = false
let again = false
let timer: ReturnType<typeof setTimeout> | undefined
/** Sube con cada cambio local; sirve para saber si algo cambió mientras se subía. */
let localGen = 0

function loadMeta(): Meta | null {
  try {
    const raw = localStorage.getItem(META_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function saveMeta() {
  try {
    if (meta) localStorage.setItem(META_KEY, JSON.stringify(meta))
    else localStorage.removeItem(META_KEY)
  } catch {
    /* sin almacenamiento */
  }
}

function setSnapshot(s: Partial<SyncSnapshot>) {
  snapshot = { ...snapshot, ...s }
  subs.forEach((f) => f())
}

export const useSync = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => snapshot,
  )

export function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export const isValidCode = (c: string) => /^[A-Za-z0-9_-]{22,64}$/.test(c)

async function gzip(s: State) {
  const stream = new Blob([JSON.stringify(s)]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

async function gunzip(buf: ArrayBuffer): Promise<State> {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
  return normalize(JSON.parse(await new Response(stream).text()))
}

const api = (code: string, init: RequestInit = {}) =>
  fetch('/api/progress', {
    ...init,
    headers: { ...init.headers, authorization: `Bearer ${code}` },
    signal: AbortSignal.timeout(15_000),
  })

async function readRemote(r: Response) {
  return { state: await gunzip(await r.arrayBuffer()), version: Number(r.headers.get('x-version')) }
}

/** Lo que importa para saber si hay que subir algo tras fusionar. */
const fingerprint = (s: State) =>
  [s.epoch, totalXp(s.days), s.rushBest, Object.keys(s.lessons).length, s.profileAt, s.repertoireAt, Object.values(s.cards).reduce((n, c) => n + c.reviews, 0), Object.values(s.endgames).reduce((n, e) => n + e.tries, 0), Object.keys(s.review).length, Object.values(s.review).reduce((n, c) => n + c.reviews, 0), s.games.length, s.games.filter((g) => g.analysis).length, s.puzzles.length, s.history.length, s.friends.length, s.me.length, s.testDone].join('|')

/** Baja lo que hay en la nube, lo fusiona con lo local y sube el resultado si hace falta. */
export async function syncNow() {
  if (!meta) return
  if (running) {
    again = true
    return
  }
  running = true
  const m = meta
  // Si mientras esperábamos la red se ha desconectado o cambiado el código, no tocamos nada más.
  const stale = () => meta !== m
  setSnapshot({ status: 'syncing', error: undefined })
  try {
    const joining = m.version === 0
    const r = await api(m.code)
    if (stale()) return
    if (r.status !== 200 && r.status !== 404) throw new Error(`HTTP ${r.status}`)
    const remote = r.status === 200 ? await readRemote(r) : null
    if (stale()) return
    let base = remote ? m.version : 0
    if (remote && remote.version !== m.version) {
      // Si lo subió un dispositivo con una versión anterior de la app, le faltan campos (p. ej. el repaso
      // de errores): sustituir sin más los borraría aquí, así que se fusiona.
      if (!m.dirty && !joining && !isOlderState(getState(), remote.state)) {
        // Aquí no hay nada pendiente: lo de la nube es simplemente más nuevo.
        replaceState(remote.state)
      } else {
        const merged = mergeStates(getState(), remote.state, { join: joining })
        replaceState(merged)
        // Si la fusión aporta algo que la nube no tiene, hay que subirlo (y lo pendiente sigue pendiente).
        if (fingerprint(merged) !== fingerprint(normalize(remote.state))) m.dirty = true
      }
      m.version = base = remote.version
    }
    if (!remote) m.dirty = true

    for (let attempt = 0; attempt < 3 && m.dirty; attempt++) {
      const gen = localGen
      const body = await gzip(getState())
      if (stale()) return
      const res = await api(m.code, {
        method: 'PUT',
        headers: { 'content-type': 'application/octet-stream', 'x-base-version': String(base) },
        body,
      })
      if (stale()) return
      if (res.ok) {
        m.version = base = (await res.json()).version
        // Si has cambiado algo mientras se subía, sigue pendiente.
        m.dirty = localGen !== gen
      } else if (res.status === 409) {
        // Otro dispositivo ha guardado antes: fusionamos y lo volvemos a intentar.
        const other = await readRemote(res)
        if (stale()) return
        replaceState(mergeStates(getState(), other.state))
        m.version = base = other.version
      } else if (res.status === 404) {
        // La nube ya no tiene tu progreso: lo volvemos a crear.
        m.version = base = 0
      } else if (res.status === 413) {
        throw new Error('Tu progreso es demasiado grande para la nube.')
      } else throw new Error(`HTTP ${res.status}`)
    }
    m.lastSync = Date.now()
    setSnapshot({ status: 'ok', lastSync: m.lastSync })
    if (m.dirty) again = true
  } catch (e) {
    if (!stale())
      setSnapshot({
        status: 'error',
        error: e instanceof Error && !e.message.startsWith('HTTP') && e.name !== 'TimeoutError' && e.name !== 'TypeError'
          ? e.message
          : 'Sin conexión con la nube. Se reintentará.',
      })
  } finally {
    if (!stale()) saveMeta()
    running = false
    if (again) {
      again = false
      if (meta) setTimeout(syncNow, DEBOUNCE_MS)
    }
  }
}

function schedule() {
  clearTimeout(timer)
  timer = setTimeout(syncNow, DEBOUNCE_MS)
}

/** Activa la sincronización con un código nuevo o con el de otro dispositivo. */
export function enableSync(code = newCode()) {
  meta = { code, version: 0, dirty: true }
  saveMeta()
  setSnapshot({ status: 'syncing', code, lastSync: undefined, error: undefined })
  return syncNow()
}

export function disableSync() {
  meta = null
  saveMeta()
  setSnapshot({ status: 'off', code: undefined, lastSync: undefined, error: undefined })
}

export const shareLink = (code: string) => `${location.origin}/#sync=${code}`

/** Arranca la sincronización: lee el código del enlace (#sync=…) y se engancha a los cambios. */
export function startSync() {
  // Abrir el enlace siempre baja y fusiona lo de la nube, aunque este dispositivo ya tuviera el código.
  const fromLink = () => {
    const m = location.hash.match(/^#sync=([A-Za-z0-9_-]{22,64})$/)
    if (!m) return false
    // Se conserva el estado de la navegación (pantalla actual) al limpiar el enlace.
    history.replaceState(history.state, '', location.pathname + location.search)
    enableSync(m[1])
    return true
  }
  const m = fromLink()
  window.addEventListener('hashchange', fromLink)
  onLocalChange(() => {
    localGen++
    if (!meta) return
    meta.dirty = true
    saveMeta()
    schedule()
  })
  // Al volver a la app, bajamos; al irte (cambiar de app, cerrar la pestaña), subimos lo pendiente ya.
  const flush = () => {
    if (!meta?.dirty) return
    clearTimeout(timer)
    syncNow()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncNow()
    else flush()
  })
  window.addEventListener('pagehide', flush)
  window.addEventListener('online', () => syncNow())
  if (meta && !m) syncNow()
}
