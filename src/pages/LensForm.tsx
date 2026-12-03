import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { IndianRupee, Save, Sparkles } from 'lucide-react'
import { upsert, useStore } from '../store'
import { Field, FormSection, NotFound, SubPageHeader, useGoBack } from '../components'
import { uid } from '../utils'
import type { LensProduct } from '../types'

const blank = (): LensProduct => ({ id: uid(), type: '', name: '', material: '', coating: 'None', index: '1.5 INDEX LENS', mrp: 0, price: 0, features: '' })

/** /lenses/new and /lenses/:id/edit */
export default function LensForm() {
  const { id } = useParams()
  const { data, setData } = useStore()
  const goBack = useGoBack('/lenses')
  const existing = id ? data.lenses.find((l) => l.id === id) : undefined
  const [l, setL] = useState<LensProduct | null>(() => (id ? (existing ? { ...existing } : null) : blank()))
  const back = { back: '/lenses', backLabel: 'Back to lens catalogue' }
  if (!l) return <><SubPageHeader title="Lens not found" {...back} /><NotFound what="lens" {...back} /></>
  const set = (patch: Partial<LensProduct>) => setL((x) => x && { ...x, ...patch })
  // Existing values are offered as suggestions so the filters stay tidy.
  const known = (k: 'type' | 'material' | 'coating' | 'index') => [...new Set(data.lenses.map((x) => x[k]))]

  function save(e: FormEvent) {
    e.preventDefault()
    if (!l || !l.name.trim()) return
    const t = (s: string) => s.trim()
    setData((d) => ({ ...d, lenses: upsert(d.lenses, { ...l, name: t(l.name), type: t(l.type), material: t(l.material), coating: t(l.coating) || 'None', index: t(l.index), features: t(l.features) }) }))
    goBack()
  }

  const suggest = (k: 'type' | 'material' | 'coating' | 'index', label: string) => (
    <Field label={label}>
      <input list={'lens-' + k} required value={l[k]} onChange={(e) => set({ [k]: e.target.value })} />
      <datalist id={'lens-' + k}>{known(k).map((v) => <option key={v} value={v} />)}</datalist>
    </Field>
  )

  return (
    <>
      <SubPageHeader title={existing ? 'Edit lens' : 'New lens'} subtitle={existing?.name} {...back} />
      <form className="page-form" onSubmit={save}>
        <FormSection title="Lens" icon={Sparkles}>
          <Field label="Lens name *" wide><input required autoFocus value={l.name} placeholder="e.g. ARC Blue cut Green, NEX UV" onChange={(e) => set({ name: e.target.value })} /></Field>
          {suggest('type', 'Type *')}
          {suggest('material', 'Material *')}
          {suggest('coating', 'Coating *')}
          {suggest('index', 'Index *')}
          <Field label="Features (printed on the bill)" wide><textarea rows={2} value={l.features} onChange={(e) => set({ features: e.target.value })} /></Field>
        </FormSection>
        <FormSection title="Price" icon={IndianRupee}>
          <Field label="MRP *"><input type="number" required min="0" step="1" value={l.mrp || ''} onChange={(e) => set({ mrp: Number(e.target.value) })} /></Field>
          <Field label="Selling price *"><input type="number" required min="0" step="1" value={l.price || ''} onChange={(e) => set({ price: Number(e.target.value) })} /></Field>
        </FormSection>
        <div className="form-actions page-actions">
          <button type="button" className="btn" onClick={goBack}>Cancel</button>
          <button className="btn primary"><Save aria-hidden="true" />Save lens</button>
        </div>
      </form>
    </>
  )
}
