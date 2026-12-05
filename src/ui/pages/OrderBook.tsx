import { Link, useSearchParams } from 'react-router-dom'
import { BookOpenText, CalendarCheck, CalendarDays, CalendarRange, ChevronLeft, ChevronRight, ClipboardList, Glasses, Phone } from 'lucide-react'
import { useStore } from '../store'
import { Avatar, Chips, Empty, PageHeader, STATUS_ICONS, statusClass } from '../components'
import { fullName, isoDate, money, totals } from '../../utils'

type By = 'order' | 'delivery'
type View = 'day' | 'range'
const DAY = /^\d{4}-\d{2}-\d{2}$/

const parse = (iso: string) => new Date(iso + 'T00:00:00')
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', o).format(parse(iso))
const monthStart = (iso: string) => iso.slice(0, 8) + '01'
const monthEnd = (iso: string) => { const d = parse(monthStart(iso)); return isoDate(-1, new Date(d.getFullYear(), d.getMonth() + 1, 1)) }
/** "1 – 15 Dec 2026", "28 Nov – 3 Dec 2026", or one day. */
function rangeTitle(from: string, to: string) {
  if (from === to) return fmt(from, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const sameYear = from.slice(0, 4) === to.slice(0, 4), sameMonth = sameYear && from.slice(0, 7) === to.slice(0, 7)
  const start = fmt(from, sameMonth ? { day: 'numeric' } : sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })
  return `${start} – ${fmt(to, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

/**
 * /order-book?date=YYYY-MM-DD&by=order|delivery — every order for one day, a week at a glance above it.
 * /order-book?from=YYYY-MM-DD&to=YYYY-MM-DD&by=… — every order in a range of days, grouped by day.
 */
export default function OrderBook() {
  const { data } = useStore()
  const [params, setParams] = useSearchParams()
  const today = isoDate()
  const date = DAY.test(params.get('date') ?? '') ? params.get('date')! : today
  const by: By = params.get('by') === 'delivery' ? 'delivery' : 'order'
  const fromParam = params.get('from') ?? '', toParam = params.get('to') ?? ''
  const view: View = DAY.test(fromParam) && DAY.test(toParam) ? 'range' : 'day'
  // A range given back to front is read front to back.
  const [from, to] = view === 'range' ? [fromParam, toParam].sort() : [date, date]
  const go = (next: { date?: string; by?: By }) =>
    setParams({ date: next.date ?? date, by: next.by ?? by }, { replace: true })
  const goRange = (next: { from?: string; to?: string; by?: By }) =>
    setParams({ from: next.from ?? from, to: next.to ?? to, by: next.by ?? by }, { replace: true })
  const setView = (v: View) => (v === 'range' ? goRange({ from: monthStart(date), to: date }) : go({ date: to }))
  const setBy = (v: By) => (view === 'range' ? goRange({ by: v }) : go({ by: v }))
  const lastMonth = isoDate(-1, parse(monthStart(today)))
  const presets = [
    { label: 'This week', from: isoDate(-((parse(today).getDay() + 6) % 7), parse(today)), to: today },
    { label: 'This month', from: monthStart(today), to: today },
    { label: 'Last month', from: monthStart(lastMonth), to: lastMonth },
  ]

  const cur = data.settings.currency
  const key = (o: (typeof data.orders)[number]) => (by === 'order' ? o.date : o.deliveredOn)
  const countOn = (d: string) => data.orders.filter((o) => key(o) === d).length

  // Monday-to-Sunday week around the chosen day.
  const monday = isoDate(-((parse(date).getDay() + 6) % 7), parse(date))
  const week = Array.from({ length: 7 }, (_, i) => isoDate(i, parse(monday)))

  const rows = data.orders.filter((o) => { const k = key(o); return !!k && k >= from && k <= to })
    .sort((a, b) => key(a).localeCompare(key(b)) || a.shopNo - b.shopNo)
  // In a range, each day's orders sit under that day's heading.
  const days = [...new Set(rows.map(key))]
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
        <Chips label="Period" value={view} onChange={setView} options={[
          { value: 'day', label: 'Day', icon: CalendarDays },
          { value: 'range', label: 'Range', icon: CalendarRange },
        ]} />
        <Chips label="Show orders by" value={by} onChange={setBy} options={[
          { value: 'order', label: 'Order date', icon: CalendarDays },
          { value: 'delivery', label: 'Delivered on', icon: CalendarCheck },
        ]} />
        {view === 'day' ? <>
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
        </> : <>
          <div className="book-range">
            <label className="field"><span>From</span>
              <input type="date" value={from} max={to} onChange={(e) => DAY.test(e.target.value) && goRange({ from: e.target.value })} /></label>
            <label className="field"><span>To</span>
              <input type="date" value={to} min={from} onChange={(e) => DAY.test(e.target.value) && goRange({ to: e.target.value })} /></label>
          </div>
          <div className="book-presets">
            {presets.map((p) => (
              <button key={p.label} type="button" className="btn small" aria-pressed={p.from === from && p.to === to}
                onClick={() => goRange({ from: p.from, to: p.to })}>{p.label}</button>
            ))}
          </div>
        </>}
      </section>

      <section aria-labelledby="book-day-title" className="book-day-section">
        <header className="book-day-head">
          <h2 id="book-day-title">{rangeTitle(from, to)}</h2>
          <dl className="book-sum">
            <div><dt>Orders</dt><dd>{rows.length}</dd></div>
            <div><dt>Value</dt><dd>{money(sum.total, cur)}</dd></div>
            <div><dt>Paid</dt><dd>{money(sum.paid, cur)}</dd></div>
            <div><dt>Balance</dt><dd className={sum.balance > 0 ? 'owing' : ''}>{money(sum.balance, cur)}</dd></div>
          </dl>
        </header>

        {rows.length === 0 ? (
          <Empty icon={CalendarDays} text={`No orders were ${by === 'order' ? 'placed' : 'delivered'} ${view === 'range' ? 'in these days' : 'on this day'}.`} />
        ) : (view === 'range' ? days : [from]).map((d) => (
          <div key={d} className="book-group">
          {view === 'range' && <h3 className="book-group-head">{fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}
            <span>{rows.filter((o) => key(o) === d).length}</span></h3>}
          <ul className="cards records" aria-label={`Orders on ${fmt(d, { day: 'numeric', month: 'long' })}`}>
            {rows.filter((o) => key(o) === d).map((o) => {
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
          </div>
        ))}
      </section>
    </>
  )
}
