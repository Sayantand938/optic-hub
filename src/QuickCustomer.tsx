import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Save, X } from 'lucide-react'
import { PersonFields } from './components'
import { useStore } from './store'
import { cleanPhone, emptyPerson, emptyPrescription, isoDate, uid } from './utils'
import type { Customer, Person } from './types'

/**
 * Add a customer without leaving the order form. Starts from what was typed in the search box:
 * digits become the phone number, anything else the name.
 */
export function QuickCustomer({ initial, onSaved, onClose }: { initial: string; onSaved: (c: Customer) => void; onClose: () => void }) {
  const { setData } = useStore()
  const ref = useRef<HTMLDialogElement>(null)
  const [p, setP] = useState<Person>(() => {
    const q = initial.trim()
    const digits = cleanPhone(q)
    return /^\+?[\d\s-]+$/.test(q) && digits.length >= 3 ? { ...emptyPerson(), phone: digits } : { ...emptyPerson(), name: q }
  })
  useLayoutEffect(() => { ref.current?.showModal() }, [])

  function save(e: FormEvent) {
    // The sheet is portalled, but React still bubbles submit to the order form; stop it here.
    e.preventDefault(); e.stopPropagation()
    if (!p.name.trim()) return
    const c: Customer = { id: uid(), ...p, name: p.name.trim(), email: p.email.trim(), city: p.city.trim(), notes: '', createdAt: isoDate(), prescription: emptyPrescription() }
    setData((d) => ({ ...d, customers: [...d.customers, c] }))
    onSaved(c)
    ref.current?.close()
  }

  return createPortal(
    <dialog ref={ref} className="picker quick-add" aria-label="New customer" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close() }}>
      <form className="picker-body" onSubmit={save}>
        <span className="picker-handle" aria-hidden="true" />
        <header>
          <h2>New customer</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}><X /></button>
        </header>
        <p className="picker-hint">The prescription on this order is saved to the new customer.</p>
        <div className="form">
          <PersonFields idPrefix="quick-customer" value={p} onChange={(patch) => setP((x) => ({ ...x, ...patch }))} />
        </div>
        <div className="picker-actions">
          <button type="button" className="btn" onClick={() => ref.current?.close()}>Cancel</button>
          <button className="btn primary"><Save aria-hidden="true" />Save and select</button>
        </div>
      </form>
    </dialog>,
    document.body,
  )
}
