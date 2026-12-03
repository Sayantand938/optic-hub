// What the app needs from the place it runs in: questions and messages, files, printing, the clipboard.
// The UI uses these instead of the browser's own functions, so the desktop app swaps each one for its
// Tauri equivalent here (noted on each) and nowhere else. All are async, as the Tauri versions are.

/** Running inside the Tauri desktop app. */
export const isDesktop = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

/** Ask a yes/no question. Tauri: `ask()` from @tauri-apps/plugin-dialog. */
export async function ask(question: string): Promise<boolean> {
  return window.confirm(question)
}

/** Tell the person something they must acknowledge. Tauri: `message()` from @tauri-apps/plugin-dialog. */
export async function tell(text: string): Promise<void> {
  window.alert(text)
}

/** Save text as a file the person keeps (a backup). Tauri: `save()` from plugin-dialog, then `writeTextFile()` from plugin-fs. */
export async function saveTextFile(name: string, text: string, type = 'application/json'): Promise<void> {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/** Let the person pick a text file and return its contents, or null if they cancel. Tauri: `open()` from plugin-dialog, then `readTextFile()` from plugin-fs. */
export function openTextFile(accept = 'application/json'): Promise<string | null> {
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

/** Print the current page (the invoice). Tauri: the webview's own print, `getCurrentWebview()` / `window.print()` both work. */
export async function printPage(): Promise<void> {
  window.print()
}

/**
 * Open a link in the app that handles it: the phone dialer (tel:), SMS (sms:), email (mailto:) or the
 * web browser / WhatsApp (https:). In a browser the page's own link does this; inside the desktop app a
 * link would open in the app's own window, so it goes to Tauri's opener plugin (@tauri-apps/plugin-opener, `openUrl()`).
 */
export async function openExternal(url: string): Promise<void> {
  if (isDesktop()) {
    const { invoke } = (window as unknown as { __TAURI_INTERNALS__: { invoke: (cmd: string, args: object) => Promise<unknown> } }).__TAURI_INTERNALS__
    await invoke('plugin:opener|open_url', { url })
  } else {
    window.open(url, '_blank', 'noreferrer')
  }
}

/** Whether the system share sheet exists (phones and some browsers; not the desktop app). */
export const canShare = () => !isDesktop() && typeof navigator !== 'undefined' && typeof navigator.share === 'function'

/** Text messages need a phone; desktops usually have no app for sms: links. */
export const canText = () => !isDesktop()

/** Open the system share sheet with this text. Cancelling it is not an error. */
export async function shareText(title: string, text: string): Promise<void> {
  await navigator.share({ title, text }).catch(() => {})
}

/** Copy text to the clipboard. Tauri: `writeText()` from @tauri-apps/plugin-clipboard-manager. */
export async function copyText(text: string): Promise<void> {
  await navigator.clipboard.writeText(text)
}
