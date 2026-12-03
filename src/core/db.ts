// Where the shop's records are kept. In the browser that is localStorage; in the desktop app
// the Rust core keeps them in a file on disk instead. Nothing outside the core reads or writes them.
import type { Data } from '../types'
import { isData, normalize } from './migrate'
import { seed } from './seed'

const KEY = 'optical-shop-data-v1'

let data: Data | null = null
let saved = true

/** The records, read from storage the first time (sample data when there is nothing yet). */
export function read(): Data {
  if (!data) {
    let raw: unknown = null
    try { raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { /* unreadable: start again */ }
    // Stored again straight away, so upgraded records (or the first sample data) are kept.
    write(isData(raw) ? normalize(raw) : normalize(seed()))
  }
  return data!
}

/** Replace the records and store them. Storage can be full or blocked: the change is kept in memory and `saved` says so. */
export function write(next: Data) {
  data = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
    saved = true
  } catch {
    saved = false
  }
}

export const isSaved = () => saved
