// The desktop app's storage: a SQLite file in the app's data folder, kept by the Rust side (src-tauri/src/db.rs).
// Records travel as JSON text; a batch of changes is one transaction.
import { invoke } from '@tauri-apps/api/core'
import type { Change, Snapshot, Storage } from '../core'

/** Where the database is and the backups beside it. */
export interface DatabaseInfo {
  path: string; sizeBytes: number; backupDir: string; sqliteVersion: string
  backups: { name: string; path: string; sizeBytes: number }[]
}

/** Records the browser version of the app kept in this same webview, brought across the first time. */
const LEGACY_KEY = 'optical-shop-data-v1'

export const sqliteStorage: Storage = {
  kind: 'sqlite',
  load: () => invoke<Snapshot>('db_load'),
  apply: (changes: Change[]) =>
    invoke('db_apply', { ops: changes.map((c) => ({ table: c.table, id: c.id, data: c.data === null ? null : JSON.stringify(c.data) })) }),
  legacy() {
    try { return JSON.parse(localStorage.getItem(LEGACY_KEY) ?? 'null') } catch { return null }
  },
}

export const databaseInfo = () => invoke<DatabaseInfo>('db_info')

/** A backup of the database made now; returns its path. */
export const backupDatabase = () =>
  invoke<string>('db_backup', { stamp: new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') })
