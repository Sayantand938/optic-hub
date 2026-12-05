import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { Eye, NotebookPen, Save, UserRound } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../../api'
import { Field, FormSection, NotFound, PersonFields, RxFields, SubPageHeader, useGoBack } from '../components'
import { emptyPerson, emptyPrescription, fullName, isoDate, uid } from '../../utils'
import type { Customer } from '../../types'
import { showError, toast } from '../feedback'

const blank = (): Customer => ({ id: uid(), ...emptyPerson(), notes: '', createdAt: isoDate(), prescription: emptyPrescription() })

/** /customers/new and /customers/:id/edit */
export default function CustomerForm() {
  const { id } = useParams()
  const { data } = useStore()
  const goBack = useGoBack('/customers')
  const existing = id ? data.customers.find((c) => c.id === id) : undefined
  const [c, setC] = useState<Customer | null>(() => (id ? (existing ? structuredClone(existing) : null) : blank()))
  const back = { back: '/customers', backLabel: 'Back to customers' }

  if (!c) return <><SubPageHeader title="Customer not found" {...back} /><NotFound what="customer" {...back} /></>
  const set = (patch: Partial<Customer>) => setC((x) => x && { ...x, ...patch })

  function save(e: FormEvent) {
    e.preventDefault()
    if (!c || !c.name.trim()) return
    api.customers.save(c).then(() => { toast('Customer saved.'); goBack() }, showError)
  }

  return (
    <>
      <SubPageHeader title={existing ? 'Edit customer' : 'New customer'} subtitle={existing && fullName(existing)} {...back} />
      <form className="page-form" onSubmit={save}>
        <FormSection title="Contact details" icon={UserRound}>
          <PersonFields idPrefix="customer" value={c} onChange={set} />
        </FormSection>
        <FormSection title="Prescription" icon={Eye}>
          <RxFields value={c.prescription} onChange={(prescription) => set({ prescription })} />
        </FormSection>
        <FormSection title="Notes" icon={NotebookPen}>
          <Field label="Anything to remember about this customer" wide>
            <textarea value={c.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
        </FormSection>
        <div className="form-actions page-actions">
          <button type="button" className="btn" onClick={goBack}>Cancel</button>
          <button className="btn primary"><Save aria-hidden="true" />Save customer</button>
        </div>
      </form>
    </>
  )
}
