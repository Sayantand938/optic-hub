// The app's single entry point. The screens (src/ui) reach everything through this file and nothing else:
//
//   api.*         the shop's records and business rules (src/core), stored in SQLite in the desktop app
//   api.system.*  the machine: dialogs, backup files, printing, the clipboard, links to other apps (src/backend)
//   api.prefs.*   per-device preferences (theme, print size), stored next to the records
//   api.database  where the records live, backups of them
//
// Every record call is asynchronous and passes plain data, like a Tauri command: arguments are copied in and
// results copied out, so a screen can never change a record behind the core's back. Changes are written to
// storage before the call returns, then every onChange() listener runs.
import { CoreError, dispatch, flush, getPref, init as openRecords, setPref, storageKind, type CommandName, type Commands, type OrderProblem } from './core'
import { browserStorage } from './backend/browser'
import { backupDatabase, databaseInfo, sqliteStorage, type DatabaseInfo } from './backend/sqlite'
import * as native from './backend/system'
import type { Appointment, AppointmentStatus, Consultant, Customer, Data, Draft, LensProduct, Order, OrderStatus, Settings, Staff } from './types'

/** A request the core refused, with a message for the person using the app. */
export class ApiError extends Error {}
export type { OrderPart, OrderProblem } from './core'
export type { DatabaseInfo } from './backend/sqlite'

type Args<K extends CommandName> = Parameters<Commands[K]> extends [infer A, ...unknown[]] ? A : undefined
type Result<K extends CommandName> = ReturnType<Commands[K]>

/** Commands that only read: they don't write or tell the screens to refresh. */
const READS = new Set<CommandName>(['get_data', 'storage_status', 'check_order', 'is_latest_order', 'new_order', 'open_draft', 'export_data'])

let ready: Promise<void> | null = null

/** Open the records (the SQLite file in the desktop app, localStorage in a browser). Safe to call more than once. */
export function init(): Promise<void> {
  return (ready ??= openRecords(native.isDesktop() ? sqliteStorage : browserStorage))
}

async function call<K extends CommandName>(name: K, ...[args]: Args<K> extends undefined ? [] : [Args<K>]): Promise<Result<K>> {
  await init()
  let result: unknown
  try {
    result = dispatch(name, args === undefined ? undefined : structuredClone(args))
  } catch (e) {
    throw e instanceof CoreError ? new ApiError(e.message) : e
  }
  if (READS.has(name)) {
    // The records themselves are frozen and shared, which keeps big lists quick; anything else is copied.
    return (name === 'get_data' ? result : structuredClone(result ?? undefined)) as Result<K>
  }
  await flush()
  notify()
  return structuredClone(result ?? undefined) as Result<K>
}

// ---- Change notifications ----

const listeners = new Set<() => void>()
/** Run `fn` after every change to the records. Returns a function that stops it. */
export function onChange(fn: () => void) { listeners.add(fn); return () => void listeners.delete(fn) }
function notify() { listeners.forEach((fn) => fn()) }

// ---- The API ----

export const api = {
  /** Every record, for the screens to show. Read-only: change records through the functions below. */
  getData: (): Promise<Data> => call('get_data'),
  /** Whether every change so far reached storage. */
  storageStatus: () => call('storage_status'),

  customers: {
    save: (customer: Customer): Promise<Customer> => call('save_customer', { customer }),
    remove: (id: string) => call('delete_customer', { id }),
  },
  consultants: {
    save: (consultant: Consultant): Promise<Consultant> => call('save_consultant', { consultant }),
    remove: (id: string) => call('delete_consultant', { id }),
  },
  staff: {
    save: (staff: Staff): Promise<Staff> => call('save_staff', { staff }),
    remove: (id: string) => call('delete_staff', { id }),
  },
  lenses: {
    save: (lens: LensProduct): Promise<LensProduct> => call('save_lens', { lens }),
    remove: (id: string) => call('delete_lens', { id }),
  },
  settings: {
    save: (settings: Settings): Promise<Settings> => call('save_settings', { settings }),
  },
  orders: {
    /** A blank new order, numbered, for the customer if one is given. */
    create: (customerId?: string): Promise<Order> => call('new_order', { customerId }),
    /** Why the order can't be saved yet, and in which part; null when it can. */
    check: (order: Order): Promise<OrderProblem | null> => call('check_order', { order }),
    /** Whether this is the customer's latest order (saving it updates their prescription). */
    isLatest: (order: Pick<Order, 'id' | 'customerId' | 'date' | 'number'>): Promise<boolean> => call('is_latest_order', { order }),
    save: (order: Order): Promise<Order> => call('save_order', { order }),
    setStatus: (id: string, status: OrderStatus): Promise<Order> => call('set_order_status', { id, status }),
    remove: (id: string) => call('delete_order', { id }),
  },
  appointments: {
    /** Book or change an appointment; refused for a past day, a consultant's day off or a time already taken. */
    save: (appointment: Appointment): Promise<Appointment> => call('save_appointment', { appointment }),
    setStatus: (id: string, status: AppointmentStatus): Promise<Appointment> => call('set_appointment_status', { id, status }),
    remove: (id: string) => call('delete_appointment', { id }),
  },
  drafts: {
    /** A draft to carry on with, renumbered if needed; null when it no longer exists. */
    open: (id: string): Promise<Order | null> => call('open_draft', { id }),
    save: (order: Order): Promise<Draft> => call('save_draft', { order }),
    discard: (id: string) => call('discard_draft', { id }),
  },
  data: {
    export: (): Promise<string> => call('export_data'),
    import: (json: string): Promise<Data> => call('import_data', { json }),
    loadSample: (): Promise<Data> => call('load_sample_data'),
    clearRecords: (): Promise<Data> => call('clear_records'),
  },

  /** Where the records are kept. */
  database: {
    /** 'sqlite' in the desktop app, 'browser' otherwise. */
    kind: () => storageKind(),
    /** The SQLite file and its backups; null outside the desktop app. */
    info: async (): Promise<DatabaseInfo | null> => (native.isDesktop() ? databaseInfo() : null),
    /** Copy the whole database to the backups folder now. Returns the copy's path. */
    backup: async (): Promise<string> => {
      if (!native.isDesktop()) throw new ApiError('Database backups are made by the desktop app. Use Export backup instead.')
      await flush()
      return backupDatabase()
    },
  },

  /** Preferences of this device (not part of the shop's records or their backups). */
  prefs: {
    get: <T>(key: string, fallback: T): T => getPref(key, fallback),
    set: (key: string, value: unknown) => setPref(key, value),
  },

  /** The machine the app runs on. */
  system: native,
}

// The parts of api.system the shared components use most.
export const { isDesktop, openExternal } = native
