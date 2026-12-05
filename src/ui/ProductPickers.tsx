import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, Glasses, Pencil, Sparkles, Trash2, type LucideIcon } from 'lucide-react'
import { Field } from './components'
import { Select } from './Select'
import { money, uid } from '../utils'
import {
  FRAME_COLOURS, FRAME_GENDERS, FRAME_MATERIALS, FRAME_SHAPES, FRAME_SIZES, FRAME_WARRANTIES,
  type FrameSpec, type LensProduct, type OrderItem,
} from '../types'
import { tell } from './feedback'

const opts = (list: string[]) => list.map((v) => ({ value: v, label: v }))
const num = (v: string) => (v.trim() === '' || isNaN(Number(v)) ? 0 : Number(v))
const priceText = (n: number, cur: string) => money(n, cur).replace(/\.00$/, '')

/** Enter inside a picker must not submit the whole order form. */
const noSubmit = (e: KeyboardEvent) => {
  if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') e.preventDefault()
}

/** Spec line for the bill, built the same way as the shop's own sheet: "Model - MEN TR90 Medium ... Frame - 1 YEAR WARRANTY". */
export function frameSpecs(f: FrameSpec) {
  const mid = [f.gender, f.material, f.size, f.shape, f.colour].filter(Boolean).join(' ')
  return [f.model.trim(), mid && `${mid} Frame`, f.warranty].filter(Boolean).join(' - ')
}

const emptyFrame = (): FrameSpec => ({ model: '', gender: '', material: '', size: '', shape: '', colour: '', warranty: '' })

/** Collapsed view of a confirmed frame or lens, with Edit and Remove. */
export function Summary({ item, tag, icon: Icon, cur, onEdit, onRemove }: {
  item: OrderItem; tag: string; icon: LucideIcon; cur: string; onEdit: () => void; onRemove?: () => void
}) {
  const saving = item.mrp && item.mrp > item.price
  return (
    <div className="product-summary">
      <span className="product-icon" aria-hidden="true"><Icon /></span>
      <div className="product-text">
        <b>{item.description} <span className="muted">({tag})</span></b>
        {item.specs && <small>{item.specs}</small>}
        <span className="product-prices">
          <b>{priceText(item.price, cur)}</b>
          {saving ? <s>{priceText(item.mrp!, cur)}</s> : null}
          {item.qty > 1 && <span className="product-qty">× {item.qty} = <b>{priceText(item.price * item.qty, cur)}</b></span>}
        </span>
      </div>
      <div className="product-actions">
        <button type="button" className="btn small" onClick={onEdit}><Pencil aria-hidden="true" />Edit</button>
        {onRemove && <button type="button" className="icon-btn danger" aria-label={`Remove ${tag.toLowerCase()}`} onClick={onRemove}><Trash2 aria-hidden="true" /></button>}
      </div>
    </div>
  )
}

function Shell({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <section className="product-picker" aria-label={title}>
      <h3><Icon aria-hidden="true" />{title}</h3>
      {children}
    </section>
  )
}

/** Frame details, as on the shop's selection sheet. */
export function FramePicker({ startOpen, confirmLabel, inSet, item, title = 'Frame', cur, onSave, onRemove, onCancel }: {
  /** Missing for a frame being added: the picker then starts open. */
  /** Part of an eyewear: one of each, so no quantity. */
  inSet?: boolean
  /** Open as a form straight away (the order wizard), and the confirm button's words. */
  startOpen?: boolean; confirmLabel?: string
  item?: OrderItem; title?: string; cur: string; onSave: (item: OrderItem) => void; onRemove: () => void; onCancel?: () => void
}) {
  const [open, setOpen] = useState(!item || !!startOpen)
  const [f, setF] = useState<FrameSpec>(() => item?.frame ?? emptyFrame())
  const [mrp, setMrp] = useState(() => (item?.mrp ? String(item.mrp) : ''))
  const [price, setPrice] = useState(() => (item ? String(item.price) : ''))
  const [qty, setQty] = useState(() => String(item?.qty ?? 1))
  const [specs, setSpecs] = useState(() => item?.specs ?? '')
  // Start every edit from the saved line, not from an earlier unfinished edit.
  function edit() {
    if (!item) return
    setF(item.frame ?? emptyFrame()); setMrp(item.mrp ? String(item.mrp) : ''); setPrice(String(item.price)); setQty(String(item.qty)); setSpecs(item.specs ?? '')
    setOpen(true)
  }
  const cancel = () => (item && !startOpen ? setOpen(false) : onCancel?.())
  const set = (patch: Partial<FrameSpec>) => setF((x) => { const n = { ...x, ...patch }; setSpecs(frameSpecs(n)); return n })

  function confirm() {
    if (!f.model.trim() && !specs.trim() && !mrp && !price) return void tell('Enter the frame details first.')
    const sell = price.trim() ? num(price) : num(mrp)
    if (num(mrp) > 0 && sell > num(mrp)) return void tell('The selling price cannot be more than the MRP.')
    onSave({ id: item?.id ?? uid(), kind: 'frame', description: f.model.trim() || 'Frame', qty: Math.max(1, Math.round(num(qty)) || 1), price: sell, mrp: num(mrp) || sell, specs: specs.trim(), frame: f })
    setOpen(false)
  }
  function clear() { setF(emptyFrame()); setMrp(''); setPrice(''); setQty('1'); setSpecs('') }

  if (!open && item) return (
    <section className="product-picker is-closed" aria-label={title}>
      <Summary item={item} tag={title} icon={Glasses} cur={cur} onEdit={edit} onRemove={onRemove} />
    </section>
  )

  return (
    <Shell title={item ? title : inSet ? 'Frame' : 'New frame'} icon={Glasses}>
      <div className="form product-form" onKeyDown={noSubmit}>
        <Field label="Brand name and model no." wide><input autoFocus value={f.model} placeholder="e.g. Ray-Ban RB5154" onChange={(e) => set({ model: e.target.value })} /></Field>
        <Field label="Gender"><Select label="Gender" placeholder="Select gender" value={f.gender} options={opts(FRAME_GENDERS)} onChange={(gender) => set({ gender })} /></Field>
        <Field label="Material / type"><Select label="Frame material" placeholder="Select material" value={f.material} options={opts(FRAME_MATERIALS)} onChange={(material) => set({ material })} /></Field>
        <Field label="Size"><Select label="Frame size" placeholder="Select size" value={f.size} options={opts(FRAME_SIZES)} onChange={(size) => set({ size })} /></Field>
        <Field label="Shape"><Select label="Frame shape" placeholder="Select shape" value={f.shape} options={opts(FRAME_SHAPES)} onChange={(shape) => set({ shape })} /></Field>
        <Field label="Colour"><Select label="Frame colour" searchable placeholder="Select colour" value={f.colour} options={opts(FRAME_COLOURS)} onChange={(colour) => set({ colour })} /></Field>
        <Field label="Warranty"><Select label="Warranty" placeholder="Select warranty" value={f.warranty} options={opts(FRAME_WARRANTIES)} onChange={(warranty) => set({ warranty })} /></Field>
        <Field label="MRP"><input type="number" min="0" step="1" inputMode="decimal" value={mrp} onChange={(e) => setMrp(e.target.value)} /></Field>
        <Field label="Selling price"><input type="number" min="0" step="1" inputMode="decimal" value={price} placeholder={mrp || ''} onChange={(e) => setPrice(e.target.value)} /></Field>
        {!inSet && <Field label="Quantity"><input type="number" min="1" step="1" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>}
        <Field label="Frame details (printed on the bill)" wide>
          <textarea rows={2} value={specs} onChange={(e) => setSpecs(e.target.value)} placeholder="Filled in from the choices above; you can change it" />
        </Field>
        <div className="product-buttons wide">
          <button type="button" className="btn" onClick={clear}>Clear</button>
          <button type="button" className="btn" onClick={cancel}>Cancel</button>
          <button type="button" className="btn primary" onClick={confirm}><Check aria-hidden="true" />{confirmLabel ?? 'Confirm frame'}</button>
        </div>
      </div>
    </Shell>
  )
}

/** Lens from the catalogue, narrowed by type, material, coating and index. Every field stays editable after picking. */
export function LensPicker({ startOpen, confirmLabel, inSet, item, title = 'Lens', catalogue, cur, onSave, onRemove, onCancel }: {
  /** Missing for a lens being added: the picker then starts open. */
  /** Part of an eyewear: one of each, so no quantity. */
  inSet?: boolean
  /** Open as a form straight away (the order wizard), and the confirm button's words. */
  startOpen?: boolean; confirmLabel?: string
  item?: OrderItem; title?: string; catalogue: LensProduct[]; cur: string; onSave: (item: OrderItem) => void; onRemove: () => void; onCancel?: () => void
}) {
  const [open, setOpen] = useState(!item || !!startOpen)
  const [filter, setFilter] = useState({ type: '', material: '', coating: '', index: '' })
  const [lensId, setLensId] = useState(item?.lensId ?? '')
  const [name, setName] = useState(item?.description ?? '')
  const [mrp, setMrp] = useState(item?.mrp ? String(item.mrp) : '')
  const [price, setPrice] = useState(item ? String(item.price) : '')
  const [qty, setQty] = useState(String(item?.qty ?? 1))
  const [specs, setSpecs] = useState(item?.specs ?? '')
  function edit() {
    if (!item) return
    setLensId(item.lensId ?? ''); setName(item.description); setMrp(item.mrp ? String(item.mrp) : ''); setPrice(String(item.price)); setQty(String(item.qty)); setSpecs(item.specs ?? '')
    setOpen(true)
  }
  const cancel = () => (item && !startOpen ? setOpen(false) : onCancel?.())

  // Filter choices come from the catalogue itself, so every lens can be reached.
  const choices = useMemo(() => {
    const distinct = (k: keyof LensProduct) => [...new Set(catalogue.map((l) => String(l[k])))]
    return { type: distinct('type'), material: distinct('material'), coating: distinct('coating'), index: distinct('index').sort() }
  }, [catalogue])
  const matches = catalogue.filter((l) => (Object.keys(filter) as (keyof typeof filter)[]).every((k) => !filter[k] || l[k] === filter[k]))

  function pick(id: string) {
    const l = catalogue.find((x) => x.id === id)
    if (!l) return
    setLensId(id); setName(l.name); setMrp(String(l.mrp)); setPrice(String(l.price))
    setSpecs([l.index, l.features].filter(Boolean).join(' | '))
  }
  function confirm() {
    if (!name.trim()) return void tell('Pick a lens from the catalogue, or type its name.')
    const sell = price.trim() ? num(price) : num(mrp)
    if (num(mrp) > 0 && sell > num(mrp)) return void tell('The selling price cannot be more than the MRP.')
    onSave({ id: item?.id ?? uid(), kind: 'lens', description: name.trim(), qty: Math.max(1, Math.round(num(qty)) || 1), price: sell, mrp: num(mrp) || sell, specs: specs.trim(), lensId })
    setOpen(false)
  }
  function clear() { setLensId(''); setName(''); setMrp(''); setPrice(''); setQty('1'); setSpecs('') }

  if (!open && item) return (
    <section className="product-picker is-closed" aria-label={title}>
      <Summary item={item} tag={title} icon={Sparkles} cur={cur} onEdit={edit} onRemove={onRemove} />
    </section>
  )

  const filterField = (k: keyof typeof filter, label: string, all: string) => (
    <Field label={label}>
      <Select<string> label={label} value={filter[k]} placeholder={all}
        options={[{ value: '', label: all }, ...choices[k].map((v) => ({ value: v, label: v, hint: String(catalogue.filter((l) => l[k] === v).length) }))]}
        onChange={(v) => setFilter((x) => ({ ...x, [k]: v }))} />
    </Field>
  )

  return (
    <Shell title={item ? title : inSet ? 'Lens' : 'New lens'} icon={Sparkles}>
      <div className="form product-form" onKeyDown={noSubmit}>
        {filterField('type', 'Lens type', 'All types')}
        {filterField('material', 'Lens material', 'All materials')}
        {filterField('coating', 'Coating', 'All coatings')}
        {filterField('index', 'Index', 'All indexes')}
        <Field label={`Lens from catalogue (${matches.length} ${matches.length === 1 ? 'match' : 'matches'})`} wide>
          <Select<string> label="Lens" searchable placeholder={matches.length ? 'Select a lens' : 'No lenses match these filters'} value={matches.some((l) => l.id === lensId) ? lensId : ''}
            options={matches.map((l) => ({ value: l.id, label: l.name, hint: `MRP ${priceText(l.mrp, cur)}, now ${priceText(l.price, cur)}` }))}
            onChange={pick} />
        </Field>
        <Field label="Lens name" wide><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="MRP"><input type="number" min="0" step="1" inputMode="decimal" value={mrp} onChange={(e) => setMrp(e.target.value)} /></Field>
        <Field label="Selling price"><input type="number" min="0" step="1" inputMode="decimal" value={price} placeholder={mrp || ''} onChange={(e) => setPrice(e.target.value)} /></Field>
        {!inSet && <Field label="Quantity"><input type="number" min="1" step="1" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>}
        <Field label="Lens details (printed on the bill)" wide><textarea rows={2} value={specs} onChange={(e) => setSpecs(e.target.value)} /></Field>
        <div className="product-buttons wide">
          <button type="button" className="btn" onClick={clear}>Clear</button>
          <button type="button" className="btn" onClick={cancel}>Cancel</button>
          <button type="button" className="btn primary" onClick={confirm}><Check aria-hidden="true" />{confirmLabel ?? 'Confirm lens'}</button>
        </div>
      </div>
    </Shell>
  )
}
