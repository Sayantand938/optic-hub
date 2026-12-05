// Questions and messages inside the app's own window, in its theme: a confirm dialog for yes/no questions
// and toasts for short messages (saved, copied, or why something can't be done yet). They replace the
// browser's and the system's dialogs, so the app looks and behaves the same everywhere.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { ApiError } from '../api'

type Kind = 'success' | 'error' | 'info'
interface Toast { id: number; kind: Kind; text: string }
interface Question { text: string; okLabel: string; danger: boolean; resolve: (yes: boolean) => void }
interface State { toasts: Toast[]; question: Question | null }

let state: State = { toasts: [], question: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()) }
let next = 1

/** Show a short message that goes away by itself. Errors stay a little longer. */
export function toast(text: string, kind: Kind = 'success') {
  const id = next++
  set({ toasts: [...state.toasts.slice(-3), { id, kind, text }] })
  setTimeout(() => dismiss(id), kind === 'error' ? 6000 : 3200)
}
const dismiss = (id: number) => set({ toasts: state.toasts.filter((t) => t.id !== id) })

/** Tell the person why something can't be done (a short message, no button to press). */
export async function tell(text: string): Promise<void> { toast(text, 'error') }

const DANGER = /^(delete|discard|remove|clear|replace|cancel)\b/i

/** Ask a yes/no question in a dialog. Questions about deleting or replacing get a red button. */
export function ask(text: string, { okLabel, danger }: { okLabel?: string; danger?: boolean } = {}): Promise<boolean> {
  state.question?.resolve(false)
  const verb = text.match(DANGER)?.[1]
  return new Promise((resolve) => set({
    question: {
      text, danger: danger ?? !!verb, resolve,
      okLabel: okLabel ?? (verb ? verb[0].toUpperCase() + verb.slice(1).toLowerCase() : 'Yes'),
    },
  }))
}

/** Show a refusal from the core as a message; anything else is a real bug and is rethrown. */
export function showError(e: unknown) {
  if (e instanceof ApiError) toast(e.message, 'error')
  else throw e
}

const ICONS = { success: CircleCheck, error: CircleAlert, info: Info }

/** Draws the toasts and the open question. Rendered once, beside the app. */
export function Toaster() {
  const { toasts, question } = useSyncExternalStore((l) => { listeners.add(l); return () => void listeners.delete(l) }, () => state)
  return (
    <>
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => {
          const Icon = ICONS[t.kind]
          return (
            <div key={t.id} className={`toast ${t.kind}`}>
              <Icon aria-hidden="true" />
              <span>{t.text}</span>
              <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => dismiss(t.id)}><X aria-hidden="true" /></button>
            </div>
          )
        })}
      </div>
      {question && <QuestionDialog q={question} />}
    </>
  )
}

function QuestionDialog({ q }: { q: Question }) {
  const ref = useRef<HTMLDialogElement>(null)
  const answer = (yes: boolean) => { q.resolve(yes); set({ question: null }) }
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog ref={ref} className="ask-dialog" aria-labelledby="ask-text"
      onCancel={(e) => { e.preventDefault(); answer(false) }}
      onClick={(e) => { if (e.target === e.currentTarget) answer(false) }}>
      <div className="ask-body">
        <span className={`ask-icon${q.danger ? ' danger' : ''}`} aria-hidden="true">{q.danger ? <TriangleAlert /> : <Info />}</span>
        <p id="ask-text">{q.text}</p>
      </div>
      <div className="ask-actions">
        <button type="button" className="btn" onClick={() => answer(false)}>Cancel</button>
        <button type="button" className={`btn primary${q.danger ? ' danger-fill' : ''}`} autoFocus onClick={() => answer(true)}>{q.okLabel}</button>
      </div>
    </dialog>
  )
}
