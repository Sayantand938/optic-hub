// What the app needs from the machine it runs on: questions and messages, files, printing, the clipboard,
// links to other apps. Inside the desktop app each goes to Tauri (native dialogs, the file system, the
// system clipboard and print dialog); in a browser, to the browser's own version. Only src/api.ts uses this.
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { ask as nativeAsk, message, open, save } from '@tauri-apps/plugin-dialog'
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { openUrl, revealItemInDir } from '@tauri-apps/plugin-opener'

/** Running inside the Tauri desktop app. */
export const isDesktop = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

const TITLE = 'Optic Hub'

/** Ask a yes/no question. */
export async function ask(question: string, { okLabel = 'Yes', danger = false } = {}): Promise<boolean> {
  if (isDesktop()) return nativeAsk(question, { title: TITLE, kind: danger ? 'warning' : 'info', okLabel, cancelLabel: 'Cancel' })
  return window.confirm(question)
}

/** Tell the person something they must acknowledge. */
export async function tell(text: string): Promise<void> {
  if (isDesktop()) await message(text, { title: TITLE, kind: 'info' })
  else window.alert(text)
}

/** Save text as a file the person keeps (a backup). Returns false if they cancel. */
export async function saveTextFile(name: string, text: string, type = 'application/json'): Promise<boolean> {
  if (isDesktop()) {
    const ext = name.split('.').pop() ?? 'json'
    const path = await save({ title: 'Save backup', defaultPath: name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
    if (!path) return false
    await writeTextFile(path, text)
    return true
  }
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}

/** Let the person pick a text file and return its contents, or null if they cancel. */
export async function openTextFile(accept = 'application/json'): Promise<string | null> {
  if (isDesktop()) {
    const path = await open({ title: 'Open backup', multiple: false, directory: false, filters: [{ name: 'Backup', extensions: ['json'] }] })
    return typeof path === 'string' ? readTextFile(path) : null
  }
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.onchange = () => {
      const file = input.files?.[0]
      if (file) file.text().then(resolve, () => resolve(null)); else resolve(null)
    }
    input.oncancel = () => resolve(null)
    input.click()
  })
}

/** Print the current page (the invoice) with the system's print dialog. */
export async function printPage(): Promise<void> {
  if (isDesktop()) await invoke('print_page')
  else window.print()
}

/**
 * Open a link in the app that handles it: the phone dialer (tel:), SMS (sms:), email (mailto:) or the
 * web browser / WhatsApp (https:). Inside the desktop app a link would open in the app's own window, so it
 * goes to the system instead.
 */
export async function openExternal(url: string): Promise<void> {
  if (isDesktop()) await openUrl(url)
  else window.open(url, '_blank', 'noreferrer')
}

/** Show a file (the database or a backup) in the system's file manager. Desktop app only. */
export async function revealFile(path: string): Promise<void> {
  if (isDesktop()) await revealItemInDir(path)
}

/** Whether the system share sheet exists (phones and some browsers; not the desktop app). */
export const canShare = () => !isDesktop() && typeof navigator !== 'undefined' && typeof navigator.share === 'function'

/** Text messages need a phone; desktops usually have no app for sms: links. */
export const canText = () => !isDesktop()

/** Open the system share sheet with this text. Cancelling it is not an error. */
export async function shareText(title: string, text: string): Promise<void> {
  await navigator.share({ title, text }).catch(() => {})
}

/** Copy text to the clipboard. */
export async function copyText(text: string): Promise<void> {
  if (isDesktop()) await writeText(text)
  else await navigator.clipboard.writeText(text)
}

/** The desktop window starts hidden so it never flashes blank; this shows it once the first screen is drawn. */
export async function showWindow(): Promise<void> {
  if (!isDesktop()) return
  const w = getCurrentWindow()
  await w.show()
  await w.setFocus()
}
