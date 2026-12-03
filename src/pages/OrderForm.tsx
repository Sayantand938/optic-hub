import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ClipboardList, Eye, FilePen, Glasses, IndianRupee, NotebookPen, Plus, Save, ShoppingBag, Sparkles, Trash2, UserPlus, Wallet, X } from 'lucide-react'
import { upsert, useStore } from '../store'
import { Field, FormSection, IconButton, KebabMenu, NotFound, RxFields, STATUS_ICONS, statusClass, SubPageHeader, useGoBack } from '../components'
import { Select } from '../Select'
import { FramePicker, LensPicker } from '../ProductPickers'
import { QuickCustomer } from '../QuickCustomer'
import { emptyPrescription, fullName, isoDate, money, nextShopNo, totals, uid } from '../utils'
import { ORDER_STATUSES, type Data, type Order, type OrderItem, type OrderStatus } from '../types'

const nextNumber = (data: Data) => Math.max(1000, ...data.orders.map((o) => o.number)) + 1

const blank = (data: Data, customerId = ''): Order => ({
  id: uid(), number: nextNumber(data),
  customerId, consultantId: '', date: isoDate(), dueDate: isoDate(data.settings.deliveryDays),
  items: [], discount: 0, taxRate: 0, shopNo: nextShopNo(data.orders),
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
      // Keep the draft's shop number unless another order took it meanwhile.
      const taken = !order.shopNo || data.orders.some((x) => x.shopNo === order.shopNo)
      return { ...order, number: nextNumber(data), shopNo: taken ? nextShopNo(data.orders) : order.shopNo }
    }
    const pre = params.get('customer') ?? ''
    return blank(data, data.customers.some((c) => c.id === pre) ? pre : '')
  })
  // A frame or lens being added; it joins the order once confirmed.
  const [adding, setAdding] = useState<'frame' | 'lens' | null>(null)
  // What was typed in the customer search when "Add new customer" was tapped.
  const [quickAdd, setQuickAdd] = useState<string | null>(null)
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
  // Frame and lens lines come from the pickers; everything else is a free-text "other item".
  const products = o.items.map((item, i) => ({ item, i })).filter((x) => x.item.kind)
  const others = o.items.map((item, i) => ({ item, i })).filter((x) => !x.item.kind)
  const count = (k: 'frame' | 'lens') => products.filter((x) => x.item.kind === k).length
  // Each frame and lens is numbered within its kind once there is more than one.
  const titleOf = (n: number) => {
    const k = o.items[n].kind!, label = k === 'frame' ? 'Frame' : 'Lens'
    return count(k) > 1 ? `${label} ${products.filter((x) => x.item.kind === k && x.i <= n).length}` : label
  }
  // Frames and lenses stay above the other items, in the order they were added.
  const addProduct = (item: OrderItem) => {
    const at = products.length ? products[products.length - 1].i + 1 : 0
    set({ items: [...o.items.slice(0, at), item, ...o.items.slice(at)] })
    setAdding(null)
  }
  const MoneyIcon = cur === 'INR' ? IndianRupee : Wallet

  // The customer's latest order carries their current prescription, so saving it updates the customer too.
  // Editing an older order leaves the customer's current prescription alone.
  const latest = !existing || !data.orders.some((x) => x.customerId === o.customerId && x.id !== o.id
    && (x.date > o.date || (x.date === o.date && x.number > o.number)))

  function save(e: FormEvent) {
    e.preventDefault()
    if (!o) return
    if (o.items.length === 0) return alert('Add a frame, a lens or another item before saving the order.')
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
  const clash = o.shopNo > 0 ? data.orders.find((x) => x.shopNo === o.shopNo && x.id !== o.id) : undefined

  return (
    <>
      <SubPageHeader title={existing ? `Edit order no. ${o.shopNo}` : `New order no. ${o.shopNo || '–'}`}
        subtitle={existing ? customer(existing.customerId) && fullName(customer(existing.customerId)!)
          : isDraft ? 'Draft saved automatically. Leave any time and finish it later.' : undefined} {...back}>
        {isDraft && <KebabMenu label="Draft actions" items={[{ label: 'Discard draft', icon: Trash2, danger: true, onSelect: discard }]} />}
      </SubPageHeader>
      <form className="page-form" onSubmit={save}>
        <FormSection title="Order" icon={ClipboardList}>
          {data.customers.length === 0 && (
            <p className="notice wide">There are no customers yet. <Link to="/customers/new">Add a customer</Link> first.</p>
          )}
          <Field label="Shop order no. *">
            <input type="number" required min="1" step="1" inputMode="numeric" value={o.shopNo || ''} aria-describedby="shopno-hint"
              ref={(el) => el?.setCustomValidity(clash ? `Order no. ${o.shopNo} is already used by invoice #${clash.number}.` : '')}
              onChange={(e) => set({ shopNo: Math.max(0, Math.floor(Number(e.target.value))) })} />
            <small id="shopno-hint" className={'field-hint' + (clash ? ' bad' : '')}>
              {clash ? `Already used by invoice #${clash.number}. Next free number: ${nextShopNo(data.orders)}.` : `Your shop's own number for tracking. Invoice #${o.number}.`}
            </small>
          </Field>
          <Field label="Customer *">
            <Select label="Customer" required searchable placeholder="Select customer" value={o.customerId}
              options={data.customers.map((c) => ({ value: c.id, label: fullName(c), hint: [c.phone, c.city].filter(Boolean).join(', ') }))}
              onChange={(id) => set({ customerId: id, prescription: structuredClone(customer(id)?.prescription ?? emptyPrescription()) })}
              action={{ icon: UserPlus, label: (q) => (q ? `Add “${q}” as a new customer` : 'Add new customer'), onSelect: setQuickAdd }} />
            {/* A new customer keeps the prescription already entered on this order. */}
            {quickAdd !== null && <QuickCustomer initial={quickAdd} onSaved={(c) => set({ customerId: c.id })} onClose={() => setQuickAdd(null)} />}
          </Field>
          <Field label="Consultant">
            <Select<string> label="Consultant" searchable placeholder="None" value={o.consultantId}
              options={[{ value: '', label: 'None' }, ...data.consultants.filter((c) => c.active || c.id === o.consultantId)
                .map((c) => ({ value: c.id, label: fullName(c), hint: c.role }))]}
              onChange={(consultantId) => set({ consultantId })} />
          </Field>
          <Field label="Order date"><input type="date" required value={o.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label="Delivery date"><input type="date" required min={o.date} value={o.dueDate} onChange={(e) => set({ dueDate: e.target.value })} /></Field>
          <Field label="Status">
            <Select label="Status" value={o.status} onChange={(status) => set({ status })}
              options={ORDER_STATUSES.map((s) => ({ value: s, label: s, icon: STATUS_ICONS[s], tone: statusClass(s) }))} />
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
          <div className="product-pickers wide">
            {products.map(({ item, i }) => {
              const props = { key: item.id ?? `${o.id}-${i}`, item, title: titleOf(i), cur,
                onSave: (it: OrderItem) => set({ items: o.items.map((x, n) => (n === i ? it : x)) }),
                onRemove: () => set({ items: o.items.filter((_, n) => n !== i) }) }
              return item.kind === 'frame' ? <FramePicker {...props} /> : <LensPicker {...props} catalogue={data.lenses} />
            })}
            {adding === 'frame' && <FramePicker key="new-frame" cur={cur} onSave={addProduct} onRemove={() => setAdding(null)} onCancel={() => setAdding(null)} />}
            {adding === 'lens' && <LensPicker key="new-lens" catalogue={data.lenses} cur={cur} onSave={addProduct} onRemove={() => setAdding(null)} onCancel={() => setAdding(null)} />}
            {!adding && (
              <div className="product-add-row">
                <button type="button" className="btn product-add" onClick={() => setAdding('frame')}><Glasses aria-hidden="true" />{count('frame') ? 'Add another frame' : 'Add frame'}</button>
                <button type="button" className="btn product-add" onClick={() => setAdding('lens')}><Sparkles aria-hidden="true" />{count('lens') ? 'Add another lens' : 'Add lens'}</button>
              </div>
            )}
          </div>
          <h3 className="wide other-items-title">Other items <span className="muted">(cases, solutions, accessories)</span></h3>
          {others.length > 0 && (
            <div className="items wide">
              <b>Item</b><b>Qty</b><b>Unit price</b><span />
              {others.map(({ item: it, i }, n) => [
                <input key={'d' + i} required aria-label={`Other item ${n + 1} description`} value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} />,
                <input key={'q' + i} required type="number" min="1" step="1" aria-label={`Other item ${n + 1} quantity`} value={it.qty || ''} onChange={(e) => setItem(i, { qty: Number(e.target.value) })} />,
                <input key={'p' + i} type="number" min="0" step="0.01" aria-label={`Other item ${n + 1} unit price`} value={it.price || ''} onChange={(e) => setItem(i, { price: Number(e.target.value) })} />,
                <IconButton key={'x' + i} icon={X} label={`Remove other item ${n + 1}`} onClick={() => set({ items: o.items.filter((_, k) => k !== i) })} />,
              ])}
            </div>
          )}
          <div className="wide">
            <button type="button" className="btn" onClick={() => set({ items: [...o.items, { description: '', qty: 1, price: 0 }] })}><Plus aria-hidden="true" />Add other item</button>
          </div>
        </FormSection>

        <FormSection title="Payment" icon={MoneyIcon}>
          <Field label="Discount"><input type="number" min="0" max={sum.subtotal} step="0.01" value={o.discount || ''} onChange={(e) => set({ discount: Number(e.target.value) })} /></Field>
          <Field label="Tax %"><input type="number" min="0" max="100" step="0.01" value={o.taxRate} onChange={(e) => set({ taxRate: Number(e.target.value) })} /></Field>
          <Field label="Amount paid"><input type="number" min="0" max={sum.total} step="0.01" value={o.advance || ''} onChange={(e) => set({ advance: Number(e.target.value) })} /></Field>
          <div className="summary wide">
            <span>Subtotal <b>{money(sum.subtotal, cur)}</b></span>
            {o.taxRate > 0 && <span>Tax <b>{money(sum.tax, cur)}</b></span>}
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
