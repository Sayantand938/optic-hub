import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Check, Database, Palette, ReceiptText, Download, RotateCcw, Save, Settings as Cog, Store, Trash2, Upload } from 'lucide-react'
import { isData, normalize, useStore } from '../store'
import { Choice, Field, FormSection, PageHeader, PHONE } from '../components'
import { Select } from '../Select'
import { ACCENTS, useTheme } from '../theme'
import { seed } from '../seed'
import { cleanPhone, isoDate } from '../utils'
import type { Settings as S } from '../types'

export default function Settings() {
  const { data, setData } = useStore()
  const { mode, accent, setMode, setAccent } = useTheme()
  const [form, setForm] = useState<S>(data.settings)
  const [message, setMessage] = useState('')
  const set = (patch: Partial<S>) => { setForm((f) => ({ ...f, ...patch })); setMessage('') }

  function save(e: FormEvent) {
    e.preventDefault()
    setData((d) => ({ ...d, settings: form }))
    setMessage('Shop details saved.')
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
      <form className="page-form settings-form" onSubmit={save}>
        <FormSection title="Shop details" icon={Store}>
          <Field label="Shop name *"><input required value={form.shopName} onChange={(e) => set({ shopName: e.target.value })} /></Field>
          <Field label="Branch name"><input value={form.branch} placeholder="e.g. Indiranagar" onChange={(e) => set({ branch: e.target.value })} /></Field>
          <Field label="Address" wide><textarea rows={2} value={form.address} onChange={(e) => set({ address: e.target.value })} /></Field>
          <Field label="Phone number"><input {...PHONE} value={form.phone} onChange={(e) => set({ phone: cleanPhone(e.target.value) })} /></Field>
          <Field label="Alternative phone number"><input {...PHONE} value={form.altPhone} onChange={(e) => set({ altPhone: cleanPhone(e.target.value) })} /></Field>
          <Field label="GST number (GSTIN)">
            <input value={form.gstin} maxLength={15} autoCapitalize="characters" spellCheck={false} placeholder="15 characters, e.g. 29ABCDE1234F1Z5"
              pattern="[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]" title="15 characters: 2-digit state code, PAN, entity number, Z, check character"
              onChange={(e) => set({ gstin: e.target.value.toUpperCase().replace(/\s/g, '') })} />
          </Field>
          <Field label="Owner name"><input value={form.owner} onChange={(e) => set({ owner: e.target.value })} /></Field>
          <Field label="Email (optional)"><input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} /></Field>
          <p className="form-hint wide">Shown at the top of every invoice. The owner signs as authorised signatory.</p>
        </FormSection>
        <FormSection title="Billing defaults" icon={ReceiptText}>
          <Field label="Currency">
            <Select label="Currency" value={form.currency} onChange={(currency) => set({ currency })} options={[
              { value: 'INR', label: 'INR', hint: 'Indian rupee ₹' }, { value: 'USD', label: 'USD', hint: 'US dollar $' },
              { value: 'EUR', label: 'EUR', hint: 'Euro €' }, { value: 'GBP', label: 'GBP', hint: 'British pound £' },
              { value: 'AED', label: 'AED', hint: 'UAE dirham' },
            ]} />
          </Field>
          <Field label="Default delivery (days)"><input type="number" min="0" step="1" value={form.deliveryDays} onChange={(e) => set({ deliveryDays: Number(e.target.value) })} /></Field>
          <p className="form-hint wide">Used to fill in new orders; each order can still be changed.</p>
        </FormSection>
        <div className="form-actions"><button className="btn primary"><Save aria-hidden="true" />Save shop details</button></div>
      </form>
      <section className="panel">
        <h2><Palette aria-hidden="true" />Appearance</h2>
        <p className="muted">Applies right away, on this device only.</p>
        <div className="form">
          <fieldset className="theme-picker wide">
            <legend>Theme</legend>
            <div>
              {ACCENTS.map((a) => (
                <label key={a.value}>
                  <input type="radio" name="accent" value={a.value} checked={accent === a.value} onChange={() => setAccent(a.value)} />
                  <span className="theme-option">
                    <span className="theme-swatch" aria-hidden="true" style={{ background: mode === 'dark' ? a.dark : a.light }}><Check /></span>
                    {a.label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <Choice label="Mode" name="mode" value={mode === 'dark' ? 'Dark' : 'Light'} options={['Light', 'Dark'] as const}
            onChange={(v) => setMode(v === 'Dark' ? 'dark' : 'light')} />
        </div>
      </section>
      <section className="panel">
        <h2><Database aria-hidden="true" />Data</h2>
        <p className="muted">Data is stored in this browser only. Export a backup regularly.</p>
        <div className="actions">
          <button className="btn" onClick={exportData}><Download aria-hidden="true" />Export backup</button>
          <label className="btn"><Upload aria-hidden="true" />Import backup<input type="file" accept="application/json" hidden onChange={importData} /></label>
          <button className="btn" onClick={() => replaceAll(seed(), 'Replace all data with sample data?', 'Sample data loaded.')}><RotateCcw aria-hidden="true" />Load sample data</button>
          <button className="btn danger" onClick={() => replaceAll(
            { customers: [], consultants: [], staff: [], orders: [], drafts: [], lenses: data.lenses, settings: data.settings },
            'Delete all customers, orders, consultants and staff?', 'All records deleted.')}><Trash2 aria-hidden="true" />Delete all records</button>
        </div>
      </section>
    </>
  )
}
