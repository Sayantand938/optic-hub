import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Glasses, Pencil, Phone, Plus, Printer, ReceiptText, Save, ShoppingBag, Trash2, X } from 'lucide-react'
import { upsert, useStore } from '../store'
import { Avatar, Chips, Empty, Field, IconButton, KebabMenu, Modal, PageHeader, RxFields, Search, STATUS_ICONS, statusClass } from '../components'
import { emptyPrescription, formatDate, fullName, isoDate, money, totals, uid } from '../utils'
import { ORDER_STATUSES, type Data, type Order, type OrderItem, type OrderStatus } from '../types'
import Invoice from './Invoice'

const blank = (data: Data): Order => ({
  id: uid(), number: Math.max(1000, ...data.orders.map((o) => o.number)) + 1,
  customerId: '', consultantId: '', date: isoDate(), dueDate: isoDate(data.settings.deliveryDays),
  items: [{ description: '', qty: 1, price: 0 }], discount: 0, taxRate: data.settings.taxRate,
  advance: 0, status: 'Pending', prescription: emptyPrescription(), notes: '',
})

const PAGE = 24

export default function Orders() {
  const { data, setData } = useStore()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<Order | null>(() => (params.get('new') ? blank(data) : null))
  const [invoice, setInvoice] = useState<Order | null>(null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<OrderStatus | ''>('')
  const [limit, setLimit] = useState(PAGE)
  const today = isoDate()
  const cur = data.settings.currency
  const customer = (id: string) => data.customers.find((c) => c.id === id)

  const q = query.trim().toLowerCase()
  const rows = data.orders
    .filter((o) => !status || o.status === status)
    .filter((o) => `#${o.number} ${customer(o.customerId)?.name} ${customer(o.customerId)?.phone} ${customer(o.customerId)?.altPhone}`.toLowerCase().includes(q))
    .sort((a, b) => b.number - a.number)

  const close = () => { setEditing(null); if (params.has('new')) setParams({}, { replace: true }) }
  const set = (patch: Partial<Order>) => setEditing((e) => e && { ...e, ...patch })
  const setItem = (i: number, patch: Partial<OrderItem>) =>
    set({ items: editing!.items.map((it, n) => (n === i ? { ...it, ...patch } : it)) })

  function save(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    setData((d) => ({ ...d, orders: upsert(d.orders, editing) }))
    close()
  }

  function remove(o: Order) {
    if (confirm(`Delete order #${o.number}?`)) setData((d) => ({ ...d, orders: d.orders.filter((x) => x.id !== o.id) }))
  }

  const sum = editing && totals(editing)

  return (
    <>
      <PageHeader title="Orders" icon={ReceiptText}
        subtitle={`${money(data.orders.reduce((s, o) => s + totals(o).balance, 0), cur)} still to collect across ${data.orders.length} orders`}>
        <button className="btn primary" onClick={() => setEditing(blank(data))}><Plus aria-hidden="true" />New order</button>
      </PageHeader>
      <div className="toolbar">
        <Search placeholder="Search by order number, customer name or phone" value={query} onChange={(v) => { setQuery(v); setLimit(PAGE) }} />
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
            const late = o.dueDate < today && (o.status === 'Pending' || o.status === 'In Lab')
            const Icon = STATUS_ICONS[o.status]
            return (
              <li key={o.id} className={'panel record ' + statusClass(o.status)}>
                <header className="record-head">
                  <div className="record-title"><b className="order-no">#{o.number}</b><small>Ordered {formatDate(o.date)}</small></div>
                  <span className="badge"><Icon aria-hidden="true" />{o.status}</span>
                  <KebabMenu label={`Actions for order ${o.number}`} items={[
                    { label: 'Print invoice', icon: Printer, onSelect: () => setInvoice(o) },
                    { label: 'Edit', icon: Pencil, onSelect: () => setEditing(o) },
                    { label: 'Delete', icon: Trash2, danger: true, onSelect: () => remove(o) },
                  ]} />
                </header>
                <div className="person">
                  <Avatar name={c?.name ?? '?'} />
                  <div><b>{c ? fullName(c) : 'Unknown customer'}</b>{c?.phone && <small><Phone aria-hidden="true" />{c.phone}</small>}</div>
                </div>
                <p className="record-items"><Glasses aria-hidden="true" />{o.items.map((i) => i.description).filter(Boolean).join(', ') || 'No items'}</p>
                <dl className="record-figures">
                  <div><dt>{late ? 'Overdue since' : 'Due'}</dt><dd className={late ? 'late' : ''}>{formatDate(o.dueDate)}</dd></div>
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

      {editing && sum && (
        <Modal title={`Order #${editing.number}`} onClose={close}>
          <form className="form" onSubmit={save}>
            {data.customers.length === 0 && <p className="notice wide">Add a customer first, on the Customers page.</p>}
            <Field label="Customer *">
              <select required value={editing.customerId} onChange={(e) =>
                set({ customerId: e.target.value, prescription: structuredClone(customer(e.target.value)?.prescription ?? emptyPrescription()) })}>
                <option value="">Select customer</option>
                {data.customers.map((c) => <option key={c.id} value={c.id}>{fullName(c)}, {c.phone}</option>)}
              </select>
            </Field>
            <Field label="Consultant">
              <select value={editing.consultantId} onChange={(e) => set({ consultantId: e.target.value })}>
                <option value="">None</option>
                {data.consultants.filter((c) => c.active || c.id === editing.consultantId).map((c) => <option key={c.id} value={c.id}>{fullName(c)} ({c.role})</option>)}
              </select>
            </Field>
            <Field label="Order date"><input type="date" required value={editing.date} onChange={(e) => set({ date: e.target.value })} /></Field>
            <Field label="Delivery date"><input type="date" required min={editing.date} value={editing.dueDate} onChange={(e) => set({ dueDate: e.target.value })} /></Field>
            <RxFields value={editing.prescription} onChange={(prescription) => set({ prescription })} />
            <fieldset className="wide">
              <legend><ShoppingBag aria-hidden="true" />Items</legend>
              <div className="items">
                <b>Frame / lens / accessory</b><b>Qty</b><b>Unit price</b><span />
                {editing.items.map((it, i) => [
                  <input key={'d' + i} required aria-label="Item description" value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} />,
                  <input key={'q' + i} required type="number" min="1" step="1" aria-label="Quantity" value={it.qty || ''} onChange={(e) => setItem(i, { qty: Number(e.target.value) })} />,
                  <input key={'p' + i} type="number" min="0" step="0.01" aria-label="Unit price" value={it.price || ''} onChange={(e) => setItem(i, { price: Number(e.target.value) })} />,
                  <IconButton key={'x' + i} icon={X} label="Remove item" disabled={editing.items.length === 1}
                    onClick={() => set({ items: editing.items.filter((_, n) => n !== i) })} />,
                ])}
              </div>
              <button type="button" className="btn" onClick={() => set({ items: [...editing.items, { description: '', qty: 1, price: 0 }] })}><Plus aria-hidden="true" />Add item</button>
            </fieldset>
            <Field label="Discount"><input type="number" min="0" max={sum.subtotal} step="0.01" value={editing.discount || ''} onChange={(e) => set({ discount: Number(e.target.value) })} /></Field>
            <Field label="Tax %"><input type="number" min="0" max="100" step="0.01" value={editing.taxRate} onChange={(e) => set({ taxRate: Number(e.target.value) })} /></Field>
            <Field label="Amount paid"><input type="number" min="0" max={sum.total} step="0.01" value={editing.advance || ''} onChange={(e) => set({ advance: Number(e.target.value) })} /></Field>
            <Field label="Status">
              <select value={editing.status} onChange={(e) => set({ status: e.target.value as OrderStatus })}>
                {ORDER_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Notes" wide><textarea value={editing.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
            <div className="summary wide">
              <span>Subtotal <b>{money(sum.subtotal, cur)}</b></span>
              <span>Tax <b>{money(sum.tax, cur)}</b></span>
              <span>Total <b>{money(sum.total, cur)}</b></span>
              <span>Balance <b>{money(sum.balance, cur)}</b></span>
            </div>
            <div className="form-actions">
              <button type="button" className="btn" onClick={close}>Cancel</button>
              <button className="btn primary"><Save aria-hidden="true" />Save order</button>
            </div>
          </form>
        </Modal>
      )}
      {invoice && <Invoice order={invoice} onClose={() => setInvoice(null)} />}
    </>
  )
}
