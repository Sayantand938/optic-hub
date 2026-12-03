import { Link, useSearchParams } from 'react-router-dom'
import { BookOpenText, CalendarCheck, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Glasses, Phone } from 'lucide-react'
import { useStore } from '../store'
import { Avatar, Chips, Empty, PageHeader, STATUS_ICONS, statusClass } from '../components'
import { fullName, isoDate, money, totals } from '../utils'

type By = 'order' | 'delivery'
const DAY = /^\d{4}-\d{2}-\d{2}$/

const parse = (iso: string) => new Date(iso + 'T00:00:00')
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', o).format(parse(iso))

/** /order-book?date=YYYY-MM-DD&by=order|delivery — every order for one day, a week at a glance above it. */
export default function OrderBook() {
  const { data } = useStore()
  const [params, setParams] = useSearchParams()
  const today = isoDate()
  const date = DAY.test(params.get('date') ?? '') ? params.get('date')! : today
  const by: By = params.get('by') === 'delivery' ? 'delivery' : 'order'
  const go = (next: { date?: string; by?: By }) =>
    setParams({ date: next.date ?? date, by: next.by ?? by }, { replace: true })

  const cur = data.settings.currency
  const key = (o: (typeof data.orders)[number]) => (by === 'order' ? o.date : o.deliveredOn)
  const countOn = (d: string) => data.orders.filter((o) => key(o) === d).length

  // Monday-to-Sunday week around the chosen day.
  const monday = isoDate(-((parse(date).getDay() + 6) % 7), parse(date))
  const week = Array.from({ length: 7 }, (_, i) => isoDate(i, parse(monday)))

  const rows = data.orders.filter((o) => key(o) === date).sort((a, b) => a.shopNo - b.shopNo)
  const live = rows.filter((o) => o.status !== 'Cancelled')
  const sum = live.reduce((s, o) => {
    const t = totals(o)
    return { total: s.total + t.total, paid: s.paid + Math.min(t.paid, t.total), balance: s.balance + t.balance }
  }, { total: 0, paid: 0, balance: 0 })
  const customer = (id: string) => data.customers.find((c) => c.id === id)

  return (
    <>
      <PageHeader title="Order book" icon={BookOpenText} subtitle={by === 'order' ? 'Orders by the day they were placed' : 'Orders by the day they were delivered'}>
        <Link className="btn primary" to="/orders/new"><ClipboardList aria-hidden="true" />New order</Link>
      </PageHeader>

      <section className="panel book-controls">
        <Chips label="Show orders by" value={by} onChange={(v) => go({ by: v })} options={[
          { value: 'order', label: 'Order date', icon: CalendarDays },
          { value: 'delivery', label: 'Delivered on', icon: CalendarCheck },
        ]} />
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
            const n = countOn(d)
            return (
              <li key={d}>
                <button type="button" aria-pressed={d === date} className={'book-day' + (d === today ? ' today' : '')}
                  aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${n} ${n === 1 ? 'order' : 'orders'}`}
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

      <section aria-labelledby="book-day-title" className="book-day-section">
        <header className="book-day-head">
          <h2 id="book-day-title">{fmt(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
          <dl className="book-sum">
            <div><dt>Orders</dt><dd>{rows.length}</dd></div>
            <div><dt>Value</dt><dd>{money(sum.total, cur)}</dd></div>
            <div><dt>Paid</dt><dd>{money(sum.paid, cur)}</dd></div>
            <div><dt>Balance</dt><dd className={sum.balance > 0 ? 'owing' : ''}>{money(sum.balance, cur)}</dd></div>
          </dl>
        </header>

        {rows.length === 0 ? (
          <Empty icon={CalendarDays} text={by === 'order' ? 'No orders were placed on this day.' : 'No orders were delivered on this day.'} />
        ) : (
          <ul className="cards records" aria-label="Orders on this day">
            {rows.map((o) => {
              const c = customer(o.customerId)
              const t = totals(o)
              const Icon = STATUS_ICONS[o.status]
              return (
                <li key={o.id} className={statusClass(o.status)}>
                  <Link className="panel record book-order" to={`/orders/${o.id}/invoice`}>
                    <header className="record-head">
                      <div className="record-title"><b className="order-no">No. {o.shopNo}</b>
                        <small>Invoice #{o.number}, {by === 'order' ? (o.deliveredOn ? `delivered ${fmt(o.deliveredOn, { day: 'numeric', month: 'short' })}` : 'not delivered yet') : `ordered ${fmt(o.date, { day: 'numeric', month: 'short' })}`}</small>
                      </div>
                      <span className="badge"><Icon aria-hidden="true" />{o.status}</span>
                    </header>
                    <div className="person">
                      <Avatar name={c?.name ?? '?'} />
                      <div><b>{c ? fullName(c) : 'Unknown customer'}</b>{c?.phone && <small><Phone aria-hidden="true" />{c.phone}</small>}</div>
                    </div>
                    <p className="record-items"><Glasses aria-hidden="true" />{o.items.map((i) => i.description).filter(Boolean).join(', ') || 'No items'}</p>
                    <dl className="record-figures">
                      <div><dt>Total</dt><dd>{money(t.total, cur)}</dd></div>
                      <div><dt>Paid</dt><dd>{money(Math.min(t.paid, t.total), cur)}</dd></div>
                      <div><dt>Balance</dt><dd className={t.balance > 0 ? 'owing' : 'paid'}>{t.balance > 0 ? money(t.balance, cur) : 'Paid'}</dd></div>
                    </dl>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}
