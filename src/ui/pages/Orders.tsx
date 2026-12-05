import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, FilePen, Glasses, Pencil, Phone, Plus, Printer, ReceiptText, Trash2 } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../../api'
import { Avatar, Chips, Empty, KebabMenu, PageHeader, Search, STATUS_ICONS, statusClass } from '../components'
import { formatDate, fullName, isoDate, matches, money, totals } from '../../utils'
import { ORDER_STATUSES, type Order, type OrderStatus } from '../../types'
import { ask, showError, toast } from '../feedback'

const PAGE = 24

export default function Orders() {
  const { data } = useStore()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<OrderStatus | ''>(() => ORDER_STATUSES.find((s) => s === params.get('status')) ?? '')
  const [limit, setLimit] = useState(PAGE)
  const today = isoDate()
  const cur = data.settings.currency
  const customer = (id: string) => data.customers.find((c) => c.id === id)

  const q = query.trim().toLowerCase()
  const rows = data.orders
    .filter((o) => !status || o.status === status)
    .filter((o) => matches(`no. ${o.shopNo} #${o.number} ${customer(o.customerId)?.name} ${customer(o.customerId)?.phone} ${customer(o.customerId)?.altPhone}`, q))
    .sort((a, b) => b.shopNo - a.shopNo || b.number - a.number)

  async function remove(o: Order) {
    if (await ask(`Delete order no. ${o.shopNo} (invoice #${o.number})?`)) api.orders.remove(o.id).then(() => toast('Order deleted.'), showError)
  }

  async function discard(id: string) {
    if (await ask('Discard this draft order?')) api.drafts.discard(id).then(() => toast('Draft discarded.'), showError)
  }
  const edited = (iso: string) => iso
    ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : ''

  if (params.get('new')) return <Navigate to="/orders/new" replace />

  return (
    <>
      <PageHeader title="Orders" icon={ReceiptText}
        subtitle={`${money(data.orders.reduce((s, o) => s + totals(o).balance, 0), cur)} still to collect across ${data.orders.length} orders`}>
        <Link className="btn primary" to="/orders/new"><Plus aria-hidden="true" />New order</Link>
      </PageHeader>
      {data.drafts.length > 0 && (
        <section className="drafts" aria-labelledby="drafts-title">
          <h2 id="drafts-title"><FilePen aria-hidden="true" />Drafts <span className="chip-count">{data.drafts.length}</span></h2>
          <ul className="draft-list">
            {[...data.drafts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((d) => {
              const c = customer(d.customerId)
              const items = d.items.map((i) => i.description).filter(Boolean).join(', ')
              return (
                <li key={d.id} className="panel draft">
                  <Link to={`/orders/new?draft=${d.id}`} className="draft-link">
                    <span className="draft-text">
                      <b>{c ? fullName(c) : 'No customer yet'}</b>
                      <small>{items || 'No items yet'}{d.updatedAt && `, edited ${edited(d.updatedAt)}`}</small>
                    </span>
                    <span className="draft-resume">Resume<ChevronRight aria-hidden="true" /></span>
                  </Link>
                  <KebabMenu label="Draft actions" items={[
                    { label: 'Resume', icon: FilePen, onSelect: () => navigate(`/orders/new?draft=${d.id}`) },
                    { label: 'Discard', icon: Trash2, danger: true, onSelect: () => discard(d.id) },
                  ]} />
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <div className="toolbar">
        <Search placeholder="Search by order no., invoice no., name or phone" value={query} onChange={(v) => { setQuery(v); setLimit(PAGE) }} />
        <Chips label="Filter by status" value={status} onChange={(v) => { setStatus(v); setLimit(PAGE) }} options={[
          { value: '' as const, label: 'All', count: data.orders.length },
          ...ORDER_STATUSES.map((s) => ({ value: s, label: s, icon: STATUS_ICONS[s], tone: statusClass(s), count: data.orders.filter((o) => o.status === s).length })),
        ]} />
      </div>
      {rows.length === 0 ? <Empty icon={ReceiptText} text="No orders match. Create one, or change the search or filter." /> : (
        <ul className="cards records" aria-label="Orders">
          {rows.slice(0, limit).map((o) => {
            const c = customer(o.customerId)
            const t = totals(o)
            const Icon = STATUS_ICONS[o.status]
            return (
              <li key={o.id} className={'panel record ' + statusClass(o.status)}>
                <header className="record-head">
                  <div className="record-title"><b className="order-no">No. {o.shopNo}</b><small>Invoice #{o.number}, ordered {formatDate(o.date)}</small></div>
                  <span className="badge"><Icon aria-hidden="true" />{o.status}</span>
                  <KebabMenu label={`Actions for order no. ${o.shopNo}`} items={[
                    { label: 'Invoice', icon: Printer, onSelect: () => navigate(`/orders/${o.id}/invoice`) },
                    { label: 'Edit', icon: Pencil, onSelect: () => navigate(`/orders/${o.id}/edit`) },
                    { label: 'Delete', icon: Trash2, danger: true, onSelect: () => remove(o) },
                  ]} />
                </header>
                <div className="person">
                  <Avatar name={c?.name ?? '?'} />
                  <div><b>{c ? fullName(c) : 'Unknown customer'}</b>{c?.phone && <small><Phone aria-hidden="true" />{c.phone}</small>}</div>
                </div>
                <p className="record-items"><Glasses aria-hidden="true" />{o.items.map((i) => i.description).filter(Boolean).join(', ') || 'No items'}</p>
                <dl className="record-figures">
                  {o.deliveredOn ? <div><dt>Delivered</dt><dd>{formatDate(o.deliveredOn)}</dd></div> : <div><dt>Ordered</dt><dd>{formatDate(o.date)}</dd></div>}
                  <div><dt>Total</dt><dd>{money(t.total, cur)}</dd></div>
                  <div><dt>Balance</dt><dd className={t.balance > 0 ? 'owing' : 'paid'}>{t.balance > 0 ? money(t.balance, cur) : 'Paid'}</dd></div>
                </dl>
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
