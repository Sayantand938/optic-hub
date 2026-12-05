import { useEffect, useState, type FormEvent } from 'react'
import { Check, Database, DatabaseBackup, FolderOpen, HardDrive, Palette, ReceiptText, Download, RotateCcw, Save, Settings as Cog, Store, Trash2, Upload } from 'lucide-react'
import { useStore } from '../store'
import { api, ApiError, type DatabaseInfo } from '../../api'
import { Choice, Field, FormSection, PageHeader, PHONE } from '../components'
import { Select } from '../Select'
import { ACCENTS, useTheme } from '../theme'
import { cleanPhone, isoDate } from '../../utils'
import type { Settings as S } from '../../types'
import { ask, showError, toast } from '../feedback'

const { openTextFile, saveTextFile, revealFile } = api.system

const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

export default function Settings() {
  const { data } = useStore()
  const { mode, accent, setMode, setAccent } = useTheme()
  const [form, setForm] = useState<S>(data.settings)
  const [db, setDb] = useState<DatabaseInfo | null>(null)
  const set = (patch: Partial<S>) => setForm((f) => ({ ...f, ...patch }))
  const refreshDb = () => void api.database.info().then(setDb, () => setDb(null))
  useEffect(refreshDb, [data])

  function save(e: FormEvent) {
    e.preventDefault()
    api.settings.save(form).then((s) => { setForm(s); toast('Shop details saved.') }, showError)
  }

  async function exportData() {
    try {
      if (await saveTextFile(`optic-hub-backup-${isoDate()}.json`, await api.data.export())) toast('Backup exported.')
    } catch (e) { toast(`Could not save the backup: ${e instanceof Error ? e.message : String(e)}`, 'error') }
  }

  async function importData() {
    const json = await openTextFile().catch(() => null)
    if (json === null) return
    try {
      if (await ask('Replace all current data with this backup?')) {
        const restored = await api.data.import(json)
        setForm(restored.settings)
        toast('Backup restored.')
      }
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      toast(e.message, 'error')
    }
  }

  async function backupNow() {
    try {
      await api.database.backup()
      toast('Database backed up.')
      refreshDb()
    } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error') }
  }

  async function replaceAll(run: () => Promise<{ settings: S }>, question: string, done: string) {
    if (!(await ask(question))) return
    const next = await run()
    setForm(next.settings)
    toast(done)
  }

  return (
    <>
      <PageHeader title="Settings" icon={Cog} subtitle="Shop details printed on invoices, and your data backups" />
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
        {db ? (
          <>
            <p className="muted">Records are kept in a SQLite database on this computer and work without internet. A copy is made every day; the last 14 are kept.</p>
            <dl className="db-facts">
              <div><dt><HardDrive aria-hidden="true" />Database</dt><dd title={db.path}>{db.path}</dd></div>
              <div><dt>Size</dt><dd>{size(db.sizeBytes)} · SQLite {db.sqliteVersion}</dd></div>
              <div><dt><DatabaseBackup aria-hidden="true" />Backups</dt><dd>{db.backups.length ? `${db.backups.length} kept, latest ${db.backups[0].name}` : 'None yet'}</dd></div>
            </dl>
          </>
        ) : (
          <p className="muted">Data is stored in this browser only. Install the desktop app to keep it in a database, or export a backup regularly.</p>
        )}
        <div className="actions">
          {db && <button className="btn" onClick={backupNow}><DatabaseBackup aria-hidden="true" />Back up now</button>}
          {db && <button className="btn" onClick={() => void revealFile(db.backups[0]?.path ?? db.path)}><FolderOpen aria-hidden="true" />Show in folder</button>}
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
