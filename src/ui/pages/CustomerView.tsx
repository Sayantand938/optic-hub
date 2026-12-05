import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  CalendarClock, CalendarDays, CalendarPlus, ClipboardList, Eye, History, Mail, MapPin, NotebookPen, Pencil, Phone, PhoneForwarded, Pill, Plus, Trash2, UserRound, UserRoundPlus,
} from 'lucide-react'
import { useStore } from '../store'
import { api } from '../../api'
import { KebabMenu, NotFound, powerClass, profileLine, STATUS_ICONS, statusClass, SubPageHeader, ExternalLink } from '../components'
import { formatDate, fullName, isoDate, money, nearSph, pdTotal, totals } from '../../utils'
import type { Eye as EyeRx, Prescription } from '../../types'
import { timeText } from './Appointments'
import { ask, showError, tell, toast } from '../feedback'

const dash = (v: string) => v.trim() || '–'

function EyeTable({ name, eye }: { name: string; eye: EyeRx }) {
  const hasAdd = eye.add.trim() !== ''
  const near = nearSph(eye)
  const cl = eye.cl.sph || eye.cl.cyl || eye.cl.axis || eye.cl.va
  return (
    <table className="rx-sheet">
      <caption>{name}</caption>
      <thead><tr><th scope="col"><span className="sr-only">Row</span></th><th scope="col">SPH</th><th scope="col">CYL</th><th scope="col">AXIS</th><th scope="col">VA</th></tr></thead>
      <tbody>
        <tr><th scope="row" title="Distance">D</th><td className={powerClass(eye.sph)}>{dash(eye.sph)}</td><td className={powerClass(eye.cyl)}>{dash(eye.cyl)}</td><td>{dash(eye.axis)}</td><td>{dash(eye.va)}</td></tr>
        <tr><th scope="row" title="Near">N</th><td className={powerClass(near)}>{dash(near)}</td><td className={hasAdd ? powerClass(eye.cyl) : ''}>{hasAdd ? dash(eye.cyl) : '–'}</td><td>{hasAdd ? dash(eye.axis) : '–'}</td><td>{dash(eye.nearVa)}</td></tr>
        <tr><th scope="row" title="Addition">ADD</th><td>{dash(eye.add)}</td><td colSpan={3} /></tr>
        {cl && <tr><th scope="row" title="Contact lens">CL</th><td className={powerClass(eye.cl.sph)}>{dash(eye.cl.sph)}</td><td className={powerClass(eye.cl.cyl)}>{dash(eye.cl.cyl)}</td><td>{dash(eye.cl.axis)}</td><td>{dash(eye.cl.va)}</td></tr>}
      </tbody>
    </table>
  )
}

function RxDetails({ rx }: { rx: Prescription }) {
  const pd = pdTotal(rx.pdRight, rx.pdLeft) || rx.pd
  return (
    <>
      <div className="rx-sheets">
        <EyeTable name="Right eye (OD)" eye={rx.right} />
        <EyeTable name="Left eye (OS)" eye={rx.left} />
      </div>
      <dl className="detail-list">
        <div><dt>PD</dt><dd className="num-text">{pd ? (rx.pdRight && rx.pdLeft ? `${rx.pdRight} + ${rx.pdLeft} = ${pd} mm` : `${pd} mm`) : '–'}</dd></div>
        {rx.medicine.trim() && <div className="wide"><dt><Pill aria-hidden="true" />Prescribed medicine</dt><dd className="prewrap">{rx.medicine}</dd></div>}
      </dl>
    </>
  )
}

/** /customers/:id — read-only view of one customer with their order history. */
export default function CustomerView() {
  const { id } = useParams()
  const { data } = useStore()
  const navigate = useNavigate()
  const c = data.customers.find((x) => x.id === id)
  const back = { back: '/customers', backLabel: 'Back to customers' }
  if (!c) return <><SubPageHeader title="Customer not found" {...back} /><NotFound what="customer" {...back} /></>

  const cur = data.settings.currency
  const orders = data.orders.filter((o) => o.customerId === c.id).sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number)
  const live = orders.filter((o) => o.status !== 'Cancelled')
  const spent = live.reduce((s, o) => s + totals(o).total, 0)
  const due = live.reduce((s, o) => s + totals(o).balance, 0)
  const consultant = (cid: string) => data.consultants.find((d) => d.id === cid)
  const upcoming = data.appointments.filter((a) => a.customerId === c.id && a.status === 'Booked' && a.date >= isoDate())
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))

  async function remove() {
    if (!c) return
    // The core refuses a customer who has orders; asking first would only lead to that refusal.
    if (orders.length) return tell(`${fullName(c)} has orders and cannot be deleted.`)
    if (data.appointments.some((a) => a.customerId === c.id)) return tell(`${fullName(c)} has appointments and cannot be deleted.`)
    if (!(await ask(`Delete ${fullName(c)}?`))) return
    api.customers.remove(c.id).then(() => { toast('Customer deleted.'); navigate('/customers', { replace: true }) }, showError)
  }

  return (
    <>
      <SubPageHeader title={fullName(c)} subtitle={profileLine(c) || undefined} {...back}>
        <KebabMenu label={`Actions for ${fullName(c)}`} items={[
          { label: 'New order', icon: Plus, onSelect: () => navigate(`/orders/new?customer=${c.id}`) },
          { label: 'Book appointment', icon: CalendarPlus, onSelect: () => navigate(`/appointments/new?customer=${c.id}`) },
          { label: 'Edit', icon: Pencil, onSelect: () => navigate(`/customers/${c.id}/edit`) },
          { label: 'Delete', icon: Trash2, danger: true, onSelect: remove },
        ]} />
      </SubPageHeader>

      <div className="detail-grid">
        <section className="panel detail-card">
          <h2><UserRound aria-hidden="true" />Contact details</h2>
          <ul className="facts">
            <li><Phone aria-hidden="true" />{c.phone ? <ExternalLink className="num-text" href={`tel:${c.phone.replace(/\s/g, '')}`}>{c.phone}</ExternalLink> : '–'}</li>
            {c.altPhone && <li><PhoneForwarded aria-hidden="true" /><ExternalLink className="num-text" href={`tel:${c.altPhone.replace(/\s/g, '')}`}>{c.altPhone}</ExternalLink></li>}
            {c.email && <li><Mail aria-hidden="true" /><ExternalLink className="truncate" href={`mailto:${c.email}`}>{c.email}</ExternalLink></li>}
            {c.city && <li><MapPin aria-hidden="true" />{c.city}</li>}
            <li><CalendarDays aria-hidden="true" />Customer since {formatDate(c.createdAt)}</li>
          </ul>
          <dl className="stat-row">
            <div><dt>Orders</dt><dd>{orders.length}</dd></div>
            <div><dt>Spent</dt><dd>{money(spent, cur)}</dd></div>
            <div><dt>Due</dt><dd className={due > 0 ? 'owing' : ''}>{money(due, cur)}</dd></div>
          </dl>
        </section>

        <section className="panel detail-card">
          <h2><Eye aria-hidden="true" />Prescription</h2>
          <RxDetails rx={c.prescription} />
        </section>

        {upcoming.length > 0 && (
          <section className="panel detail-card">
            <h2><CalendarClock aria-hidden="true" />Upcoming appointments</h2>
            <ul className="facts">
              {upcoming.map((a) => {
                const doc = consultant(a.consultantId)
                return (
                  <li key={a.id}><CalendarClock aria-hidden="true" />
                    <Link to={`/appointments?date=${a.date}`}>{formatDate(a.date)}, {timeText(a.time)}</Link>
                    {doc && <span className="muted"> with {fullName(doc)}</span>}
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {c.notes.trim() && (
          <section className="panel detail-card">
            <h2><NotebookPen aria-hidden="true" />Notes</h2>
            <p className="prewrap">{c.notes}</p>
          </section>
        )}

        <section className="panel detail-card timeline-card">
          <h2><History aria-hidden="true" />Order timeline</h2>
          <ol className="timeline">
            {orders.map((o) => {
              const t = totals(o)
              const Icon = STATUS_ICONS[o.status]
              const doc = consultant(o.consultantId)
              return (
                <li key={o.id} className={statusClass(o.status)}>
                  <span className="tl-dot" aria-hidden="true"><Icon /></span>
                  <Link className="tl-body" to={`/orders/${o.id}/invoice`}>
                    <span className="tl-top">
                      <b className="order-no">No. {o.shopNo}</b>
                      <span className="tl-status">{o.status}</span>
                      <time dateTime={o.date}>{formatDate(o.date)}</time>
                    </span>
                    <span className="tl-items">{o.items.map((i) => i.description).filter(Boolean).join(', ') || 'No items'}</span>
                    <span className="tl-meta">
                      <span>{money(t.total, cur)}</span>
                      {o.status !== 'Cancelled' && (t.balance > 0 ? <span className="owing">{money(t.balance, cur)} due</span> : <span className="paid">Paid</span>)}
                      {doc && <span>{fullName(doc)}</span>}
                    </span>
                  </Link>
                </li>
              )
            })}
            <li className="tl-start">
              <span className="tl-dot" aria-hidden="true"><UserRoundPlus /></span>
              <div className="tl-body"><span className="tl-top"><b>Became a customer</b><time dateTime={c.createdAt}>{formatDate(c.createdAt)}</time></span></div>
            </li>
          </ol>
          {orders.length === 0 && (
            <Link className="btn" to={`/orders/new?customer=${c.id}`}><ClipboardList aria-hidden="true" />Create the first order</Link>
          )}
        </section>
      </div>
    </>
  )
}
