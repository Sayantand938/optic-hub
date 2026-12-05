import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Ban, CalendarClock, CalendarPlus, ChevronLeft, ChevronRight, CircleCheck, ClipboardList, Pencil, Phone, Stethoscope, Trash2, UserX,
  type LucideIcon,
} from 'lucide-react'
import { useStore } from '../store'
import { api } from '../../api'
import { Avatar, Empty, KebabMenu, PageHeader, type MenuItem } from '../components'
import { Select } from '../Select'
import { fullName, isoDate } from '../../utils'
import type { Appointment, AppointmentStatus } from '../../types'
import { ask, showError, toast } from '../feedback'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const parse = (iso: string) => new Date(iso + 'T00:00:00')
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', o).format(parse(iso))
/** 14:30 → 2:30 pm */
export const timeText = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return isNaN(h) ? hhmm : `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

export const APPOINTMENT_ICONS: Record<AppointmentStatus, LucideIcon> = {
  Booked: CalendarClock, Visited: CircleCheck, 'No-show': UserX, Cancelled: Ban,
}
export const appointmentClass = (s: AppointmentStatus) => 'status appt-' + s.toLowerCase()

/** /appointments?date=YYYY-MM-DD&consultant=<id> — the day's appointments, a week at a glance above them. */
export default function Appointments() {
  const { data } = useStore()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const today = isoDate()
  const date = DAY.test(params.get('date') ?? '') ? params.get('date')! : today
  const consultantId = params.get('consultant') ?? ''
  const go = (next: { date?: string; consultant?: string }) => {
    const p: Record<string, string> = { date: next.date ?? date }
    const c = next.consultant ?? consultantId
    if (c) p.consultant = c
    setParams(p, { replace: true })
  }

  const mine = data.appointments.filter((a) => !consultantId || a.consultantId === consultantId)
  const bookedOn = (d: string) => mine.filter((a) => a.date === d && a.status === 'Booked').length
  const monday = isoDate(-((parse(date).getDay() + 6) % 7), parse(date))
  const week = Array.from({ length: 7 }, (_, i) => isoDate(i, parse(monday)))

  const rows = mine.filter((a) => a.date === date).sort((a, b) => a.time.localeCompare(b.time))
  const count = (s: AppointmentStatus) => rows.filter((a) => a.status === s).length
  const upcoming = data.appointments.filter((a) => a.status === 'Booked' && a.date >= today).length
  const customer = (id: string) => data.customers.find((c) => c.id === id)
  const consultant = (id: string) => data.consultants.find((c) => c.id === id)
  const consultants = data.consultants.filter((c) => c.active || c.id === consultantId)

  const newLink = `/appointments/new?date=${date < today ? today : date}${consultantId ? `&consultant=${consultantId}` : ''}`
  const setStatus = (a: Appointment, status: AppointmentStatus) => api.appointments.setStatus(a.id, status).catch(showError)

  function menu(a: Appointment): MenuItem[] {
    const who = customer(a.customerId)
    const items: MenuItem[] = []
    if (a.status !== 'Visited') items.push({ label: 'Mark visited', icon: CircleCheck, onSelect: () => setStatus(a, 'Visited') })
    if (a.status === 'Booked') {
      items.push({ label: 'Mark no-show', icon: UserX, onSelect: () => setStatus(a, 'No-show') })
      items.push({ label: 'Cancel appointment', icon: Ban, onSelect: async () => (await ask('Cancel this appointment?')) && setStatus(a, 'Cancelled') })
    } else {
      items.push({ label: 'Back to booked', icon: CalendarClock, onSelect: () => setStatus(a, 'Booked') })
    }
    items.push({ label: 'New order', icon: ClipboardList, onSelect: () => navigate(`/orders/new?customer=${a.customerId}`) })
    items.push({ label: 'Edit', icon: Pencil, onSelect: () => navigate(`/appointments/${a.id}/edit`) })
    items.push({
      label: 'Delete', icon: Trash2, danger: true,
      onSelect: async () => (await ask(`Delete the appointment${who ? ` for ${fullName(who)}` : ''}? This cannot be undone.`)) && api.appointments.remove(a.id).then(() => toast('Appointment deleted.'), showError),
    })
    return items
  }

  return (
    <>
      <PageHeader title="Appointment book" icon={CalendarClock} subtitle={`${upcoming} upcoming ${upcoming === 1 ? 'appointment' : 'appointments'}`}>
        <Link className="btn primary" to={newLink}><CalendarPlus aria-hidden="true" />New appointment</Link>
      </PageHeader>

      <section className="panel book-controls">
        <Select<string> label="Consultant" value={consultantId} onChange={(c) => go({ consultant: c })}
          options={[{ value: '', label: 'All consultants', icon: Stethoscope }, ...consultants.map((c) => ({ value: c.id, label: fullName(c), hint: c.role }))]} />
        <div className="book-nav">
          <button type="button" className="icon-btn" aria-label="Previous week" onClick={() => go({ date: isoDate(-7, parse(date)) })}><ChevronLeft aria-hidden="true" /></button>
          <label className="book-month">
            <span className="sr-only">Pick a date</span>
            <input type="date" value={date} onChange={(e) => DAY.test(e.target.value) && go({ date: e.target.value })} />
            <b aria-hidden="true">{fmt(date, { month: 'long', year: 'numeric' })}</b>
          </label>
          <button type="button" className="icon-btn" aria-label="Next week" onClick={() => go({ date: isoDate(7, parse(date)) })}><ChevronRight aria-hidden="true" /></button>
          {date !== today && <button type="button" className="btn small" onClick={() => go({ date: today })}>Today</button>}
        </div>
        <ol className="book-week" aria-label="Week">
          {week.map((d) => {
            const n = bookedOn(d)
            return (
              <li key={d}>
                <button type="button" aria-pressed={d === date} className={'book-day' + (d === today ? ' today' : '')}
                  aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${n} booked`}
                  onClick={() => go({ date: d })}>
                  <small>{fmt(d, { weekday: 'short' })}</small>
                  <b>{fmt(d, { day: 'numeric' })}</b>
                  <span className={'book-count' + (n ? '' : ' none')}>{n || '–'}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </section>

      <section aria-labelledby="appt-day-title" className="book-day-section">
        <header className="book-day-head">
          <h2 id="appt-day-title">{fmt(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
          <dl className="book-sum">
            <div><dt>Booked</dt><dd>{count('Booked')}</dd></div>
            <div><dt>Visited</dt><dd>{count('Visited')}</dd></div>
            <div><dt>No-show</dt><dd>{count('No-show')}</dd></div>
            <div><dt>Cancelled</dt><dd>{count('Cancelled')}</dd></div>
          </dl>
        </header>

        {rows.length === 0 ? (
          <Empty icon={CalendarClock} text={date < today ? 'No appointments on this day.' : 'No appointments booked for this day yet.'} />
        ) : (
          <ul className="cards records" aria-label="Appointments on this day">
            {rows.map((a) => {
              const c = customer(a.customerId)
              const doc = consultant(a.consultantId)
              const Icon = APPOINTMENT_ICONS[a.status]
              return (
                <li key={a.id} className={appointmentClass(a.status)}>
                  <article className="panel record appt">
                    <header className="record-head">
                      <div className="record-title"><b className="appt-time">{timeText(a.time)}</b>
                        <small>{[a.reason, doc && `with ${fullName(doc)}`].filter(Boolean).join(', ')}</small>
                      </div>
                      <span className="badge"><Icon aria-hidden="true" />{a.status}</span>
                      <KebabMenu label="Appointment actions" items={menu(a)} />
                    </header>
                    <Link className="person appt-person" to={c ? `/customers/${c.id}` : '#'}>
                      <Avatar name={c?.name ?? '?'} />
                      <div><b>{c ? fullName(c) : 'Unknown patient'}</b>{c?.phone && <small><Phone aria-hidden="true" />{c.phone}</small>}</div>
                    </Link>
                    {a.notes && <p className="record-items">{a.notes}</p>}
                  </article>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}
