import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BadgeIndianRupee, CalendarDays, Contact, Mail, MapPin, NotebookPen, Pencil, Phone, PhoneForwarded, Trash2, UserPlus } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../../api'
import { Avatar, Empty, KebabMenu, PageHeader, profileLine, Search, ExternalLink } from '../components'
import { formatDate, fullName, matches, money } from '../../utils'
import type { Staff } from '../../types'
import { ask, showError, toast } from '../feedback'

/** /staff — everyone who works at the shop, with their salary. */
export default function StaffList() {
  const { data } = useStore()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const cur = data.settings.currency
  const rows = data.staff.filter((s) => [fullName(s), s.designation, s.phone, s.altPhone, s.email, s.city].some((v) => matches(v, q)))
  const working = data.staff.filter((s) => s.active)
  const payroll = working.reduce((sum, s) => sum + s.salary, 0)

  async function remove(s: Staff) {
    if (await ask(`Delete ${fullName(s)}?`)) api.staff.remove(s.id).then(() => toast('Staff member deleted.'), showError)
  }

  return (
    <>
      <PageHeader title="Staff" icon={Contact}
        subtitle={`${working.length} working, ${money(payroll, cur)} a month in salaries`}>
        <Link className="btn primary" to="/staff/new"><UserPlus aria-hidden="true" />Add staff</Link>
      </PageHeader>
      <div className="toolbar">
        <Search placeholder="Search by name, designation, phone or city" value={query} onChange={setQuery} />
      </div>
      {rows.length === 0 && <Empty icon={Contact} text={data.staff.length ? 'Nobody matches. Try another name or number.' : 'No staff yet. Add the people who work at your shop.'} />}
      <div className="cards">
        {rows.map((s) => (
          <article className="panel record consultant" key={s.id}>
            <div className="person">
              <Avatar name={s.name} />
              <div><h2>{fullName(s)}</h2><small>{s.designation && <span className="role">{s.designation}</span>}{profileLine(s)}</small></div>
              <span className={s.active ? 'tag on' : 'tag'}>{s.active ? 'Working' : 'Left'}</span>
              <KebabMenu label={`Actions for ${fullName(s)}`} items={[
                { label: 'Edit', icon: Pencil, onSelect: () => navigate(`/staff/${s.id}/edit`) },
                { label: 'Delete', icon: Trash2, danger: true, onSelect: () => remove(s) },
              ]} />
            </div>
            <ul className="facts">
              <li><Phone aria-hidden="true" />{s.phone ? <ExternalLink className="num-text" href={`tel:${s.phone.replace(/\s/g, '')}`}>{s.phone}</ExternalLink> : '—'}</li>
              {s.altPhone && <li><PhoneForwarded aria-hidden="true" /><span className="num-text">{s.altPhone}</span></li>}
              {s.email && <li><Mail aria-hidden="true" /><span className="truncate">{s.email}</span></li>}
              {s.city && <li><MapPin aria-hidden="true" />{s.city}</li>}
              <li><BadgeIndianRupee aria-hidden="true" /><b className="num-text">{money(s.salary, cur)}</b> a month</li>
              {s.joinedOn && <li><CalendarDays aria-hidden="true" />Joined {formatDate(s.joinedOn)}</li>}
              {s.notes.trim() && <li><NotebookPen aria-hidden="true" /><span className="truncate">{s.notes}</span></li>}
            </ul>
          </article>
        ))}
      </div>
    </>
  )
}
