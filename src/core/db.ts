// The shop's records while the app runs, and how changes reach storage.
//
// The records are loaded once (see init) and kept in memory, so every command reads them instantly. They are
// immutable: a command builds a new Data from the old one, sharing every record it did not change. That makes a
// change cheap to find (a record whose object changed), and only those records are written: to the SQLite file in
// the desktop app, to localStorage in a browser. Writes are queued and retried, and flush() waits for them.
import type { Data } from '../types'
import { isData, normalize } from './migrate'
import { seed } from './seed'

export const COLLECTIONS = ['customers', 'consultants', 'staff', 'orders', 'drafts', 'appointments', 'lenses'] as const
export type Collection = (typeof COLLECTIONS)[number]
export type Table = Collection | 'kv'

/** One stored change: `data` replaces the record (or key-value entry) with this id, or null deletes it. */
export interface Change { table: Table; id: string; data: unknown | null }

/** Everything that was stored: each collection's records, and the key-value entries (the settings, preferences). */
export interface Snapshot { collections: Partial<Record<Collection, unknown[]>>; kv: Record<string, unknown>; fresh: boolean }

/** Where records are kept. The desktop app's is a SQLite file; a browser's is localStorage. */
export interface Storage {
  readonly kind: 'sqlite' | 'browser'
  load(): Promise<Snapshot>
  /** Store every change, all or none. */
  apply(changes: Change[]): Promise<void>
  /** Records saved by an older version of the app somewhere else, to bring across on first start. */
  legacy?(): unknown
}

let storage: Storage | null = null
let data: Data | null = null
let prefs: Record<string, unknown> = {}
let saved = true
/** Changes not yet stored, by table and id: the newest change to a record wins. Kept until stored, so nothing is lost on a failed write. */
const backlog = new Map<string, Change>()
let writing: Promise<void> = Promise.resolve()

/** Make a record (and everything in it) read-only. Already-frozen parts, shared with the previous records, are skipped. */
function freeze<T>(v: T): T {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v)
    for (const k of Object.keys(v)) freeze((v as Record<string, unknown>)[k])
  }
  return v
}

/** Deep equality of plain JSON values, whatever the order of their keys. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined)
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined)
  return ka.length === kb.length && ka.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

const keyOf = (c: Change) => `${c.table}\u0000${c.id}`

function fromSnapshot(s: Snapshot): unknown {
  const settings = s.kv.settings
  return settings ? { ...Object.fromEntries(COLLECTIONS.map((c) => [c, s.collections[c] ?? []])), settings } : null
}

/** Every record, as changes: used to store everything the first time. */
const everything = (d: Data): Change[] => [
  ...COLLECTIONS.flatMap((c) => (d[c] as { id: string }[]).map((r) => ({ table: c, id: r.id, data: r }))),
  { table: 'kv' as const, id: 'settings', data: d.settings },
]

/** What changed between two versions of the records. Unchanged records are the same objects, so this is quick. */
export function diff(prev: Data, next: Data): Change[] {
  const out: Change[] = []
  for (const c of COLLECTIONS) {
    const a = prev[c] as { id: string }[], b = next[c] as { id: string }[]
    if (a === b) continue
    const before = new Map(a.map((r) => [r.id, r]))
    for (const r of b) {
      if (before.get(r.id) !== r) out.push({ table: c, id: r.id, data: r })
      before.delete(r.id)
    }
    for (const id of before.keys()) out.push({ table: c, id, data: null })
  }
  if (prev.settings !== next.settings) out.push({ table: 'kv', id: 'settings', data: next.settings })
  return out
}

/**
 * Open the records from storage. The first time, records an older version left in the browser are brought
 * across, or else the app starts with sample data. Records from an older version are upgraded and stored again.
 */
export async function init(s: Storage): Promise<void> {
  storage = s
  const snap = await s.load()
  prefs = Object.fromEntries(Object.entries(snap.kv).filter(([k]) => k.startsWith('pref:')).map(([k, v]) => [k.slice(5), v]))
  const stored = snap.fresh ? null : fromSnapshot(snap)
  if (isData(stored)) {
    const d = normalize(stored)
    // normalize() builds new objects; store again only the records the upgrade really changed.
    const before = new Map<string, unknown>(COLLECTIONS.flatMap((t) => (snap.collections[t] ?? []).map((r) => [`${t}/${(r as { id: string }).id}`, r] as const)))
    const changes = everything(d).filter((c) => {
      const key = `${c.table}/${c.id}`
      const old = c.table === 'kv' ? snap.kv.settings : before.get(key)
      before.delete(key)
      return !same(old, c.data)
    })
    // Records the upgrade dropped are deleted from storage too.
    for (const key of before.keys()) {
      const [table, ...id] = key.split('/')
      changes.push({ table: table as Collection, id: id.join('/'), data: null })
    }
    data = freeze(d)
    if (changes.length) queue(changes)
  } else {
    const legacy = s.legacy?.()
    data = freeze(normalize(isData(legacy) ? legacy : seed()))
    queue(everything(data))
  }
  await flush()
}

/** The records (read-only). */
export function read(): Data {
  if (!data) throw new Error('The records are not open yet: call init() first.')
  return data
}

/** Replace the records with a new version; only what changed is stored. */
export function write(next: Data) {
  const prev = read()
  data = freeze(next)
  queue(diff(prev, next))
}

function queue(changes: Change[]) {
  if (!changes.length || !storage) return
  for (const c of changes) backlog.set(keyOf(c), c)
  const store = storage
  writing = writing.then(async () => {
    if (!backlog.size) return
    const batch = [...backlog.values()]
    try {
      await store.apply(batch)
      // Remove what was stored, unless it changed again while it was being written.
      for (const c of batch) if (backlog.get(keyOf(c)) === c) backlog.delete(keyOf(c))
      saved = true
    } catch (e) {
      saved = false
      console.error('Could not store the changes; they are kept and will be retried with the next change.', e)
    }
  })
}

/** Wait until every change so far has been written (or has failed to be). */
export const flush = () => writing
export const isSaved = () => saved && backlog.size === 0
export const storageKind = () => storage?.kind ?? 'browser'

// ---- Preferences: per device, not part of the shop's records or backups ----

export const getPref = <T>(key: string, fallback: T): T => (key in prefs ? (prefs[key] as T) : fallback)
export function setPref(key: string, value: unknown) {
  if (prefs[key] === value) return
  prefs = { ...prefs, [key]: value }
  queue([{ table: 'kv', id: `pref:${key}`, data: value }])
}
