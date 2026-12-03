import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ClipboardList, Eye, FilePen, IndianRupee, NotebookPen, Plus, Save, ShoppingBag, Trash2, Wallet, X } from 'lucide-react'
import { upsert, useStore } from '../store'
import { Field, FormSection, IconButton, KebabMenu, NotFound, RxFields, SubPageHeader, useGoBack } from '../components'
import { emptyPrescription, fullName, isoDate, money, totals, uid } from '../utils'
import { ORDER_STATUSES, type Data, type Order, type OrderItem, type OrderStatus } from '../types'

const nextNumber = (data: Data) => Math.max(1000, ...data.orders.map((o) => o.number)) + 1

const blank = (data: Data, customerId = ''): Order => ({
  id: uid(), number: nextNumber(data),
  customerId, consultantId: '', date: isoDate(), dueDate: isoDate(data.settings.deliveryDays),
  items: [{ description: '', qty: 1, price: 0 }], discount: 0, taxRate: data.settings.taxRate,
  advance: 0, status: 'Pending', notes: '',
  prescription: structuredClone(data.customers.find((c) => c.id === customerId)?.prescription ?? emptyPrescription()),
})

/** Worth keeping as a draft once a customer is picked or anything is typed into the items. */
const started = (o: Order) => !!o.customerId || o.items.some((i) => i.description.trim() || i.price) || !!o.notes.trim()

/** /orders/new (optionally ?customer=<id> or ?draft=<id>) and /orders/:id/edit.
 *  A new order is kept as a draft while it is being filled in, so leaving the page never loses it. */
export default function OrderForm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { data, setData } = useStore()
  const goBack = useGoBack('/orders')
  const existing = id ? data.orders.find((o) => o.id === id) : undefined
  const draftId = params.get('draft')
  const [o, setO] = useState<Order | null>(() => {
    if (id) return existing ? structuredClone(existing) : null
    if (draftId) {
      const d = data.drafts.find((x) => x.id === draftId)
      if (!d) return null
      const { updatedAt: _, ...order } = structuredClone(d)
      return { ...order, number: nextNumber(data) }
    }
    const pre = params.get('customer') ?? ''
    return blank(data, data.customers.some((c) => c.id === pre) ? pre : '')
  })
  const back = { back: '/orders', backLabel: 'Back to orders' }
  const cur = data.settings.currency
  const customer = (cid: string) => data.customers.find((c) => c.id === cid)

  // Keep a new order as a draft while it is being filled in.
  const done = useRef(false)
  useEffect(() => {
    if (existing || !o || !started(o)) return
    const t = window.setTimeout(() => {
      if (done.current) return
      setData((d) => ({ ...d, drafts: upsert(d.drafts, { ...o, updatedAt: new Date().toISOString() }) }))
    }, 400)
    return () => window.clearTimeout(t)
  }, [o, existing, setData])

  if (!o) return <><SubPageHeader title={draftId ? 'Draft not found' : 'Order not found'} {...back} /><NotFound what={draftId ? 'draft' : 'order'} {...back} /></>
  const set = (patch: Partial<Order>) => setO((x) => x && { ...x, ...patch })
  const setItem = (i: number, patch: Partial<OrderItem>) => set({ items: o.items.map((it, n) => (n === i ? { ...it, ...patch } : it)) })
  const sum = totals(o)
  const MoneyIcon = cur === 'INR' ? IndianRupee : Wallet

  // The customer's latest order carries their current prescription, so saving it updates the customer too.
  // Editing an older order leaves the customer's current prescription alone.
  const latest = !existing || !data.orders.some((x) => x.customerId === o.customerId && x.id !== o.id
    && (x.date > o.date || (x.date === o.date && x.number > o.number)))

  function save(e: FormEvent) {
    e.preventDefault()
    if (!o) return
    done.current = true
    const rx = structuredClone(o.prescription)
    setData((d) => ({
      ...d,
      // A finished draft takes the next free number now, in case other orders were saved meanwhile.
      orders: upsert(d.orders, existing ? o : { ...o, number: nextNumber(d) }),
      drafts: d.drafts.filter((x) => x.id !== o.id),
      customers: latest ? d.customers.map((c) => (c.id === o.customerId ? { ...c, prescription: rx } : c)) : d.customers,
    }))
    goBack()
  }

  function keepDraft() {
    if (!o) return
    done.current = true
    if (started(o)) setData((d) => ({ ...d, drafts: upsert(d.drafts, { ...o, updatedAt: new Date().toISOString() }) }))
    goBack()
  }

  function discard() {
    if (!o || !confirm('Discard this draft order?')) return
    done.current = true
    setData((d) => ({ ...d, drafts: d.drafts.filter((x) => x.id !== o.id) }))
    goBack()
  }

  const isDraft = !existing && data.drafts.some((x) => x.id === o.id)

  return (
    <>
      <SubPageHeader title={existing ? `Edit order #${o.number}` : `New order #${o.number}`}
        subtitle={existing ? customer(existing.customerId) && fullName(customer(existing.customerId)!)
          : isDraft ? 'Draft saved automatically. Leave any time and finish it later.' : undefined} {...back}>
        {isDraft && <KebabMenu label="Draft actions" items={[{ label: 'Discard draft', icon: Trash2, danger: true, onSelect: discard }]} />}
      </SubPageHeader>
      <form className="page-form" onSubmit={save}>
        <FormSection title="Order" icon={ClipboardList}>
          {data.customers.length === 0 && (
            <p className="notice wide">There are no customers yet. <Link to="/customers/new">Add a customer</Link> first.</p>
          )}
          <Field label="Customer *">
            <select required value={o.customerId} onChange={(e) =>
              set({ customerId: e.target.value, prescription: structuredClone(customer(e.target.value)?.prescription ?? emptyPrescription()) })}>
              <option value="">Select customer</option>
              {data.customers.map((c) => <option key={c.id} value={c.id}>{fullName(c)}, {c.phone}</option>)}
            </select>
          </Field>
          <Field label="Consultant">
            <select value={o.consultantId} onChange={(e) => set({ consultantId: e.target.value })}>
              <option value="">None</option>
              {data.consultants.filter((c) => c.active || c.id === o.consultantId).map((c) => <option key={c.id} value={c.id}>{fullName(c)} ({c.role})</option>)}
            </select>
          </Field>
          <Field label="Order date"><input type="date" required value={o.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label="Delivery date"><input type="date" required min={o.date} value={o.dueDate} onChange={(e) => set({ dueDate: e.target.value })} /></Field>
          <Field label="Status">
            <select value={o.status} onChange={(e) => set({ status: e.target.value as OrderStatus })}>
              {ORDER_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
        </FormSection>

        <FormSection title="Prescription" icon={Eye}>
          {o.customerId && (
            <p className="form-hint wide">
              {latest
                ? "Copied from the customer's record. Changes here also update the customer's prescription."
                : "This is an older order, so changes here don't change the customer's current prescription."}
            </p>
          )}
          <RxFields value={o.prescription} onChange={(prescription) => set({ prescription })} />
        </FormSection>

        <FormSection title="Items" icon={ShoppingBag}>
          <div className="items wide">
            <b>Frame / lens / accessory</b><b>Qty</b><b>Unit price</b><span />
            {o.items.map((it, i) => [
              <input key={'d' + i} required aria-label={`Item ${i + 1} description`} value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} />,
              <input key={'q' + i} required type="number" min="1" step="1" aria-label={`Item ${i + 1} quantity`} value={it.qty || ''} onChange={(e) => setItem(i, { qty: Number(e.target.value) })} />,
              <input key={'p' + i} type="number" min="0" step="0.01" aria-label={`Item ${i + 1} unit price`} value={it.price || ''} onChange={(e) => setItem(i, { price: Number(e.target.value) })} />,
              <IconButton key={'x' + i} icon={X} label={`Remove item ${i + 1}`} disabled={o.items.length === 1}
                onClick={() => set({ items: o.items.filter((_, n) => n !== i) })} />,
            ])}
          </div>
          <div className="wide">
            <button type="button" className="btn" onClick={() => set({ items: [...o.items, { description: '', qty: 1, price: 0 }] })}><Plus aria-hidden="true" />Add item</button>
          </div>
        </FormSection>

        <FormSection title="Payment" icon={MoneyIcon}>
          <Field label="Discount"><input type="number" min="0" max={sum.subtotal} step="0.01" value={o.discount || ''} onChange={(e) => set({ discount: Number(e.target.value) })} /></Field>
          <Field label="Tax %"><input type="number" min="0" max="100" step="0.01" value={o.taxRate} onChange={(e) => set({ taxRate: Number(e.target.value) })} /></Field>
          <Field label="Amount paid"><input type="number" min="0" max={sum.total} step="0.01" value={o.advance || ''} onChange={(e) => set({ advance: Number(e.target.value) })} /></Field>
          <div className="summary wide">
            <span>Subtotal <b>{money(sum.subtotal, cur)}</b></span>
            <span>Tax <b>{money(sum.tax, cur)}</b></span>
            <span>Total <b>{money(sum.total, cur)}</b></span>
            <span>Balance <b>{money(sum.balance, cur)}</b></span>
          </div>
        </FormSection>

        <FormSection title="Notes" icon={NotebookPen}>
          <Field label="Anything the lab or the customer should know" wide>
            <textarea value={o.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
        </FormSection>

        <div className="form-actions page-actions">
          {existing
            ? <button type="button" className="btn" onClick={goBack}>Cancel</button>
            : <button type="button" className="btn" onClick={keepDraft}><FilePen aria-hidden="true" />Save draft</button>}
          <button className="btn primary"><Save aria-hidden="true" />Save order</button>
        </div>
      </form>
    </>
  )
}
