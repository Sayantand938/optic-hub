import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { IndianRupee, Mail, MapPin, Pencil, Phone, PhoneForwarded, ReceiptText, Stethoscope, Trash2, UserPlus, Wallet } from 'lucide-react'
import { useStore } from '../store'
import { Avatar, Empty, KebabMenu, PageHeader, profileLine, Search } from '../components'
import { fullName, money, totals } from '../utils'
import { DAYS, type Consultant } from '../types'

export default function Consultants() {
  const { data, setData } = useStore()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const rows = data.consultants.filter((c) => [fullName(c), c.role, c.phone, c.altPhone, c.email, c.city].some((v) => v.toLowerCase().includes(q)))

  function remove(c: Consultant) {
    if (data.orders.some((o) => o.consultantId === c.id)) return alert(`${fullName(c)} is linked to orders. Mark them inactive instead.`)
    if (confirm(`Delete ${fullName(c)}?`)) setData((d) => ({ ...d, consultants: d.consultants.filter((x) => x.id !== c.id) }))
  }

  if (params.get('new')) return <Navigate to="/consultants/new" replace />

  return (
    <>
      <PageHeader title="Consultants" icon={Stethoscope}
        subtitle={`In today: ${data.consultants.filter((c) => c.active && c.days.includes(new Date().toLocaleDateString('en-US', { weekday: 'short' }))).map(fullName).join(', ') || 'nobody scheduled'}`}>
        <Link className="btn primary" to="/consultants/new"><UserPlus aria-hidden="true" />Add consultant</Link>
      </PageHeader>
      <div className="toolbar">
        <Search placeholder="Search by name, role, phone or city" value={query} onChange={setQuery} />
      </div>
      {rows.length === 0 && <Empty icon={Stethoscope} text={data.consultants.length ? 'No consultants match. Try another name or number.' : 'No consultants yet. Add the people who test eyes at your shop.'} />}
      <div className="cards">
        {rows.map((c) => {
          const mine = data.orders.filter((o) => o.consultantId === c.id)
          const count = mine.length
          const revenue = mine.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + totals(o).total, 0)
          const FeeIcon = data.settings.currency === 'INR' ? IndianRupee : Wallet
          return (
          <article className="panel record consultant" key={c.id}>
            <div className="person">
              <Avatar name={c.name} />
              <div><h2>{fullName(c)}</h2><small><span className="role">{c.role}</span>{profileLine(c) && <>{profileLine(c)}</>}</small></div>
              <span className={c.active ? 'tag on' : 'tag'}>{c.active ? 'Active' : 'Inactive'}</span>
              <KebabMenu label={`Actions for ${fullName(c)}`} items={[
                { label: 'Edit', icon: Pencil, onSelect: () => navigate(`/consultants/${c.id}/edit`) },
                { label: 'Delete', icon: Trash2, danger: true, onSelect: () => remove(c) },
              ]} />
            </div>
            <ul className="facts">
              <li><Phone aria-hidden="true" />{c.phone || '—'}</li>
              {c.altPhone && <li><PhoneForwarded aria-hidden="true" />{c.altPhone}</li>}
              {c.email && <li><Mail aria-hidden="true" />{c.email}</li>}
              {c.city && <li><MapPin aria-hidden="true" />{c.city}</li>}
              <li><FeeIcon aria-hidden="true" />{money(c.fee, data.settings.currency)} per visit</li>
              <li><ReceiptText aria-hidden="true" />{money(revenue, data.settings.currency)} billed on {count} {count === 1 ? 'order' : 'orders'}</li>
            </ul>
            <div className="week" role="group" aria-label={c.days.length ? `Available ${c.days.join(', ')}` : 'No days set'}>
              {DAYS.map((d) => <span key={d} className={c.days.includes(d) ? 'on' : ''}>{d}</span>)}
            </div>
          </article>
          )
        })}
      </div>
    </>
  )
}
