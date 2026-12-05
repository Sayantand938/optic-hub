// Storage when the app runs in a plain browser (development, or a quick look without installing it):
// localStorage, in the same format earlier versions used, so their records keep working.
import type { Change, Collection, Snapshot, Storage } from '../core'

const KEY = 'optical-shop-data-v1'
const PREFS = 'optic-hub-prefs'

type Blob = Record<string, unknown> & Partial<Record<Collection, { id: string }[]>>

function readJson<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? fallback } catch { return fallback }
}

export const browserStorage: Storage = {
  kind: 'browser',
  async load(): Promise<Snapshot> {
    const blob = readJson<Blob | null>(KEY, null)
    const prefs = readJson<Record<string, unknown>>(PREFS, {})
    // Preferences earlier versions kept under their own keys.
    for (const [key, old] of [['theme', 'optical-shop-theme'], ['accent', 'optical-shop-accent'], ['print', 'optical-shop-print']]) {
      const v = localStorage.getItem(old)
      if (!(key in prefs) && v) prefs[key] = v
    }
    const kv: Record<string, unknown> = Object.fromEntries(Object.entries(prefs).map(([k, v]) => [`pref:${k}`, v]))
    if (!blob || typeof blob !== 'object') return { collections: {}, kv, fresh: true }
    const { settings, ...rest } = blob
    if (settings) kv.settings = settings
    return { collections: rest as Snapshot['collections'], kv, fresh: false }
  },
  async apply(changes: Change[]) {
    const blob = readJson<Blob>(KEY, {})
    const prefs = readJson<Record<string, unknown>>(PREFS, {})
    let prefsChanged = false
    // Each touched collection as an id → record map; Map keeps insertion order, so records keep their place.
    const tables = new Map<Collection, Map<string, { id: string }>>()
    for (const c of changes) {
      if (c.table === 'kv') {
        if (c.id === 'settings') blob.settings = c.data
        else if (c.id.startsWith('pref:')) { prefs[c.id.slice(5)] = c.data; prefsChanged = true }
        continue
      }
      let rows = tables.get(c.table)
      if (!rows) tables.set(c.table, (rows = new Map((blob[c.table] ?? []).map((r) => [r.id, r]))))
      if (c.data === null) rows.delete(c.id)
      else rows.set(c.id, c.data as { id: string })
    }
    for (const [table, rows] of tables) blob[table] = [...rows.values()]
    // Throws when storage is full or blocked; the core keeps the changes and reports them unsaved.
    localStorage.setItem(KEY, JSON.stringify(blob))
    if (prefsChanged) localStorage.setItem(PREFS, JSON.stringify(prefs))
  },
}
