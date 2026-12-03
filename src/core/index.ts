// The core's single door: a command name and its arguments in, a result out (or a refusal).
// In the desktop app, Tauri's invoke() takes this place and the commands run in Rust.
import * as commands from './commands'

export { CoreError } from './commands'
export type { OrderPart, OrderProblem } from './commands'
export type Commands = Omit<typeof commands, 'CoreError'>
export type CommandName = keyof Commands

export function dispatch(name: CommandName, args: unknown): unknown {
  const fn = commands[name] as (args: unknown) => unknown
  if (typeof fn !== 'function') throw new Error(`Unknown command: ${String(name)}`)
  return fn(args ?? {})
}
