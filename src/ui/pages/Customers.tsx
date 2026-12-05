import { useDeferredValue, useMemo, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, UserPlus, Users } from 'lucide-react'
import { useStore } from '../store'
import { Avatar, Empty, PageHeader, Search, ShowMore } from '../components'
import { formatDate, fullName, isoDate, matches } from '../../utils'

const PAGE = 24

export default function Customers() {
  const { data, index } = useStore()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [params] = useSearchParams()
  const q = useDeferredValue(query.trim().toLowerCase())
  const rows = useMemo(() => data.customers.filter((c) => [c.name, c.phone, c.altPhone, c.email, c.city].some((v) => matches(v, q))), [data.customers, q])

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
            const mine = index.ordersOf(c.id)
            const lastVisit = mine[0]?.date ?? ''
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
      <ShowMore shown={limit} total={rows.length} page={PAGE} onMore={() => setLimit((n) => n + PAGE)} />
    </>
  )
}
