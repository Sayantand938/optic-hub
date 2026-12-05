// The core's single door: a command name and its arguments in, a result out (or a refusal).
// Only src/api.ts comes through here.
import * as commands from './commands'

export { CoreError } from './commands'
export type { OrderPart, OrderProblem } from './commands'
export { init, flush, getPref, setPref, storageKind, type Storage, type Snapshot, type Change, type Collection } from './db'
export type Commands = Omit<typeof commands, 'CoreError'>
export type CommandName = keyof Commands

export function dispatch(name: CommandName, args: unknown): unknown {
  const fn = commands[name] as (args: unknown) => unknown
  if (typeof fn !== 'function') throw new Error(`Unknown command: ${String(name)}`)
  return fn(args ?? {})
}
