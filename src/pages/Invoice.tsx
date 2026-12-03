import { Link, useParams } from 'react-router-dom'
import { Glasses, Pencil, Printer } from 'lucide-react'
import { useStore } from '../store'
import { AxisDial, NotFound, powerClass, SubPageHeader } from '../components'
import { formatDate, fullName, money, nearSph, pdTotal, totals } from '../utils'

/** /orders/:id/invoice — printable; the app chrome and this page's header are hidden when printing. */
export default function Invoice() {
  const { id } = useParams()
  const { data: { settings, customers, consultants, orders } } = useStore()
  const order = orders.find((o) => o.id === id)
  const back = { back: '/orders', backLabel: 'Back to orders' }
  if (!order) return <><SubPageHeader title="Invoice not found" {...back} /><NotFound what="order" {...back} /></>
  const customer = customers.find((c) => c.id === order.customerId)
  const consultant = consultants.find((c) => c.id === order.consultantId)
  const t = totals(order)
  const m = (n: number) => money(n, settings.currency)
  const rx = order.prescription

  return (
    <>
      <SubPageHeader title={`Invoice #${order.number}`} subtitle={customer && fullName(customer)} {...back}>
        <Link className="btn" to={`/orders/${order.id}/edit`}><Pencil aria-hidden="true" />Edit order</Link>
        <button className="btn primary" onClick={() => window.print()}><Printer aria-hidden="true" />Print</button>
      </SubPageHeader>
      <article className="invoice panel">
        <h3><Glasses aria-hidden="true" />{settings.shopName}{settings.branch && <span className="invoice-branch">{settings.branch} branch</span>}</h3>
        <p>
          {settings.address}
          {(settings.phone || settings.altPhone) && <><br />{[settings.phone, settings.altPhone].filter(Boolean).join(' / ')}</>}
          {settings.email && <><br />{settings.email}</>}
          {settings.gstin && <><br />GSTIN: {settings.gstin}</>}
        </p>
        <p>
          <b>Order #{order.number}</b><br />Ordered {formatDate(order.date)}, delivery {formatDate(order.dueDate)}<br />
          {customer && <>{fullName(customer)}, {customer.phone}{customer.altPhone && ` / ${customer.altPhone}`}</>}{consultant && <><br />Consultant: {fullName(consultant)}, {consultant.role}</>}
        </p>
        <table className="rx-table">
          <thead><tr><th>Eye</th><th><span className="sr-only">Row</span></th><th>SPH</th><th>CYL</th><th>AXIS</th><th>VA</th><th className="dial-cell" /></tr></thead>
          <tbody>
            {([['Right (OD)', rx.right], ['Left (OS)', rx.left]] as const).flatMap(([label, e]) => {
              const hasCl = Object.values(e.cl).some((v) => v.trim())
              const p = (v: string) => <td className={powerClass(v)}>{v || '—'}</td>
              return [
                <tr key={label + 'd'}><th rowSpan={e.add || e.nearVa ? (hasCl ? 3 : 2) : hasCl ? 2 : 1}>{label}</th><td>D</td>{p(e.sph)}{p(e.cyl)}<td>{e.axis || '—'}</td><td>{e.va || '—'}</td><td className="dial-cell"><AxisDial eye={e} /></td></tr>,
                (e.add || e.nearVa) && <tr key={label + 'n'}><td>N</td>{p(nearSph(e))}{p(e.add ? e.cyl : '')}<td>{(e.add && e.axis) || '—'}</td><td>{e.nearVa || '—'}</td><td className="muted">{e.add && `ADD ${e.add}`}</td></tr>,
                hasCl && <tr key={label + 'c'}><td>CL</td>{p(e.cl.sph)}{p(e.cl.cyl)}<td>{e.cl.axis || '—'}</td><td>{e.cl.va || '—'}</td><td /></tr>,
              ]
            })}
          </tbody>
        </table>
        {(rx.pd || rx.pdRight || rx.pdLeft) && (
          <p>PD {rx.pdRight && rx.pdLeft ? `R ${rx.pdRight} / L ${rx.pdLeft}, total ${pdTotal(rx.pdRight, rx.pdLeft)}` : rx.pd} mm</p>
        )}
        {rx.medicine.trim() && <div className="invoice-med"><b>Prescribed medicine</b><p>{rx.medicine}</p></div>}
        <table>
          <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {order.items.map((i, n) => (
              <tr key={n}><td>{i.description}</td><td className="num">{i.qty}</td><td className="num">{m(i.price)}</td><td className="num">{m(i.qty * i.price)}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="totals">
          <span>Subtotal</span><span>{m(t.subtotal)}</span>
          <span>Discount</span><span>{m(order.discount)}</span>
          <span>Tax ({order.taxRate}%)</span><span>{m(t.tax)}</span>
          <b>Total</b><b>{m(t.total)}</b>
          <span>Paid</span><span>{m(order.advance)}</span>
          <b>Balance</b><b>{m(t.balance)}</b>
        </div>
        {order.status === 'Cancelled' && <p><b>This order is cancelled.</b></p>}
        {settings.owner && (
          <div className="signatory"><span>For {settings.shopName}</span><b>{settings.owner}</b><small>Authorised signatory</small></div>
        )}
      </article>
    </>
  )
}
