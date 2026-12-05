import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { CalendarDays, Save, Stethoscope, UserRound } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../../api'
import { Choice, Field, FormSection, NotFound, PersonFields, SubPageHeader, useGoBack } from '../components'
import { emptyPerson, fullName, uid } from '../../utils'
import { DAYS, ROLES, type Consultant } from '../../types'
import { showError, toast } from '../feedback'

const blank = (): Consultant => ({ id: uid(), ...emptyPerson(), salutation: 'Dr.', role: 'Optometrist', fee: 0, days: [], active: true })

/** /consultants/new and /consultants/:id/edit */
export default function ConsultantForm() {
  const { id } = useParams()
  const { data } = useStore()
  const goBack = useGoBack('/consultants')
  const existing = id ? data.consultants.find((c) => c.id === id) : undefined
  const [c, setC] = useState<Consultant | null>(() => (id ? (existing ? structuredClone(existing) : null) : blank()))
  const back = { back: '/consultants', backLabel: 'Back to consultants' }

  if (!c) return <><SubPageHeader title="Consultant not found" {...back} /><NotFound what="consultant" {...back} /></>
  const set = (patch: Partial<Consultant>) => setC((x) => x && { ...x, ...patch })

  function save(e: FormEvent) {
    e.preventDefault()
    if (!c || !c.name.trim()) return
    api.consultants.save(c).then(() => { toast('Consultant saved.'); goBack() }, showError)
  }

  return (
    <>
      <SubPageHeader title={existing ? 'Edit consultant' : 'New consultant'} subtitle={existing && fullName(existing)} {...back} />
      <form className="page-form" onSubmit={save}>
        <FormSection title="Contact details" icon={UserRound}>
          <PersonFields idPrefix="consultant" value={c} onChange={set} />
        </FormSection>
        <FormSection title="Practice" icon={Stethoscope}>
          <Choice label="Role *" name="consultant-role" required wide value={c.role} options={ROLES} onChange={(role) => set({ role })} />
          <Field label="Consultation fee"><input type="number" min="0" value={c.fee || ''} onChange={(e) => set({ fee: Number(e.target.value) })} /></Field>
          <label className="wide toggle-row"><input type="checkbox" checked={c.active} onChange={(e) => set({ active: e.target.checked })} />
            Active <span className="muted">(inactive consultants are hidden from new orders)</span></label>
        </FormSection>
        <FormSection title="Available days" icon={CalendarDays}>
          <fieldset className="wide day-picker">
            <legend className="sr-only">Available days</legend>
            {DAYS.map((d) => (
              <label key={d}>
                <input type="checkbox" checked={c.days.includes(d)}
                  onChange={(e) => set({ days: DAYS.filter((x) => (x === d ? e.target.checked : c.days.includes(x))) })} />
                <span>{d}</span>
              </label>
            ))}
          </fieldset>
        </FormSection>
        <div className="form-actions page-actions">
          <button type="button" className="btn" onClick={goBack}>Cancel</button>
          <button className="btn primary"><Save aria-hidden="true" />Save consultant</button>
        </div>
      </form>
    </>
  )
}
