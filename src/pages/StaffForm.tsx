import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { BadgeIndianRupee, NotebookPen, Save, UserRound } from 'lucide-react'
import { upsert, useStore } from '../store'
import { Field, FormSection, NotFound, PersonFields, SubPageHeader, useGoBack } from '../components'
import { emptyPerson, fullName, isoDate, uid } from '../utils'
import { DESIGNATIONS, type Staff } from '../types'

const blank = (): Staff => ({ id: uid(), ...emptyPerson(), designation: '', salary: 0, joinedOn: isoDate(), active: true, notes: '' })

/** /staff/new and /staff/:id/edit */
export default function StaffForm() {
  const { id } = useParams()
  const { data, setData } = useStore()
  const goBack = useGoBack('/staff')
  const existing = id ? data.staff.find((s) => s.id === id) : undefined
  const [s, setS] = useState<Staff | null>(() => (id ? (existing ? structuredClone(existing) : null) : blank()))
  const back = { back: '/staff', backLabel: 'Back to staff' }

  if (!s) return <><SubPageHeader title="Staff member not found" {...back} /><NotFound what="staff member" {...back} /></>
  const set = (patch: Partial<Staff>) => setS((x) => x && { ...x, ...patch })

  function save(e: FormEvent) {
    e.preventDefault()
    if (!s || !s.name.trim()) return
    setData((d) => ({ ...d, staff: upsert(d.staff, { ...s, name: s.name.trim(), email: s.email.trim(), city: s.city.trim(), designation: s.designation.trim() }) }))
    goBack()
  }

  return (
    <>
      <SubPageHeader title={existing ? 'Edit staff member' : 'New staff member'} subtitle={existing && fullName(existing)} {...back} />
      <form className="page-form" onSubmit={save}>
        <FormSection title="Contact details" icon={UserRound}>
          <PersonFields idPrefix="staff" value={s} onChange={set} />
        </FormSection>
        <FormSection title="Job and salary" icon={BadgeIndianRupee}>
          <Field label="Designation">
            <input list="designations" value={s.designation} placeholder="e.g. Optician" onChange={(e) => set({ designation: e.target.value })} />
          </Field>
          <datalist id="designations">{DESIGNATIONS.map((d) => <option key={d} value={d} />)}</datalist>
          <Field label="Monthly salary *">
            <input type="number" required min="0" step="1" inputMode="numeric" value={s.salary || ''} onChange={(e) => set({ salary: Number(e.target.value) })} />
          </Field>
          <Field label="Joined on"><input type="date" value={s.joinedOn} onChange={(e) => set({ joinedOn: e.target.value })} /></Field>
          <label className="wide toggle-row"><input type="checkbox" checked={s.active} onChange={(e) => set({ active: e.target.checked })} />
            Currently working here <span className="muted">(turn off when someone leaves)</span></label>
        </FormSection>
        <FormSection title="Notes" icon={NotebookPen}>
          <Field label="Anything to remember about this person" wide>
            <textarea value={s.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
        </FormSection>
        <div className="form-actions page-actions">
          <button type="button" className="btn" onClick={goBack}>Cancel</button>
          <button className="btn primary"><Save aria-hidden="true" />Save staff member</button>
        </div>
      </form>
    </>
  )
}
