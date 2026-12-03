import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, ClipboardCheck, ClipboardList, Eye, FilePen, Glasses, IndianRupee, Pencil, Plus, Save, ShoppingBag, Sparkles, Trash2, UserPlus, Wallet, X } from 'lucide-react'
import { upsert, useStore } from '../store'
import { Field, FormSection, IconButton, KebabMenu, NotFound, RxFields, RxPreview, STATUS_ICONS, statusClass, SubPageHeader } from '../components'
import { Select } from '../Select'
import { ItemEditor } from '../ItemEditor'
import { QuickCustomer } from '../QuickCustomer'
import { emptyPrescription, formatDate, fullName, groupItems, isoDate, money, nextShopNo, totals, uid, withStatus } from '../utils'
import { ORDER_STATUSES, type Data, type Order, type OrderItem, type OrderStatus, type Payment } from '../types'

/** Where the wizard is: the step, and whether the item page is open and at which eyewear step. */
interface Spot { step: number; item: boolean; part: number }

/** The address's query as it is right now (taps can come faster than the page re-renders). */
const liveParams = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '')

const STEPS = [
  { key: 'customer', label: 'Customer' },
  { key: 'rx', label: 'Prescription' },
  { key: 'items', label: 'Items' },
  { key: 'payment', label: 'Payment' },
  { key: 'review', label: 'Review' },
] as const

/** The item page open over the Items step: a new or changed eyewear, or a frame or lens on its own. */
interface Editor { key: string; base: number; mode: 'eyewear' | 'frame' | 'lens'; title: string; set?: string; frame?: OrderItem; lens?: OrderItem; item?: OrderItem }

const nextNumber = (data: Data) => Math.max(1000, ...data.orders.map((o) => o.number)) + 1

const blank = (data: Data, customerId = ''): Order => ({
  id: uid(), number: nextNumber(data),
  customerId, consultantId: '', date: isoDate(), deliveredOn: '',
  items: [], discount: 0, taxRate: 0, shopNo: nextShopNo(data.orders),
  payments: [], status: 'Pending', notes: '',
  prescription: structuredClone(data.customers.find((c) => c.id === customerId)?.prescription ?? emptyPrescription()),
})

/** Worth keeping as a draft once a customer is picked or anything is typed into the items. */
const started = (o: Order) => !!o.customerId || o.items.some((i) => i.description.trim() || i.price) || !!o.notes.trim()

/** /orders/new (optionally ?customer=<id> or ?draft=<id>) and /orders/:id/edit.
 *  A new order is kept as a draft while it is being filled in, so leaving the page never loses it. */
export default function OrderForm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const loc = useLocation()
  const { data, setData } = useStore()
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
  // Which wizard step is showing, and the item page when one is open over the Items step.
  // The step (and the open item page with its eyewear step) live in the address, one history entry each,
  // so the phone's back gesture goes back a step instead of leaving the order.
  const hs = (loc.state ?? {}) as { depth?: number; prev?: Spot }
  const depth = hs.depth ?? 0
  const step = Math.min(Math.max(0, Number(params.get('step')) || 0), STEPS.length - 1)
  const itemOpen = params.get('item') === '1'
  const part = Math.max(0, Number(params.get('part')) || 0)
  const here: Spot = { step, item: itemOpen, part }
  // An order being edited, or a draft reopened, can go to any step: saving checks every step again anyway.
  const [reached, setReached] = useState(() => (id || params.get('draft') ? STEPS.length - 1 : 0))
  const [editor, setEditor] = useState<Editor | null>(null)
  function move(to: Partial<Spot>, replace = false) {
    const t = { ...here, ...to }
    const p = liveParams()
    for (const [k, v] of [['step', t.step], ['item', t.item ? 1 : 0], ['part', t.item ? t.part : 0]] as const) v ? p.set(k, String(v)) : p.delete(k)
    navigate({ search: '?' + p }, { replace, state: replace ? hs : { depth: depth + 1, prev: here } })
  }
  // Back one step: the history entry before this one when it is that step, otherwise swap this entry for it.
  function backTo(to: Partial<Spot>) {
    const t = { ...here, ...to }
    const prev = hs.prev
    if (depth > 0 && prev && prev.step === t.step && prev.item === t.item && (!t.item || prev.part === t.part)) navigate(-1)
    else move(t, true)
  }
  // Leaving the order (saved, draft kept, cancelled): skip the steps' history entries too.
  // When the order page was the first page opened, go back to its first step, then swap that for the orders list.
  const leaving = useRef(false)
  function leave() {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > depth) navigate(-(depth + 1))
    else if (depth > 0) { leaving.current = true; navigate(-depth) }
    else navigate('/orders', { replace: true })
  }
  useEffect(() => { if (leaving.current && depth === 0) { leaving.current = false; navigate('/orders', { replace: true }) } })
  // What was typed in the customer search when "Add new customer" was tapped.
  const [quickAdd, setQuickAdd] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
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
  // Name the draft in the address, so reloading the page reopens it at the same step.
  const draftKnown = !!o && params.get('draft') === o.id
  const named = !existing && !!o && started(o)
  useEffect(() => {
    if (!named || draftKnown || !o) return
    const p = liveParams(); p.set('draft', o.id); p.delete('customer')
    navigate({ search: '?' + p }, { replace: true, state: loc.state })
  }, [named, draftKnown, o, params, navigate, loc.state])

  // A step not yet reached (an old address, or after a reload) falls back to the furthest one reached.
  useEffect(() => { if (step > reached) move({ step: reached, item: false }, true) })
  // The back gesture left the item page: close it. A reload can't restore it: drop it from the address.
  // (Opening it sets the editor a moment before the address changes; that moment is not a back gesture.)
  const opening = useRef(false)
  useEffect(() => {
    if (itemOpen) opening.current = false
    if (!itemOpen && editor && !opening.current) setEditor(null)
    else if (itemOpen && (!editor || STEPS[step].key !== 'items')) move({ item: false }, true)
  })
  // Each step starts at its top.
  useEffect(() => { topRef.current?.scrollIntoView({ block: 'start' }) }, [step, itemOpen, part])

  if (!o) return <><SubPageHeader title={draftId ? 'Draft not found' : 'Order not found'} {...back} /><NotFound what={draftId ? 'draft' : 'order'} {...back} /></>
  const set = (patch: Partial<Order>) => setO((x) => x && { ...x, ...patch })
  const sum = totals(o)
  const mrpTotal = o.items.reduce((t, i) => t + i.qty * Math.max(i.mrp ?? 0, i.price), 0)
  const over = Math.max(0, Math.round((sum.paid - sum.total) * 100) / 100)
  const setPayment = (n: number, patch: Partial<Payment>) => set({ payments: o.payments.map((p, k) => (k === n ? { ...p, ...patch } : p)) })
  // A new payment is dated today and starts at what is still due; both can be changed.
  const addPayment = () => set({ payments: [...o.payments, { id: uid(), date: isoDate(), amount: sum.balance, note: '' }] })
  const groups = groupItems(o.items)
  const eyewear = groups.filter((g) => g.type === 'eyewear')
  const others = o.items.map((item, i) => ({ item, i })).filter((x) => !x.item.kind)
  // A frame or lens on its own is numbered once there is more than one of that kind.
  const singleTitle = (n: number) => {
    const k = o.items[n].kind!
    const same = o.items.map((x, i) => ({ x, i })).filter(({ x }) => x.kind === k && !x.set)
    const label = k === 'frame' ? 'Frame only' : 'Lens only'
    return same.length > 1 ? `${label} ${same.findIndex(({ i }) => i === n) + 1}` : label
  }
  const removeAt = (i: number) => set({ items: o.items.filter((_, n) => n !== i) })

  // Saving the item page: a changed eyewear or single item keeps its place; new ones go after the other frames and lenses.
  function saveItems(lines: OrderItem[]) {
    if (!o || !editor) return
    const keep = (x: OrderItem) => editor.mode === 'eyewear' ? !(editor.set && x.set === editor.set) : x !== editor.item
    const at = o.items.findIndex((x) => !keep(x))
    const rest = o.items.filter(keep)
    let last = -1
    rest.forEach((x, i) => { if (x.kind) last = i })
    const pos = at >= 0 ? at : last + 1
    set({ items: [...rest.slice(0, pos), ...lines, ...rest.slice(pos)] })
    closeEditor()
  }
  const MoneyIcon = cur === 'INR' ? IndianRupee : Wallet

  // The customer's latest order carries their current prescription, so saving it updates the customer too.
  // Editing an older order leaves the customer's current prescription alone.
  const latest = !existing || !data.orders.some((x) => x.customerId === o.customerId && x.id !== o.id
    && (x.date > o.date || (x.date === o.date && x.number > o.number)))

  // What stops the order moving on from a step (beyond the fields the browser checks itself).
  function problem(n: number) {
    if (!o) return ''
    if (STEPS[n].key === 'customer') {
      if (!o.customerId) return 'Choose the customer.'
      if (!(o.shopNo > 0)) return 'Enter the shop order number.'
      if (data.orders.some((x) => x.shopNo === o.shopNo && x.id !== o.id)) return `Order no. ${o.shopNo} is already used.`
      if (o.status === 'Delivered' && !o.deliveredOn) return 'Enter the delivery date.'
    }
    if (STEPS[n].key === 'items') {
      if (o.items.length === 0) return 'Add an eyewear, a frame or a lens before moving on.'
      const half = eyewear.find((g) => !g.frame || !g.lens)
      if (half) return `Eyewear ${half.no} has no ${half.frame ? 'lens' : 'frame'} yet. Edit it, or remove it.`
    }
    return ''
  }
  function goTo(n: number) {
    setReached((r) => Math.max(r, n))
    if (n === step - 1) backTo({ step: n, item: false }); else if (n !== step) move({ step: n, item: false })
  }
  function openEditor(e: Omit<Editor, 'key' | 'base'>) { opening.current = true; setEditor({ ...e, key: uid(), base: depth }); move({ item: true, part: 0 }) }
  // Back through the item page's own history entries to the Items step.
  function closeEditor() {
    const n = editor ? depth - editor.base : 0
    if (n > 0 && editor) navigate(-n); else { setEditor(null); move({ item: false }, true) }
  }
  function next() {
    if (!formRef.current?.reportValidity()) return
    const p = problem(step)
    if (p) return alert(p)
    goTo(step + 1)
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (!o) return
    // Every step is checked again here, since edits can jump straight to Review.
    for (let n = 0; n < STEPS.length; n++) { const p = problem(n); if (p) { goTo(n); return alert(p) } }
    if (STEPS[step].key !== 'review') return next()
    done.current = true
    const rx = structuredClone(o.prescription)
    setData((d) => ({
      ...d,
      // A finished draft takes the next free number now, in case other orders were saved meanwhile.
      orders: upsert(d.orders, existing ? o : { ...o, number: nextNumber(d) }),
      drafts: d.drafts.filter((x) => x.id !== o.id),
      customers: latest ? d.customers.map((c) => (c.id === o.customerId ? { ...c, prescription: rx } : c)) : d.customers,
    }))
    leave()
  }

  function keepDraft() {
    if (!o) return
    done.current = true
    if (started(o)) setData((d) => ({ ...d, drafts: upsert(d.drafts, { ...o, updatedAt: new Date().toISOString() }) }))
    leave()
  }

  function discard() {
    if (!o || !confirm('Discard this draft order?')) return
    done.current = true
    setData((d) => ({ ...d, drafts: d.drafts.filter((x) => x.id !== o.id) }))
    leave()
  }

  const isDraft = !existing && data.drafts.some((x) => x.id === o.id)
  const clash = o.shopNo > 0 ? data.orders.find((x) => x.shopNo === o.shopNo && x.id !== o.id) : undefined

  return (
    <>
      <SubPageHeader title={existing ? `Edit order no. ${o.shopNo}` : `New order no. ${o.shopNo || '–'}`}
        subtitle={existing ? customer(existing.customerId) && fullName(customer(existing.customerId)!)
          : isDraft ? 'Draft saved automatically. Leave any time and finish it later.' : undefined} {...back} onBack={leave}>
        {isDraft && <KebabMenu label="Draft actions" items={[{ label: 'Discard draft', icon: Trash2, danger: true, onSelect: discard }]} />}
        {existing && !editor && STEPS[step].key !== 'review' && (
          <button type="button" className="btn small" onClick={() => goTo(STEPS.length - 1)}><ClipboardCheck aria-hidden="true" />Review and save</button>
        )}
      </SubPageHeader>
      <div ref={topRef} className="wizard-top" />
      <div className="wizard-steps" role="group" aria-label="Order steps">
        <p className="wizard-count">Step {step + 1} of {STEPS.length}<span aria-hidden="true"> · </span><b>{STEPS[step].label}</b></p>
        <ol>
          {STEPS.map((s, i) => (
            <li key={s.key}>
              <button type="button" disabled={i > reached || !!editor} aria-current={i === step ? 'step' : undefined}
                className={i < step ? 'done' : ''} onClick={() => goTo(i)}>
                <span aria-hidden="true">{i < step ? <Check /> : i + 1}</span><em>{s.label}</em>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <form ref={formRef} className="page-form wizard" onSubmit={save} noValidate={false}>
        {STEPS[step].key === 'customer' && (
        <FormSection title="Customer and order" icon={ClipboardList}>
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
          <Field label="Status">
            <Select label="Status" value={o.status} onChange={(status) => setO((x) => x && withStatus(x, status))}
              options={ORDER_STATUSES.map((s) => ({ value: s, label: s, icon: STATUS_ICONS[s], tone: statusClass(s) }))} />
          </Field>
          {/* Only a delivered order has a delivery date: the day it was handed over. */}
          {o.status === 'Delivered' && (
            <Field label="Delivery date *">
              <input type="date" required min={o.date} max={isoDate()} value={o.deliveredOn} onChange={(e) => set({ deliveredOn: e.target.value })} />
            </Field>
          )}
        </FormSection>
        )}
        {STEPS[step].key === 'rx' && (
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
        )}
        {STEPS[step].key === 'items' && (
        <FormSection title="Items" icon={ShoppingBag}>
          {editor ? (
            <div className="wide">
              <ItemEditor key={editor.key} mode={editor.mode} title={editor.title} catalogue={data.lenses} cur={cur}
                frame={editor.frame} lens={editor.lens} item={editor.item} step={part} onStep={(n) => (n === part - 1 ? backTo({ part: n }) : n !== part && move({ part: n }))} onBack={() => backTo({ part: part - 1 })}
                onSave={saveItems} onCancel={closeEditor} />
            </div>
          ) : (
            <div className="item-cards wide">
              {groups.length === 0 && <p className="form-hint">Nothing added yet. Start with an eyewear, or a frame or lens on its own.</p>}
              <ul aria-label="Items on this order">
                {groups.map((g) => {
                  if (g.type === 'eyewear') {
                    const total = (g.frame?.item.price ?? 0) + (g.lens?.item.price ?? 0)
                    const title = `Eyewear ${g.no}`
                    return (
                      <li key={'set-' + g.set} className="item-card">
                        <span className="product-icon" aria-hidden="true"><Glasses /></span>
                        <div className="item-card-text">
                          <b>{title}</b>
                          <small>{g.frame ? g.frame.item.description : <span className="bad">No frame</span>} + {g.lens ? g.lens.item.description : <span className="bad">No lens</span>}</small>
                        </div>
                        <b className="item-card-price">{money(total, cur)}</b>
                        <KebabMenu label={`Actions for ${title}`} items={[
                          { label: 'Edit', icon: Pencil, onSelect: () => openEditor({ mode: 'eyewear', title, set: g.set, frame: g.frame?.item, lens: g.lens?.item }) },
                          { label: 'Remove', icon: Trash2, danger: true, onSelect: () => confirm(`Remove ${title}, with its frame and lens?`) && set({ items: o.items.filter((x) => x.set !== g.set) }) },
                        ]} />
                      </li>
                    )
                  }
                  const it = g.item
                  if (!it.kind) return null
                  const title = singleTitle(g.i)
                  return (
                    <li key={it.id ?? 'i' + g.i} className="item-card">
                      <span className="product-icon" aria-hidden="true">{it.kind === 'frame' ? <Glasses /> : <Sparkles />}</span>
                      <div className="item-card-text"><b>{title}</b><small>{it.description}{it.qty > 1 && ` × ${it.qty}`}</small></div>
                      <b className="item-card-price">{money(it.qty * it.price, cur)}</b>
                      <KebabMenu label={`Actions for ${title}`} items={[
                        { label: 'Edit', icon: Pencil, onSelect: () => openEditor({ mode: it.kind!, title, item: it }) },
                        { label: 'Remove', icon: Trash2, danger: true, onSelect: () => removeAt(g.i) },
                      ]} />
                    </li>
                  )
                })}
              </ul>
              {others.length > 0 && (
                <ul className="legacy-items" aria-label="Earlier items">
                  {others.map(({ item: it, i }) => (
                    <li key={'x' + i}><span>{it.description || 'Item'}{it.qty > 1 && ` × ${it.qty}`}</span><b>{money(it.qty * it.price, cur)}</b>
                      <IconButton icon={X} label={`Remove ${it.description || 'item'}`} onClick={() => removeAt(i)} /></li>
                  ))}
                </ul>
              )}
              <div className="product-add-row">
                <button type="button" className="btn product-add eyewear-add" onClick={() => openEditor({ mode: 'eyewear', title: `Eyewear ${eyewear.length + 1}` })}>
                  <Glasses aria-hidden="true" />Add eyewear <span className="muted">(frame and lens)</span></button>
                <button type="button" className="btn product-add" onClick={() => openEditor({ mode: 'frame', title: 'Frame only' })}><Glasses aria-hidden="true" />Frame only</button>
                <button type="button" className="btn product-add" onClick={() => openEditor({ mode: 'lens', title: 'Lens only' })}><Sparkles aria-hidden="true" />Lens only</button>
              </div>
              {sum.total > 0 && <p className="item-cards-total"><span>Items total</span><b>{money(sum.total, cur)}</b></p>}
            </div>
          )}
        </FormSection>
        )}
        {STEPS[step].key === 'payment' && (
        <FormSection title="Payment and notes" icon={MoneyIcon}>
          <div className="payments wide">
            <h3>Payments <span className="muted">{o.payments.length ? `${o.payments.length} so far` : 'none yet'}</span></h3>
            {o.payments.length > 0 && (
              <ol className="payment-list">
                {o.payments.map((p, n) => (
                  <li key={p.id}>
                    <span className="payment-no" aria-hidden="true">{n + 1}</span>
                    <label><span>Date</span>
                      <input type="date" required value={p.date} min={o.date} max={isoDate()} aria-label={`Payment ${n + 1} date`} onChange={(e) => setPayment(n, { date: e.target.value })} /></label>
                    <label><span>Amount</span>
                      <input type="number" required min="0.01" step="0.01" inputMode="decimal" value={p.amount || ''} aria-label={`Payment ${n + 1} amount`}
                        ref={(el) => el?.setCustomValidity(over > 0 && n === o.payments.length - 1 ? `Payments add up to ${money(over, cur)} more than the total.` : '')}
                        onChange={(e) => setPayment(n, { amount: Number(e.target.value) })} /></label>
                    <label className="payment-note"><span>Note (optional)</span>
                      <input value={p.note} placeholder="Cash, UPI, card…" aria-label={`Payment ${n + 1} note`} onChange={(e) => setPayment(n, { note: e.target.value })} /></label>
                    <IconButton icon={X} label={`Remove payment ${n + 1}`} onClick={() => set({ payments: o.payments.filter((_, k) => k !== n) })} />
                  </li>
                ))}
              </ol>
            )}
            <button type="button" className="btn" onClick={addPayment}><Plus aria-hidden="true" />
              {o.payments.length ? 'Add another payment' : 'Add a payment'}{sum.balance > 0 && <span className="muted">&nbsp;({money(sum.balance, cur)} due)</span>}</button>
            {over > 0 && <p className="field-hint bad">Payments add up to {money(over, cur)} more than the total.</p>}
          </div>
          <div className="summary wide">
            {/* Discounts come from each item's MRP and selling price; older orders may still carry their own discount or tax. */}
            {mrpTotal > sum.subtotal && <span>MRP <b>{money(mrpTotal, cur)}</b></span>}
            {mrpTotal > sum.subtotal && <span className="saving">You save <b>{money(mrpTotal - sum.subtotal, cur)}</b></span>}
            {o.discount > 0 && <span>Discount <b>−{money(o.discount, cur)}</b></span>}
            {o.taxRate > 0 && <span>Tax <b>{money(sum.tax, cur)}</b></span>}
            <span>Total <b>{money(sum.total, cur)}</b></span>
            <span>Paid <b>{money(sum.paid, cur)}</b></span>
            <span>Balance <b>{money(sum.balance, cur)}</b></span>
          </div>
          <Field label="Anything the lab or the customer should know" wide>
            <textarea value={o.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
        </FormSection>
        )}
        {STEPS[step].key === 'review' && (
        <section className="panel review" aria-label="Review">
          <h2><ClipboardCheck aria-hidden="true" />Check and save</h2>
          <dl className="review-list">
            <div><dt>Customer</dt><dd>{customer(o.customerId) ? fullName(customer(o.customerId)!) : '–'}<small>{customer(o.customerId)?.phone}</small></dd>
              <button type="button" className="btn small" onClick={() => goTo(0)}>Change</button></div>
            <div><dt>Order</dt><dd>No. {o.shopNo}, {formatDate(o.date)}<small>{o.status}{o.deliveredOn && `, delivered ${formatDate(o.deliveredOn)}`}{o.consultantId && `, eyes tested by ${fullName(data.consultants.find((c) => c.id === o.consultantId) ?? { salutation: '', name: '–' })}`}</small></dd>
              <button type="button" className="btn small" onClick={() => goTo(0)}>Change</button></div>
            <div className="review-rx"><dt>Prescription</dt><dd><RxPreview rx={o.prescription} /></dd>
              <button type="button" className="btn small" onClick={() => goTo(1)}>Change</button></div>
            <div><dt>Items</dt><dd>
              <ul className="review-items">
                {groups.map((g) => g.type === 'eyewear'
                  ? <li key={g.set}><span>Eyewear {g.no}<small>{g.frame?.item.description} + {g.lens?.item.description}</small></span><b>{money((g.frame?.item.price ?? 0) + (g.lens?.item.price ?? 0), cur)}</b></li>
                  : <li key={g.i}><span>{g.item.kind ? singleTitle(g.i) : 'Item'}<small>{g.item.description}{g.item.qty > 1 && ` × ${g.item.qty}`}</small></span><b>{money(g.item.qty * g.item.price, cur)}</b></li>)}
              </ul></dd>
              <button type="button" className="btn small" onClick={() => goTo(2)}>Change</button></div>
            <div><dt>Payment</dt><dd>{money(sum.paid, cur)} paid of {money(sum.total, cur)}
              <small>{sum.balance > 0 ? `${money(sum.balance, cur)} still due` : 'Paid in full'}{mrpTotal > sum.subtotal && `. Customer saves ${money(mrpTotal - sum.subtotal, cur)} on MRP`}</small></dd>
              <button type="button" className="btn small" onClick={() => goTo(3)}>Change</button></div>
            {o.notes.trim() && <div><dt>Notes</dt><dd className="review-notes">{o.notes}</dd>
              <button type="button" className="btn small" onClick={() => goTo(3)}>Change</button></div>}
          </dl>
        </section>
        )}

        {!editor && (
          <div className="form-actions page-actions">
            {step === 0
              ? existing
                ? <button type="button" className="btn" onClick={leave}>Cancel</button>
                : <button type="button" className="btn" onClick={keepDraft}><FilePen aria-hidden="true" />Save draft</button>
              : <button type="button" className="btn" onClick={() => goTo(step - 1)}><ArrowLeft aria-hidden="true" />Back</button>}
            {STEPS[step].key === 'review'
              ? <button className="btn primary"><Save aria-hidden="true" />Save order</button>
              : <button type="button" className="btn primary" onClick={next}>Next: {STEPS[step + 1].label.toLowerCase()}<ArrowRight aria-hidden="true" /></button>}
          </div>
        )}
      </form>
    </>
  )
}
