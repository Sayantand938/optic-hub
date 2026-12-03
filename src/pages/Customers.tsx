import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, UserPlus, Users } from 'lucide-react'
import { useStore } from '../store'
import { Avatar, Empty, PageHeader, Search } from '../components'
import { formatDate, fullName, isoDate } from '../utils'

const PAGE = 24

export default function Customers() {
  const { data } = useStore()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [params] = useSearchParams()
  const q = query.trim().toLowerCase()
  const rows = data.customers.filter((c) => [c.name, c.phone, c.altPhone, c.email, c.city].some((v) => v.toLowerCase().includes(q)))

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
        <ul className="cards records customer-cards" aria-label="Customers">
          {rows.slice(0, limit).map((c) => {
            const mine = data.orders.filter((o) => o.customerId === c.id)
            const lastVisit = mine.reduce((d, o) => (o.date > d ? o.date : d), '')
            return (
              <li key={c.id}>
                <Link className="panel record customer-card" to={`/customers/${c.id}`}>
                  <Avatar name={c.name} />
                  <span className="customer-card-text">
                    <b>{fullName(c)}</b>
                    <span><span className="num-text">{c.phone || 'No phone'}</span>{c.city && <span className="muted">, {c.city}</span>}</span>
                    <small>{mine.length ? `${mine.length} ${mine.length === 1 ? 'order' : 'orders'}, last on ${formatDate(lastVisit)}` : 'No orders yet'}</small>
                  </span>
                  <ChevronRight className="chev" aria-hidden="true" />
                </Link>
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
