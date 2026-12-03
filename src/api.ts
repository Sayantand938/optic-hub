// The app's single entry point to the shop's records and business rules.
//
// The UI never reads or changes records any other way: it calls these functions and shows what they return.
// Every call is asynchronous and passes plain data, exactly like a Tauri command. Inside the desktop app
// `call` sends each one to the Rust core with Tauri's invoke(); in a browser it runs the TypeScript core.
//
// For the Rust core: one #[tauri::command] per name in src/core/commands.ts, taking the same arguments
// (Tauri matches them by name, in camelCase) and returning Result<T, String>, the String being the message shown.
import { CoreError, dispatch, type CommandName, type Commands, type OrderProblem } from './core'
import { isDesktop, tell } from './platform'
import type { Appointment, AppointmentStatus, Consultant, Customer, Data, Draft, LensProduct, Order, OrderStatus, Settings, Staff } from './types'

/** A request the core refused, with a message for the person using the app. */
export class ApiError extends Error {}
export type { OrderPart, OrderProblem } from './core'

type Args<K extends CommandName> = Parameters<Commands[K]> extends [infer A, ...unknown[]] ? A : undefined
type Result<K extends CommandName> = ReturnType<Commands[K]>

/** Commands that only read: they don't tell the UI to refresh. */
const READS = new Set<CommandName>(['get_data', 'storage_status', 'check_order', 'is_latest_order', 'new_order', 'open_draft', 'export_data'])

/** Tauri's own invoke(), present on window inside the desktop app (the same function @tauri-apps/api/core wraps). */
type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>
const tauriInvoke = (): Invoke => (window as unknown as { __TAURI_INTERNALS__: { invoke: Invoke } }).__TAURI_INTERNALS__.invoke

async function call<K extends CommandName>(name: K, ...[args]: Args<K> extends undefined ? [] : [Args<K>]): Promise<Result<K>> {
  let result: unknown
  if (isDesktop()) {
    // Desktop app: the Rust core. A refused command comes back as its message (Rust: `Err(String)`).
    try {
      result = await tauriInvoke()(name, (args ?? {}) as Record<string, unknown>)
    } catch (e) {
      throw new ApiError(typeof e === 'string' ? e : e instanceof Error ? e.message : String(e))
    }
  } else {
    // Browser: the TypeScript core, behind the same copy-in, copy-out boundary that Tauri's IPC gives.
    try {
      result = structuredClone(dispatch(name, args === undefined ? undefined : structuredClone(args)))
    } catch (e) {
      throw e instanceof CoreError ? new ApiError(e.message) : e
    }
  }
  if (!READS.has(name)) notify()
  return (result ?? undefined) as Result<K>
}

// ---- Change notifications (Tauri: an event the core emits) ----

const listeners = new Set<() => void>()
/** Run `fn` after every change to the records. Returns a function that stops it. */
export function onChange(fn: () => void) { listeners.add(fn); return () => void listeners.delete(fn) }
function notify() { listeners.forEach((fn) => fn()) }

// ---- The API ----

export const api = {
  /** Every record, for the screens to show. */
  getData: (): Promise<Data> => call('get_data'),
  /** Whether the last change reached storage. */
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
}

/** Show a refusal from the core to the person; anything else is a real bug and is rethrown. */
export function showError(e: unknown) {
  if (e instanceof ApiError) void tell(e.message)
  else throw e
}
