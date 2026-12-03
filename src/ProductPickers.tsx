import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, Glasses, Pencil, Plus, Sparkles, Trash2, type LucideIcon } from 'lucide-react'
import { Field } from './components'
import { Select } from './Select'
import { money } from './utils'
import {
  FRAME_COLOURS, FRAME_GENDERS, FRAME_MATERIALS, FRAME_SHAPES, FRAME_SIZES, FRAME_WARRANTIES,
  type FrameSpec, type LensProduct, type OrderItem,
} from './types'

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
function Summary({ item, tag, icon: Icon, cur, onEdit, onRemove }: {
  item: OrderItem; tag: string; icon: LucideIcon; cur: string; onEdit: () => void; onRemove: () => void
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
        </span>
      </div>
      <div className="product-actions">
        <button type="button" className="btn small" onClick={onEdit}><Pencil aria-hidden="true" />Edit</button>
        <button type="button" className="icon-btn danger" aria-label={`Remove ${tag.toLowerCase()}`} onClick={onRemove}><Trash2 aria-hidden="true" /></button>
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
export function FramePicker({ item, cur, onSave, onRemove }: {
  item?: OrderItem; cur: string; onSave: (item: OrderItem) => void; onRemove: () => void
}) {
  const [open, setOpen] = useState(false)
  const [f, setF] = useState<FrameSpec>(() => item?.frame ?? emptyFrame())
  const [mrp, setMrp] = useState(() => (item?.mrp ? String(item.mrp) : ''))
  const [price, setPrice] = useState(() => (item ? String(item.price) : ''))
  const [specs, setSpecs] = useState(() => item?.specs ?? '')
  const set = (patch: Partial<FrameSpec>) => setF((x) => { const n = { ...x, ...patch }; setSpecs(frameSpecs(n)); return n })

  function confirm() {
    if (!f.model.trim() && !specs.trim() && !mrp && !price) return alert('Enter the frame details first.')
    const sell = price.trim() ? num(price) : num(mrp)
    onSave({ kind: 'frame', description: f.model.trim() || 'Frame', qty: item?.qty ?? 1, price: sell, mrp: num(mrp) || sell, specs: specs.trim(), frame: f })
    setOpen(false)
  }
  function clear() { setF(emptyFrame()); setMrp(''); setPrice(''); setSpecs('') }

  if (!open) return (
    <Shell title="Frame" icon={Glasses}>
      {item ? <Summary item={item} tag="Frame" icon={Glasses} cur={cur} onEdit={() => setOpen(true)} onRemove={() => { clear(); onRemove() }} />
        : <button type="button" className="btn product-add" onClick={() => setOpen(true)}><Plus aria-hidden="true" />Add frame</button>}
    </Shell>
  )

  return (
    <Shell title="Frame" icon={Glasses}>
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
        <Field label="Frame details (printed on the bill)" wide>
          <textarea rows={2} value={specs} onChange={(e) => setSpecs(e.target.value)} placeholder="Filled in from the choices above; you can change it" />
        </Field>
        <div className="product-buttons wide">
          <button type="button" className="btn" onClick={clear}>Clear</button>
          {item && <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>}
          <button type="button" className="btn primary" onClick={confirm}><Check aria-hidden="true" />Confirm frame</button>
        </div>
      </div>
    </Shell>
  )
}

/** Lens from the catalogue, narrowed by type, material, coating and index. Every field stays editable after picking. */
export function LensPicker({ item, catalogue, cur, onSave, onRemove }: {
  item?: OrderItem; catalogue: LensProduct[]; cur: string; onSave: (item: OrderItem) => void; onRemove: () => void
}) {
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState({ type: '', material: '', coating: '', index: '' })
  const [lensId, setLensId] = useState(item?.lensId ?? '')
  const [name, setName] = useState(item?.description ?? '')
  const [mrp, setMrp] = useState(item?.mrp ? String(item.mrp) : '')
  const [price, setPrice] = useState(item ? String(item.price) : '')
  const [specs, setSpecs] = useState(item?.specs ?? '')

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
    if (!name.trim()) return alert('Pick a lens from the catalogue, or type its name.')
    const sell = price.trim() ? num(price) : num(mrp)
    onSave({ kind: 'lens', description: name.trim(), qty: item?.qty ?? 1, price: sell, mrp: num(mrp) || sell, specs: specs.trim(), lensId })
    setOpen(false)
  }
  function clear() { setLensId(''); setName(''); setMrp(''); setPrice(''); setSpecs('') }

  if (!open) return (
    <Shell title="Lens" icon={Sparkles}>
      {item ? <Summary item={item} tag="Lens" icon={Sparkles} cur={cur} onEdit={() => setOpen(true)} onRemove={() => { clear(); onRemove() }} />
        : <button type="button" className="btn product-add" onClick={() => setOpen(true)}><Plus aria-hidden="true" />Add lens</button>}
    </Shell>
  )

  const filterField = (k: keyof typeof filter, label: string, all: string) => (
    <Field label={label}>
      <Select<string> label={label} value={filter[k]} placeholder={all}
        options={[{ value: '', label: all }, ...choices[k].map((v) => ({ value: v, label: v, hint: String(catalogue.filter((l) => l[k] === v).length) }))]}
        onChange={(v) => setFilter((x) => ({ ...x, [k]: v }))} />
    </Field>
  )

  return (
    <Shell title="Lens" icon={Sparkles}>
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
        <Field label="Lens details (printed on the bill)" wide><textarea rows={2} value={specs} onChange={(e) => setSpecs(e.target.value)} /></Field>
        <div className="product-buttons wide">
          <button type="button" className="btn" onClick={clear}>Clear</button>
          {item && <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>}
          <button type="button" className="btn primary" onClick={confirm}><Check aria-hidden="true" />Confirm lens</button>
        </div>
      </div>
    </Shell>
  )
}
