import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Database, Download, RotateCcw, Save, Settings as Cog, Store, Trash2, Upload } from 'lucide-react'
import { isData, normalize, useStore } from '../store'
import { Field, PageHeader } from '../components'
import { seed } from '../seed'
import { isoDate } from '../utils'
import type { Settings as S } from '../types'

export default function Settings() {
  const { data, setData } = useStore()
  const [form, setForm] = useState<S>(data.settings)
  const [message, setMessage] = useState('')
  const set = (patch: Partial<S>) => { setForm((f) => ({ ...f, ...patch })); setMessage('') }

  function save(e: FormEvent) {
    e.preventDefault()
    setData((d) => ({ ...d, settings: form }))
    setMessage('Settings saved.')
  }

  function exportData() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `optical-shop-backup-${isoDate()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function importData(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      const raw: unknown = JSON.parse(await file.text())
      if (!isData(raw)) throw new Error('wrong shape')
      const parsed = normalize(raw)
      if (confirm('Replace all current data with this backup?')) {
        setData(() => parsed)
        setForm(parsed.settings)
        setMessage('Backup restored.')
      }
    } catch {
      setMessage('That file is not a valid backup.')
    }
    input.value = ''
  }

  function replaceAll(next: ReturnType<typeof seed>, question: string, done: string) {
    if (!confirm(question)) return
    setData(() => next)
    setForm(next.settings)
    setMessage(done)
  }

  return (
    <>
      <PageHeader title="Settings" icon={Cog} subtitle="Shop details printed on invoices, and your data backups" />
      {message && <p className="notice" role="status">{message}</p>}
      <section className="panel">
        <h2><Store aria-hidden="true" />Shop details</h2>
        <form className="form" onSubmit={save}>
          <Field label="Shop name *"><input required value={form.shopName} onChange={(e) => set({ shopName: e.target.value })} /></Field>
          <Field label="Phone"><input value={form.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
          <Field label="Email"><input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} /></Field>
          <Field label="GSTIN"><input value={form.gstin} onChange={(e) => set({ gstin: e.target.value })} /></Field>
          <Field label="Address" wide><input value={form.address} onChange={(e) => set({ address: e.target.value })} /></Field>
          <Field label="Currency">
            <select value={form.currency} onChange={(e) => set({ currency: e.target.value })}>
              {['INR', 'USD', 'EUR', 'GBP', 'AED'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Default tax %"><input type="number" min="0" max="100" step="0.01" value={form.taxRate} onChange={(e) => set({ taxRate: Number(e.target.value) })} /></Field>
          <Field label="Default delivery (days)"><input type="number" min="0" step="1" value={form.deliveryDays} onChange={(e) => set({ deliveryDays: Number(e.target.value) })} /></Field>
          <div className="form-actions"><button className="btn primary"><Save aria-hidden="true" />Save settings</button></div>
        </form>
      </section>
      <section className="panel">
        <h2><Database aria-hidden="true" />Data</h2>
        <p className="muted">Data is stored in this browser only. Export a backup regularly.</p>
        <div className="actions">
          <button className="btn" onClick={exportData}><Download aria-hidden="true" />Export backup</button>
          <label className="btn"><Upload aria-hidden="true" />Import backup<input type="file" accept="application/json" hidden onChange={importData} /></label>
          <button className="btn" onClick={() => replaceAll(seed(), 'Replace all data with sample data?', 'Sample data loaded.')}><RotateCcw aria-hidden="true" />Load sample data</button>
          <button className="btn danger" onClick={() => replaceAll(
            { customers: [], consultants: [], orders: [], settings: data.settings },
            'Delete all customers, orders and consultants?', 'All records deleted.')}><Trash2 aria-hidden="true" />Delete all records</button>
        </div>
      </section>
    </>
  )
}
