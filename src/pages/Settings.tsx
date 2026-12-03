import { useState, type FormEvent } from 'react'
import { Check, Database, Palette, ReceiptText, Download, RotateCcw, Save, Settings as Cog, Store, Trash2, Upload } from 'lucide-react'
import { useStore } from '../store'
import { api, ApiError, showError } from '../api'
import { Choice, Field, FormSection, PageHeader, PHONE } from '../components'
import { Select } from '../Select'
import { ACCENTS, useTheme } from '../theme'
import { cleanPhone, isoDate } from '../utils'
import type { Settings as S } from '../types'
import { ask, openTextFile, saveTextFile } from '../platform'

export default function Settings() {
  const { data } = useStore()
  const { mode, accent, setMode, setAccent } = useTheme()
  const [form, setForm] = useState<S>(data.settings)
  const [message, setMessage] = useState('')
  const set = (patch: Partial<S>) => { setForm((f) => ({ ...f, ...patch })); setMessage('') }

  function save(e: FormEvent) {
    e.preventDefault()
    api.settings.save(form).then((s) => { setForm(s); setMessage('Shop details saved.') }, showError)
  }

  async function exportData() {
    await saveTextFile(`optical-shop-backup-${isoDate()}.json`, await api.data.export())
  }

  async function importData() {
    const json = await openTextFile()
    if (json === null) return
    try {
      if (await ask('Replace all current data with this backup?')) {
        const restored = await api.data.import(json)
        setForm(restored.settings)
        setMessage('Backup restored.')
      }
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      setMessage(e.message)
    }
  }

  async function replaceAll(run: () => Promise<{ settings: S }>, question: string, done: string) {
    if (!(await ask(question))) return
    const next = await run()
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
          <button className="btn" onClick={importData}><Upload aria-hidden="true" />Import backup</button>
          <button className="btn" onClick={() => replaceAll(api.data.loadSample, 'Replace all data with sample data?', 'Sample data loaded.')}><RotateCcw aria-hidden="true" />Load sample data</button>
          <button className="btn danger" onClick={() => replaceAll(
            api.data.clearRecords,
            'Delete all customers, orders, consultants and staff?', 'All records deleted.')}><Trash2 aria-hidden="true" />Delete all records</button>
        </div>
      </section>
    </>
  )
}
