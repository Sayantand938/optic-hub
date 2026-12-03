import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarDays, Mail, MapPin, Pencil, Phone, PhoneForwarded, Plus, ReceiptText, Trash2, UserPlus, Users } from 'lucide-react'
import { useStore } from '../store'
import { Avatar, Empty, KebabMenu, PageHeader, profileLine, RxPreview, Search } from '../components'
import { formatDate, fullName, isoDate } from '../utils'
import type { Customer } from '../types'

const PAGE = 24

export default function Customers() {
  const { data, setData } = useStore()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const q = query.trim().toLowerCase()
  const rows = data.customers.filter((c) => [c.name, c.phone, c.altPhone, c.email, c.city].some((v) => v.toLowerCase().includes(q)))

  function remove(c: Customer) {
    if (data.orders.some((o) => o.customerId === c.id)) return alert(`${fullName(c)} has orders and cannot be deleted.`)
    if (confirm(`Delete ${fullName(c)}?`)) setData((d) => ({ ...d, customers: d.customers.filter((x) => x.id !== c.id) }))
  }

  if (params.get('new')) return <Navigate to="/customers/new" replace />

  return (
    <>
      <PageHeader title="Customers" icon={Users}
        subtitle={`${data.customers.length} customers, ${data.customers.filter((c) => c.createdAt.startsWith(isoDate().slice(0, 7))).length} new this month`}>
        <Link className="btn primary" to="/customers/new"><UserPlus aria-hidden="true" />Add customer</Link>
      </PageHeader>
      <div className="toolbar">
        <Search placeholder="Search by name, phone, email or city" value={query} onChange={(v) => { setQuery(v); setLimit(PAGE) }} />
      </div>
      {rows.length === 0 ? <Empty icon={Users} text={data.customers.length ? 'No customers match. Try another name or number.' : 'No customers yet. Add your first one.'} /> : (
        <ul className="cards records" aria-label="Customers">
          {rows.slice(0, limit).map((c) => {
            const count = data.orders.filter((o) => o.customerId === c.id).length
            return (
              <li key={c.id} className="panel record">
                <header className="record-head">
                  <div className="person">
                    <Avatar name={c.name} />
                    <div><b>{fullName(c)}</b>{profileLine(c) && <small>{profileLine(c)}</small>}</div>
                  </div>
                  <KebabMenu label={`Actions for ${fullName(c)}`} items={[
                    { label: 'New order', icon: Plus, onSelect: () => navigate(`/orders/new?customer=${c.id}`) },
                    { label: 'Edit', icon: Pencil, onSelect: () => navigate(`/customers/${c.id}/edit`) },
                    { label: 'Delete', icon: Trash2, danger: true, onSelect: () => remove(c) },
                  ]} />
                </header>
                <ul className="facts">
                  <li><Phone aria-hidden="true" /><span className="num-text">{c.phone || '—'}</span></li>
                  {c.altPhone && <li><PhoneForwarded aria-hidden="true" /><span className="num-text">{c.altPhone}</span></li>}
                  {c.email && <li><Mail aria-hidden="true" /><span className="truncate">{c.email}</span></li>}
                  {c.city && <li><MapPin aria-hidden="true" />{c.city}</li>}
                </ul>
                <RxPreview rx={c.prescription} />
                <footer className="record-foot">
                  <span><CalendarDays aria-hidden="true" />Since {formatDate(c.createdAt)}</span>
                  <span><ReceiptText aria-hidden="true" />{count} {count === 1 ? 'order' : 'orders'}</span>
                </footer>
              </li>
            )
          })}
        </ul>
      )}
      {rows.length > limit && (
        <button className="btn show-more" onClick={() => setLimit((n) => n + PAGE)}>
          Show {Math.min(PAGE, rows.length - limit)} more <span className="muted">({rows.length - limit} left)</span>
        </button>
      )}
    </>
  )
}
