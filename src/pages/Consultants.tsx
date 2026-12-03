import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { IndianRupee, Mail, MapPin, Pencil, Phone, PhoneForwarded, ReceiptText, Save, Stethoscope, Trash2, UserPlus, Wallet } from 'lucide-react'
import { upsert, useStore } from '../store'
import { Avatar, Choice, Empty, Field, KebabMenu, Modal, PageHeader, PersonFields, profileLine, Search } from '../components'
import { emptyPerson, fullName, money, totals, uid } from '../utils'
import { ROLES, type Consultant } from '../types'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const blank = (): Consultant => ({ id: uid(), ...emptyPerson(), salutation: 'Dr.', role: 'Optometrist', fee: 0, days: [], active: true })

export default function Consultants() {
  const { data, setData } = useStore()
  const [params, setParams] = useSearchParams()
  const [editing, setEditingState] = useState<Consultant | null>(() => (params.get('new') ? blank() : null))
  const setEditing = (v: Consultant | null) => { setEditingState(v); if (!v && params.has('new')) setParams({}, { replace: true }) }
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const rows = data.consultants.filter((c) => [fullName(c), c.role, c.phone, c.altPhone, c.email, c.city].some((v) => v.toLowerCase().includes(q)))
  const set = (patch: Partial<Consultant>) => setEditingState((e) => e && { ...e, ...patch })

  function save(e: FormEvent) {
    e.preventDefault()
    if (!editing || !editing.name.trim()) return
    setData((d) => ({ ...d, consultants: upsert(d.consultants, { ...editing, name: editing.name.trim(), email: editing.email.trim(), city: editing.city.trim() }) }))
    setEditing(null)
  }

  function remove(c: Consultant) {
    if (data.orders.some((o) => o.consultantId === c.id)) return alert(`${fullName(c)} is linked to orders. Mark them inactive instead.`)
    if (confirm(`Delete ${fullName(c)}?`)) setData((d) => ({ ...d, consultants: d.consultants.filter((x) => x.id !== c.id) }))
  }

  return (
    <>
      <PageHeader title="Consultants" icon={Stethoscope}
        subtitle={`In today: ${data.consultants.filter((c) => c.active && c.days.includes(new Date().toLocaleDateString('en-US', { weekday: 'short' }))).map(fullName).join(', ') || 'nobody scheduled'}`}>
        <button className="btn primary" onClick={() => setEditing(blank())}><UserPlus aria-hidden="true" />Add consultant</button>
      </PageHeader>
      <div className="toolbar">
        <Search placeholder="Search by name, role, phone or city" value={query} onChange={setQuery} />
      </div>
      {rows.length === 0 && <Empty icon={Stethoscope} text={data.consultants.length ? 'No consultants match. Try another name or number.' : 'No consultants yet. Add the people who test eyes at your shop.'} />}
      <div className="cards">
        {rows.map((c) => {
          const mine = data.orders.filter((o) => o.consultantId === c.id)
          const count = mine.length
          const revenue = mine.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + totals(o).total, 0)
          const FeeIcon = data.settings.currency === 'INR' ? IndianRupee : Wallet
          return (
          <article className="panel record consultant" key={c.id}>
            <div className="person">
              <Avatar name={c.name} />
              <div><h2>{fullName(c)}</h2><small><span className="role">{c.role}</span>{profileLine(c) && <>{profileLine(c)}</>}</small></div>
              <span className={c.active ? 'tag on' : 'tag'}>{c.active ? 'Active' : 'Inactive'}</span>
              <KebabMenu label={`Actions for ${fullName(c)}`} items={[
                { label: 'Edit', icon: Pencil, onSelect: () => setEditing(c) },
                { label: 'Delete', icon: Trash2, danger: true, onSelect: () => remove(c) },
              ]} />
            </div>
            <ul className="facts">
              <li><Phone aria-hidden="true" />{c.phone || '—'}</li>
              {c.altPhone && <li><PhoneForwarded aria-hidden="true" />{c.altPhone}</li>}
              {c.email && <li><Mail aria-hidden="true" />{c.email}</li>}
              {c.city && <li><MapPin aria-hidden="true" />{c.city}</li>}
              <li><FeeIcon aria-hidden="true" />{money(c.fee, data.settings.currency)} per visit</li>
              <li><ReceiptText aria-hidden="true" />{money(revenue, data.settings.currency)} billed on {count} {count === 1 ? 'order' : 'orders'}</li>
            </ul>
            <div className="week" role="group" aria-label={c.days.length ? `Available ${c.days.join(', ')}` : 'No days set'}>
              {DAYS.map((d) => <span key={d} className={c.days.includes(d) ? 'on' : ''}>{d}</span>)}
            </div>
          </article>
          )
        })}
      </div>
      {editing && (
        <Modal title={data.consultants.some((c) => c.id === editing.id) ? 'Edit consultant' : 'New consultant'} onClose={() => setEditing(null)}>
          <form className="form" onSubmit={save}>
            <PersonFields idPrefix="consultant" value={editing} onChange={set} />
            <Choice label="Role *" name="consultant-role" required wide value={editing.role} options={ROLES} onChange={(role) => set({ role })} />
            <Field label="Consultation fee"><input type="number" min="0" value={editing.fee || ''} onChange={(e) => set({ fee: Number(e.target.value) })} /></Field>
            <fieldset className="wide checks">
              <legend>Available days</legend>
              {DAYS.map((d) => (
                <label key={d}>
                  <input type="checkbox" checked={editing.days.includes(d)}
                    onChange={(e) => set({ days: DAYS.filter((x) => (x === d ? e.target.checked : editing.days.includes(x))) })} /> {d}
                </label>
              ))}
            </fieldset>
            <label className="wide"><input type="checkbox" checked={editing.active} onChange={(e) => set({ active: e.target.checked })} /> Active</label>
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn primary"><Save aria-hidden="true" />Save consultant</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
