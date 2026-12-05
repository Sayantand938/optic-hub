import { Fragment, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, Copy, Glasses, MessageCircle, MessageSquareText, Pencil, Printer, Share2 } from 'lucide-react'
import { useStore } from '../store'
import { AxisDial, Chips, NotFound, powerClass, SubPageHeader, ExternalLink } from '../components'
import { formatDate, fullName, groupItems, money, nearSph, pdTotal, totals } from '../../utils'
import type { Customer, Eye, Order, OrderItem, Settings } from '../../types'
import { api } from '../../api'
import { tell } from '../feedback'

const { canShare, canText, copyText, printPage, shareText } = api.system

type Format = 'a4' | 'a5' | 'receipt'
const PAGE_RULES: Record<Format, string> = {
  a4: '@page { size: A4; margin: 12mm; }',
  a5: '@page { size: A5; margin: 8mm; }',
  receipt: '@page { size: 80mm auto; margin: 3mm; }',
}

/** Phone number as WhatsApp and SMS links want it: digits only, with the country code for 10-digit Indian numbers. */
function dialable(phone: string, currency: string) {
  const d = phone.replace(/\D/g, '').replace(/^0+/, '')
  return d.length === 10 && currency === 'INR' ? '91' + d : d
}

const eyeLine = (label: string, e: Eye) => {
  if (!e.sph && !e.cyl && !e.axis && !e.add) return ''
  const parts = [e.sph || '0.00', e.cyl && `${e.cyl} x ${e.axis || 0}`, e.add && `ADD ${e.add}`].filter(Boolean)
  return `${label}: ${parts.join(', ')}`
}

/** What the customer saved against MRP on frames and lenses. */
const savings = (o: Order) => o.items.reduce((s, i) => s + (i.mrp && i.mrp > i.price ? (i.mrp - i.price) * i.qty : 0), 0)

/** Plain-text invoice for WhatsApp, SMS and the share sheet. */
function invoiceText(s: Settings, o: Order, c: Customer | undefined) {
  const t = totals(o)
  const m = (n: number) => money(n, s.currency)
  const rx = [eyeLine('Right', o.prescription.right), eyeLine('Left', o.prescription.left)].filter(Boolean)
  return [
    `*${s.shopName}${s.branch ? `, ${s.branch}` : ''}*`,
    `Order no. ${o.shopNo}, invoice #${o.number}, ${formatDate(o.date)}`,
    '',
    c ? `Dear ${fullName(c)},` : '',
    'Thank you for your order.',
    '',
    ...groupItems(o.items).flatMap((g) => {
      const line = (i: OrderItem, pad = '') => [
        `${pad}${i.kind === 'frame' ? 'Frame: ' : i.kind === 'lens' ? 'Lens: ' : ''}${i.description} x${i.qty}: ${m(i.qty * i.price)}${i.mrp && i.mrp > i.price ? ` (MRP ${m(i.qty * i.mrp)})` : ''}`,
        ...(i.specs ? [`${pad}  ${i.specs}`] : []),
      ]
      if (g.type === 'single') return line(g.item)
      const parts = [g.frame, g.lens].filter((p) => p !== undefined)
      return [`Eyewear ${g.no}: ${m(parts.reduce((t, p) => t + p.item.qty * p.item.price, 0))}`, ...parts.flatMap((p) => line(p.item, '  '))]
    }),
    o.discount ? `Discount: -${m(o.discount)}` : '',
    t.tax ? `Tax (${o.taxRate}%): ${m(t.tax)}` : '',
    `*Total: ${m(t.total)}*`,
    savings(o) + o.discount > 0 ? `You saved ${m(savings(o) + o.discount)}` : '',
    ...o.payments.map((p) => `Paid ${formatDate(p.date)}${p.note ? ` (${p.note})` : ''}: ${m(p.amount)}`),
    o.payments.length > 1 ? `Total paid: ${m(t.paid)}` : '',
    t.balance > 0 ? `*Balance due: ${m(t.balance)}*` : 'Fully paid',
    '',
    o.status === 'Cancelled' ? 'This order is cancelled.' : o.deliveredOn ? `Delivered on ${formatDate(o.deliveredOn)}` : `Status: ${o.status}`,
    ...(rx.length ? ['', 'Prescription', ...rx] : []),
    o.prescription.medicine.trim() ? `Medicine: ${o.prescription.medicine.trim()}` : '',
    '',
    [s.phone, s.altPhone].filter(Boolean).length ? `Questions? Call ${[s.phone, s.altPhone].filter(Boolean).join(' / ')}` : '',
    s.address,
  ].filter((line, i, all) => line !== '' || (all[i - 1] !== '' && i > 0)).join('\n').trim()
}

/** /orders/:id/invoice — the invoice as a printable document (A4, A5 or 80 mm receipt), with ways to send it. */
export default function Invoice() {
  const { id } = useParams()
  const { data: { settings, customers, consultants, orders } } = useStore()
  const [format, setFormat] = useState<Format>(() => (['a5', 'receipt'].find((f) => f === api.prefs.get('print', 'a4')) as Format | undefined) ?? 'a4')
  const [copied, setCopied] = useState(false)
  const order = orders.find((o) => o.id === id)

  // The paper size has to be a page-level rule, so it is swapped in while this page is open.
  useEffect(() => {
    api.prefs.set('print', format)
    const style = document.createElement('style')
    style.textContent = `@media print { ${PAGE_RULES[format]} }`
    document.head.append(style)
    return () => style.remove()
  }, [format])

  const back = { back: '/orders', backLabel: 'Back to orders' }
  if (!order) return <><SubPageHeader title="Invoice not found" {...back} /><NotFound what="order" {...back} /></>
  const customer = customers.find((c) => c.id === order.customerId)
  const consultant = consultants.find((c) => c.id === order.consultantId)
  const t = totals(order)
  const m = (n: number) => money(n, settings.currency)
  const rx = order.prescription
  const paid = Math.min(t.paid, t.total)
  const saved = savings(order) + order.discount
  const text = invoiceText(settings, order, customer)
  const phone = customer ? dialable(customer.phone, settings.currency) : ''
  const shopPhones = [settings.phone, settings.altPhone].filter(Boolean).join(' / ')

  async function copy() {
    try {
      await copyText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch { void tell('Could not copy. Select the text and copy it instead.') }
  }

  return (
    <>
      <SubPageHeader title={`Invoice #${order.number}`} subtitle={[`Order no. ${order.shopNo}`, customer && fullName(customer)].filter(Boolean).join(', ')} {...back}>
        <Link className="btn" to={`/orders/${order.id}/edit`}><Pencil aria-hidden="true" />Edit order</Link>
      </SubPageHeader>

      <section className="panel share-bar no-print" aria-labelledby="share-title">
        <h2 id="share-title">Send or print</h2>
        <div className="share-actions">
          <ExternalLink className="btn share-wa" href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`}>
            <MessageCircle aria-hidden="true" />WhatsApp
          </ExternalLink>
          {canText() && (
            <ExternalLink className="btn" href={`sms:${phone ? '+' + phone : ''}?body=${encodeURIComponent(text)}`}>
              <MessageSquareText aria-hidden="true" />Message
            </ExternalLink>
          )}
          {canShare() && (
            <button type="button" className="btn" onClick={() => void shareText(`Invoice #${order.number}`, text)}>
              <Share2 aria-hidden="true" />Share
            </button>
          )}
          <button type="button" className="btn" onClick={copy}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? 'Copied' : 'Copy text'}
          </button>
          <button type="button" className="btn primary" onClick={() => void printPage()}><Printer aria-hidden="true" />Print</button>
        </div>
        <div className="share-format">
          <span className="muted">Paper</span>
          <Chips label="Paper size" value={format} onChange={setFormat} options={[
            { value: 'a4', label: 'A4' }, { value: 'a5', label: 'A5' }, { value: 'receipt', label: 'Receipt (80 mm)' },
          ]} />
        </div>
        <p className="share-hint">{customer?.phone ? `WhatsApp and Message open with ${fullName(customer)}'s number (${customer.phone}) and the bill filled in.` : 'This customer has no phone number, so you will pick the contact.'} To send a PDF, print and choose Save as PDF.</p>
      </section>

      <article className={'invoice panel ' + format} aria-label={`Invoice ${order.number}`}>
        <header className="inv-head">
          <div className="inv-shop">
            <h3><Glasses aria-hidden="true" />{settings.shopName}</h3>
            {settings.branch && <p className="inv-branch">{settings.branch} branch</p>}
            {settings.address && <p>{settings.address}</p>}
            {shopPhones && <p>Phone {shopPhones}</p>}
            {settings.email && <p>{settings.email}</p>}
            {settings.gstin && <p>GSTIN {settings.gstin}</p>}
          </div>
          <div className="inv-meta">
            <h2>{settings.gstin ? 'Tax invoice' : 'Invoice'}</h2>
            <dl>
              <div><dt>Order no.</dt><dd>{order.shopNo}</dd></div>
              <div><dt>Invoice no.</dt><dd>#{order.number}</dd></div>
              <div><dt>Date</dt><dd>{formatDate(order.date)}</dd></div>
              {order.deliveredOn && <div><dt>Delivered</dt><dd>{formatDate(order.deliveredOn)}</dd></div>}
            </dl>
          </div>
        </header>

        <div className="inv-parties">
          <div>
            <span className="inv-label">Billed to</span>
            {customer ? <>
              <b>{fullName(customer)}</b>
              <span>{[customer.phone, customer.altPhone].filter(Boolean).join(' / ')}</span>
              {customer.email && <span>{customer.email}</span>}
              {customer.city && <span>{customer.city}</span>}
            </> : <b>Customer removed</b>}
          </div>
          {consultant && (
            <div>
              <span className="inv-label">Eyes tested by</span>
              <b>{fullName(consultant)}</b>
              <span>{consultant.role}</span>
            </div>
          )}
        </div>

        <table className="rx-table">
          <caption>Prescription</caption>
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
          <p className="inv-note">PD {rx.pdRight && rx.pdLeft ? `R ${rx.pdRight} / L ${rx.pdLeft}, total ${pdTotal(rx.pdRight, rx.pdLeft)}` : rx.pd} mm</p>
        )}
        {rx.medicine.trim() && <div className="invoice-med"><b>Prescribed medicine</b><p>{rx.medicine}</p></div>}

        <table className="inv-items">
          <thead><tr><th className="inv-n">#</th><th>Item</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {groupItems(order.items).map((g, n) => {
              const row = (i: OrderItem, key: string, no: string, part?: boolean) => (
                <tr key={key} className={part ? 'inv-part' : undefined}>
                  <td className="inv-n">{no}</td>
                  <td>
                    <span className="inv-item">{i.description}{i.kind && <span className="muted"> ({i.kind === 'frame' ? 'Frame' : 'Lens'})</span>}</span>
                    {i.specs && <small className="inv-spec">{i.specs}</small>}
                  </td>
                  <td className="num">{i.qty}</td>
                  <td className="num">{i.mrp && i.mrp > i.price && <s className="inv-mrp">{m(i.mrp)}</s>}{m(i.price)}</td>
                  <td className="num">{m(i.qty * i.price)}</td>
                </tr>
              )
              if (g.type === 'single') return row(g.item, 'i' + g.i, String(n + 1))
              const parts = [g.frame, g.lens].filter((p) => p !== undefined)
              return [
                <tr key={'set' + g.set} className="inv-set">
                  <td className="inv-n">{n + 1}</td>
                  <td colSpan={3}><b>Eyewear {g.no}</b> <span className="muted">(frame and lens)</span></td>
                  <td className="num"><b>{m(parts.reduce((t, p) => t + p.item.qty * p.item.price, 0))}</b></td>
                </tr>,
                ...parts.map((p, k) => row(p.item, 'i' + p.i, `${n + 1}${'ab'[k]}`, true)),
              ]
            })}
          </tbody>
        </table>

        {/* Totals and the signature print together, never split across pages. */}
        <div className="inv-end">
        <div className="inv-bottom">
          <p className={'inv-stamp ' + (order.status === 'Cancelled' ? 'void' : t.balance > 0 ? 'due' : 'paid')}>
            {order.status === 'Cancelled' ? 'Cancelled' : t.balance > 0 ? `Balance due ${m(t.balance)}` : 'Paid in full'}
          </p>
          <div className="totals">
            {(order.discount > 0 || order.taxRate > 0) && <><span>Subtotal</span><span>{m(t.subtotal)}</span></>}
            {order.discount > 0 && <><span>Discount</span><span>−{m(order.discount)}</span></>}
            {settings.gstin && order.taxRate > 0 ? <>
              <span>CGST ({order.taxRate / 2}%)</span><span>{m(t.tax / 2)}</span>
              <span>SGST ({order.taxRate / 2}%)</span><span>{m(t.tax / 2)}</span>
            </> : order.taxRate > 0 && <><span>Tax ({order.taxRate}%)</span><span>{m(t.tax)}</span></>}
            <b>Total</b><b>{m(t.total)}</b>
            {saved > 0 && <><span className="inv-saved">You saved</span><span className="inv-saved">{m(saved)}</span></>}
            {order.payments.length === 0 ? <><span>Paid</span><span>{m(0)}</span></> : order.payments.map((p) => (
              <Fragment key={p.id}><span className="inv-pay">Paid {formatDate(p.date)}{p.note && ` (${p.note})`}</span><span className="inv-pay">{m(p.amount)}</span></Fragment>
            ))}
            {order.payments.length > 1 && <><span>Total paid</span><span>{m(paid)}</span></>}
            <b>Balance</b><b>{m(t.balance)}</b>
          </div>
        </div>

        <footer className="inv-foot">
          <p>Thank you for choosing {settings.shopName}.{shopPhones && ` For any questions call ${shopPhones}.`}</p>
          {settings.owner && (
            <div className="signatory"><span>For {settings.shopName}</span><b>{settings.owner}</b><small>Authorised signatory</small></div>
          )}
        </footer>
        </div>
      </article>
    </>
  )
}
