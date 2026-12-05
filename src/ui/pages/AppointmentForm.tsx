import { useState, type FormEvent } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { CalendarClock, NotebookPen, Save, UserPlus } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../../api'
import { Field, FormSection, NotFound, SubPageHeader, useGoBack } from '../components'
import { Select } from '../Select'
import { QuickCustomer } from '../QuickCustomer'
import { fullName, isoDate, uid } from '../../utils'
import { APPOINTMENT_REASONS, APPOINTMENT_STATUSES, DAYS, type Appointment } from '../../types'
import { APPOINTMENT_ICONS, appointmentClass, timeText } from './Appointments'
import { showError, toast } from '../feedback'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const weekday = (iso: string) => DAYS[(new Date(iso + 'T00:00:00').getDay() + 6) % 7]
/** Half-hour slots offered as shortcuts; any other time can still be typed. */
const SLOTS = Array.from({ length: 21 }, (_, i) => `${String(9 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

/** /appointments/new (optionally ?date=, ?consultant=, ?customer=) and /appointments/:id/edit */
export default function AppointmentForm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { data } = useStore()
  const goBack = useGoBack('/appointments')
  const today = isoDate()
  const existing = id ? data.appointments.find((a) => a.id === id) : undefined
  const [a, setA] = useState<Appointment | null>(() => {
    if (id) return existing ? structuredClone(existing) : null
    const date = params.get('date') ?? ''
    return {
      id: uid(), customerId: params.get('customer') ?? '', consultantId: params.get('consultant') ?? '',
      date: DAY.test(date) && date >= today ? date : today, time: '', reason: '', status: 'Booked', notes: '', createdAt: '',
    }
  })
  const [quickAdd, setQuickAdd] = useState<string | null>(null)
  const back = { back: '/appointments', backLabel: 'Back to appointments' }

  if (!a) return <><SubPageHeader title="Appointment not found" {...back} /><NotFound what="appointment" {...back} /></>
  const set = (patch: Partial<Appointment>) => setA((x) => x && { ...x, ...patch })

  const doc = data.consultants.find((c) => c.id === a.consultantId)
  const offDay = !!doc && !!a.date && doc.days.length > 0 && !doc.days.includes(weekday(a.date))
  // Times this consultant is already booked that day (other appointments only).
  const taken = new Set(data.appointments.filter((x) => x.id !== a.id && x.status === 'Booked' && x.consultantId === a.consultantId && x.date === a.date).map((x) => x.time))
  const pastSlot = (t: string) => a.date === today && t < new Date().toTimeString().slice(0, 5)
  // An appointment already in the past keeps its day; new ones start today at the earliest.
  const minDate = existing && existing.date < today ? undefined : today

  function save(e: FormEvent) {
    e.preventDefault()
    if (!a) return
    api.appointments.save(a).then(() => { toast('Appointment saved.'); goBack() }, showError)
  }

  return (
    <>
      <SubPageHeader title={existing ? 'Edit appointment' : 'New appointment'} {...back} />
      <form className="page-form" onSubmit={save}>
        <FormSection title="Patient and consultant" icon={CalendarClock}>
          <Field label="Patient *">
            <Select label="Patient" required searchable placeholder="Select customer" value={a.customerId}
              options={data.customers.map((c) => ({ value: c.id, label: fullName(c), hint: [c.phone, c.city].filter(Boolean).join(', ') }))}
              onChange={(customerId) => set({ customerId })}
              action={{ icon: UserPlus, label: (q) => (q ? `Add “${q}” as a new customer` : 'Add new customer'), onSelect: setQuickAdd }} />
            {quickAdd !== null && <QuickCustomer initial={quickAdd} hint="The new customer is booked into this appointment."
              onSaved={(c) => set({ customerId: c.id })} onClose={() => setQuickAdd(null)} />}
          </Field>
          <Field label="Consultant *">
            <Select<string> label="Consultant" required searchable placeholder="Select consultant" value={a.consultantId}
              options={data.consultants.filter((c) => c.active || c.id === a.consultantId)
                .map((c) => ({ value: c.id, label: fullName(c), hint: c.role }))}
              onChange={(consultantId) => set({ consultantId })} />
          </Field>
          <Field label="Day *">
            <input type="date" required min={minDate} value={a.date} onChange={(e) => set({ date: e.target.value })} aria-describedby="appt-day-hint" />
            {doc && doc.days.length > 0 && (
              <small id="appt-day-hint" className={'field-hint' + (offDay ? ' bad' : '')}>
                {offDay ? `${fullName(doc)} doesn't see patients on ${weekday(a.date)}s. ` : ''}Sees patients on {doc.days.join(', ')}.
              </small>
            )}
          </Field>
          <Field label="Time *">
            <input type="time" required value={a.time} onChange={(e) => set({ time: e.target.value })} />
            {a.consultantId && taken.has(a.time) && a.status === 'Booked' && <small className="field-hint bad">Already booked at this time.</small>}
          </Field>
          <fieldset className="wide slot-picker">
            <legend>Quick times{a.consultantId ? <span className="muted"> (taken times are crossed out)</span> : null}</legend>
            <div className="slots">
              {SLOTS.map((t) => {
                const busy = taken.has(t)
                return (
                  <button key={t} type="button" className="slot" aria-pressed={a.time === t} disabled={busy || pastSlot(t)}
                    aria-label={`${timeText(t)}${busy ? ', taken' : ''}`} onClick={() => set({ time: t })}>{timeText(t)}</button>
                )
              })}
            </div>
          </fieldset>
        </FormSection>

        <FormSection title="Visit" icon={NotebookPen}>
          <Field label="Reason" wide>
            <input list="appt-reasons" value={a.reason} placeholder="Eye test, follow-up…" onChange={(e) => set({ reason: e.target.value })} />
            <datalist id="appt-reasons">{APPOINTMENT_REASONS.map((r) => <option key={r} value={r} />)}</datalist>
          </Field>
          {existing && (
            <Field label="Status">
              <Select label="Status" value={a.status} onChange={(status) => set({ status })}
                options={APPOINTMENT_STATUSES.map((s) => ({ value: s, label: s, icon: APPOINTMENT_ICONS[s], tone: appointmentClass(s) }))} />
            </Field>
          )}
          <Field label="Notes" wide>
            <textarea rows={2} value={a.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
        </FormSection>

        <div className="form-actions page-actions">
          <button type="button" className="btn" onClick={goBack}>Cancel</button>
          <button className="btn primary"><Save aria-hidden="true" />{existing ? 'Save appointment' : 'Book appointment'}</button>
        </div>
      </form>
    </>
  )
}
