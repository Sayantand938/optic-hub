import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, CalendarClock, ChartPie, Glasses, IndianRupee, LayoutDashboard, Plus, ReceiptText, ShoppingBag,
  Stethoscope, TrendingDown, TrendingUp, Wallet,
} from 'lucide-react'
import { upsert, useStore } from '../store'
import { Avatar, Chips, PageHeader, STATUS_ICONS, statusClass } from '../components'
import { AreaChart, BarList, CountUp, Donut, Sparkline, type Point } from '../charts'
import { compactMoney, formatDate, fullName, greeting, isoDate, shortDay, totals } from '../utils'
import { ORDER_STATUSES, type Order, type OrderStatus } from '../types'

const STAGES: { status: OrderStatus; title: string; next?: OrderStatus; action?: string }[] = [
  { status: 'Pending', title: 'To send to lab', next: 'In Lab', action: 'Send to lab' },
  { status: 'In Lab', title: 'In the lab', next: 'Ready', action: 'Mark ready' },
  { status: 'Ready', title: 'Ready for pickup', next: 'Delivered', action: 'Mark delivered' },
  { status: 'Delivered', title: 'Recently delivered' },
]

const TONE: Record<OrderStatus, string> = {
  Pending: 'var(--t-pending)', 'In Lab': 'var(--t-lab)', Ready: 'var(--t-ready)', Delivered: 'var(--t-delivered)', Cancelled: 'var(--t-cancelled)',
}

type Range = '7' | '30' | '90'

function Delta({ now, before, label }: { now: number; before: number; label: string }) {
  if (!before) return <span className="delta flat">No data for {label}</span>
  const pct = Math.round(((now - before) / before) * 100)
  const Icon = pct >= 0 ? TrendingUp : TrendingDown
  return <span className={'delta ' + (pct >= 0 ? 'up' : 'down')}><Icon aria-hidden="true" />{pct >= 0 ? '+' : ''}{pct}% <span>vs {label}</span></span>
}

export default function Dashboard() {
  const { data, setData } = useStore()
  const { orders, customers, consultants, settings } = data
  const [range, setRange] = useState<Range>('30')
  const cur = settings.currency
  const m0 = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n)
  const today = isoDate()
  const live = orders.filter((o) => o.status !== 'Cancelled')

  // Daily sales and order counts.
  const byDay = new Map<string, { sales: number; count: number }>()
  for (const o of live) {
    const d = byDay.get(o.date) ?? { sales: 0, count: 0 }
    d.sales += totals(o).total
    d.count += 1
    byDay.set(o.date, d)
  }
  const days = (n: number) => Array.from({ length: n }, (_, i) => {
    const date = isoDate(i - n + 1)
    return { date, ...(byDay.get(date) ?? { sales: 0, count: 0 }) }
  })

  // This month to date vs the same days of last month.
  const now = new Date()
  const prevLast = new Date(now.getFullYear(), now.getMonth(), 0)
  const prevStart = isoDate(0, new Date(now.getFullYear(), now.getMonth() - 1, 1))
  const prevEnd = isoDate(0, new Date(now.getFullYear(), now.getMonth() - 1, Math.min(now.getDate(), prevLast.getDate())))
  const monthOrders = live.filter((o) => o.date.startsWith(today.slice(0, 7)))
  const prevOrders = live.filter((o) => o.date >= prevStart && o.date <= prevEnd)
  const sum = (list: Order[]) => list.reduce((s, o) => s + totals(o).total, 0)
  const monthSales = sum(monthOrders), prevSales = sum(prevOrders)
  const avg = monthOrders.length ? monthSales / monthOrders.length : 0
  const prevAvg = prevOrders.length ? prevSales / prevOrders.length : 0

  const open = live.filter((o) => o.status !== 'Delivered')
  const due = live.reduce((s, o) => s + totals(o).balance, 0)
  const owing = live.filter((o) => totals(o).balance > 0).length
  const openValue = sum(open)
  const collected = openValue ? Math.min(1, (openValue - due) / openValue) : 1

  const last30 = days(30)
  const series = days(Number(range))
  const points: Point[] = series.map((d) => ({
    key: d.date, value: d.sales, sub: `${d.count} ${d.count === 1 ? 'order' : 'orders'}`,
    label: range === '7' ? new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short' }) : shortDay(d.date),
    full: formatDate(d.date),
  }))
  const rangeTotal = series.reduce((s, d) => s + d.sales, 0)

  // Revenue by consultant and best-selling items, last 90 days.
  const since90 = isoDate(-89)
  const recent = live.filter((o) => o.date >= since90)
  const byConsultant = [...consultants.map((c) => ({ key: c.id, name: fullName(c) })), { key: '', name: 'Walk-in' }]
    .map(({ key, name }) => {
      const list = recent.filter((o) => o.consultantId === key)
      return { key: key || 'walk-in', name, value: sum(list), count: list.length }
    })
    .filter((r) => r.count > 0)
    .sort((a, b) => b.value - a.value)
  const itemMap = new Map<string, { value: number; qty: number }>()
  for (const o of recent) for (const i of o.items) {
    const e = itemMap.get(i.description) ?? { value: 0, qty: 0 }
    e.value += i.qty * i.price
    e.qty += i.qty
    itemMap.set(i.description, e)
  }
  const topItems = [...itemMap].sort((a, b) => b[1].value - a[1].value).slice(0, 5)

  const move = (o: Order, status: OrderStatus) => setData((d) => ({ ...d, orders: upsert(d.orders, { ...o, status }) }))
  const customer = (id: string) => customers.find((c) => c.id === id)

  return (
    <>
      <PageHeader title={greeting()} icon={LayoutDashboard}
        subtitle={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
        <Link className="btn primary" to="/orders?new=1"><Plus aria-hidden="true" />New order</Link>
      </PageHeader>

      <section className="kpis" aria-label="Key figures">
        <article className="kpi">
          <header><span className="kpi-icon">{cur === 'INR' ? <IndianRupee /> : <Wallet />}</span>Sales this month</header>
          <b className="kpi-value"><CountUp value={monthSales} format={m0} /></b>
          <Delta now={monthSales} before={prevSales} label="last month" />
          <Sparkline values={last30.map((d) => d.sales)} />
        </article>
        <article className="kpi">
          <header><span className="kpi-icon"><ReceiptText /></span>Orders this month</header>
          <b className="kpi-value"><CountUp value={monthOrders.length} format={(n) => String(Math.round(n))} /></b>
          <Delta now={monthOrders.length} before={prevOrders.length} label="last month" />
          <Sparkline values={last30.map((d) => d.count)} />
        </article>
        <article className="kpi">
          <header><span className="kpi-icon"><ShoppingBag /></span>Average order</header>
          <b className="kpi-value"><CountUp value={avg} format={m0} /></b>
          <Delta now={avg} before={prevAvg} label="last month" />
          <p className="kpi-note">{customers.length} customers on file</p>
        </article>
        <article className="kpi">
          <header><span className="kpi-icon"><Wallet /></span>Balance to collect</header>
          <b className="kpi-value"><CountUp value={due} format={m0} /></b>
          <span className="delta flat">from {owing} {owing === 1 ? 'order' : 'orders'}</span>
          <div className="meter" role="meter" aria-valuenow={Math.round(collected * 100)} aria-valuemin={0} aria-valuemax={100}
            aria-label="Share of open order value already paid">
            <div style={{ width: `${collected * 100}%` }} />
          </div>
          <p className="kpi-note">{Math.round(collected * 100)}% of open orders paid</p>
        </article>
      </section>

      <div className="grid-2-1">
        <section className="panel">
          <header className="panel-head">
            <div>
              <h2><TrendingUp aria-hidden="true" />Sales</h2>
              <p className="panel-sub"><b>{m0(rangeTotal)}</b> in the last {range} days</p>
            </div>
            <Chips label="Date range" value={range} onChange={setRange}
              options={[{ value: '7', label: '7D' }, { value: '30', label: '30D' }, { value: '90', label: '90D' }]} />
          </header>
          <AreaChart points={points} format={m0} formatTick={(n) => compactMoney(n, cur)} title={`Daily sales, last ${range} days`} height={310} />
        </section>

        <section className="panel">
          <header className="panel-head">
            <div><h2><ChartPie aria-hidden="true" />Order status</h2><p className="panel-sub">Orders placed in the last 30 days</p></div>
          </header>
          <Donut centerLabel="orders" segments={ORDER_STATUSES.map((s) => ({
            key: s, label: s, tone: TONE[s], icon: STATUS_ICONS[s], value: orders.filter((o) => o.status === s && o.date >= isoDate(-29)).length,
          }))} />
        </section>
      </div>

      <div className="board">
        {STAGES.map(({ status, title, next, action }) => {
          const all = orders.filter((o) => o.status === status)
            .sort((a, b) => (next ? a.dueDate.localeCompare(b.dueDate) : b.number - a.number))
          const shown = next ? all.slice(0, 4) : all.slice(0, 3)
          const Icon = STATUS_ICONS[status]
          return (
            <section className={'lane ' + statusClass(status)} key={status} aria-label={title}>
              <h2><span className="lane-icon"><Icon aria-hidden="true" /></span>{title}<span className="count">{all.length}</span></h2>
              {shown.length === 0 && <p className="lane-empty">Nothing here right now.</p>}
              {shown.map((o) => {
                const { balance } = totals(o)
                const late = !!next && status !== 'Ready' && o.dueDate < today
                const c = customer(o.customerId)
                return (
                  <article className={'ticket' + (late ? ' is-late' : '')} key={o.id}>
                    <div className="ticket-top">
                      <Avatar name={c?.name ?? '?'} />
                      <div><b>{c ? fullName(c) : 'Unknown'}</b><span>#{o.number}</span></div>
                    </div>
                    <p className="ticket-items"><Glasses aria-hidden="true" />{o.items.map((i) => i.description).join(', ')}</p>
                    <div className="ticket-meta">
                      <span className={late ? 'late' : ''}><CalendarClock aria-hidden="true" />{late ? 'Overdue ' : ''}{shortDay(o.dueDate)}</span>
                      {balance > 0 && <span><Wallet aria-hidden="true" />{m0(balance)}</span>}
                    </div>
                    {next && <button className="btn small" onClick={() => move(o, next)}>{action}<ArrowRight aria-hidden="true" /></button>}
                  </article>
                )
              })}
              {all.length > shown.length && <Link className="lane-more" to="/orders">+{all.length - shown.length} more <ArrowRight aria-hidden="true" /></Link>}
            </section>
          )
        })}
      </div>

      <div className="grid-1-1">
        <section className="panel">
          <header className="panel-head">
            <div><h2><Stethoscope aria-hidden="true" />Revenue by consultant</h2><p className="panel-sub">Last 90 days</p></div>
          </header>
          {byConsultant.length ? (
            <BarList format={m0} rows={byConsultant.map((r) => ({
              key: r.key, value: r.value, sub: `${r.count} ${r.count === 1 ? 'order' : 'orders'}`,
              label: <span className="who"><Avatar name={r.name} />{r.name}</span>,
            }))} />
          ) : <p className="muted">No orders in the last 90 days.</p>}
        </section>
        <section className="panel">
          <header className="panel-head">
            <div><h2><ShoppingBag aria-hidden="true" />Best sellers</h2><p className="panel-sub">By revenue, last 90 days</p></div>
          </header>
          {topItems.length ? (
            <BarList format={m0} rows={topItems.map(([name, v]) => ({ key: name, label: name, value: v.value, sub: `${v.qty} sold` }))} />
          ) : <p className="muted">No orders in the last 90 days.</p>}
        </section>
      </div>
    </>
  )
}
