import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarDays, Mail, MapPin, Pencil, Phone, PhoneForwarded, ReceiptText, Save, Trash2, UserPlus, Users } from 'lucide-react'
import { upsert, useStore } from '../store'
import { Avatar, Empty, Field, KebabMenu, Modal, PageHeader, PersonFields, profileLine, RxFields, RxPreview, Search } from '../components'
import { emptyPerson, emptyPrescription, formatDate, fullName, isoDate, uid } from '../utils'
import type { Customer } from '../types'

const PAGE = 24
const blank = (): Customer => ({ id: uid(), ...emptyPerson(), notes: '', createdAt: isoDate(), prescription: emptyPrescription() })

export default function Customers() {
  const { data, setData } = useStore()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [params, setParams] = useSearchParams()
  const [editing, setEditingState] = useState<Customer | null>(() => (params.get('new') ? blank() : null))
  const setEditing = (v: Customer | null) => { setEditingState(v); if (!v && params.has('new')) setParams({}, { replace: true }) }
  const q = query.trim().toLowerCase()
  const rows = data.customers.filter((c) => [c.name, c.phone, c.altPhone, c.email, c.city].some((v) => v.toLowerCase().includes(q)))
  const set = (patch: Partial<Customer>) => setEditingState((e) => e && { ...e, ...patch })

  function save(e: FormEvent) {
    e.preventDefault()
    if (!editing || !editing.name.trim()) return
    const c = { ...editing, name: editing.name.trim(), email: editing.email.trim(), city: editing.city.trim() }
    setData((d) => ({ ...d, customers: upsert(d.customers, c) }))
    setEditing(null)
  }

  function remove(c: Customer) {
    if (data.orders.some((o) => o.customerId === c.id)) return alert(`${fullName(c)} has orders and cannot be deleted.`)
    if (confirm(`Delete ${fullName(c)}?`)) setData((d) => ({ ...d, customers: d.customers.filter((x) => x.id !== c.id) }))
  }

  return (
    <>
      <PageHeader title="Customers" icon={Users}
        subtitle={`${data.customers.length} customers, ${data.customers.filter((c) => c.createdAt.startsWith(isoDate().slice(0, 7))).length} new this month`}>
        <button className="btn primary" onClick={() => setEditing(blank())}><UserPlus aria-hidden="true" />Add customer</button>
      </PageHeader>
      <div className="toolbar">
        <Search placeholder="Search by name, phone, email or city" value={query} onChange={(v) => { setQuery(v); setLimit(PAGE) }} />
      </div>
      {rows.length === 0 ? <Empty icon={Users} text={data.customers.length ? 'No customers match. Try another name or number.' : 'No customers yet. Add your first one.'} /> : (
        <ul className="cards records" aria-label="Customers">
          {rows.slice(0, limit).map((c) => {
            const count = data.orders.filter((o) => o.customerId === c.id).length
            return (
              <li key={c.id} className="panel record">
                <header className="record-head">
                  <div className="person">
                    <Avatar name={c.name} />
                    <div><b>{fullName(c)}</b>{profileLine(c) && <small>{profileLine(c)}</small>}</div>
                  </div>
                  <KebabMenu label={`Actions for ${fullName(c)}`} items={[
                    { label: 'Edit', icon: Pencil, onSelect: () => setEditing(c) },
                    { label: 'Delete', icon: Trash2, danger: true, onSelect: () => remove(c) },
                  ]} />
                </header>
                <ul className="facts">
                  <li><Phone aria-hidden="true" /><span className="num-text">{c.phone || '—'}</span></li>
                  {c.altPhone && <li><PhoneForwarded aria-hidden="true" /><span className="num-text">{c.altPhone}</span></li>}
                  {c.email && <li><Mail aria-hidden="true" /><span className="truncate">{c.email}</span></li>}
                  {c.city && <li><MapPin aria-hidden="true" />{c.city}</li>}
                </ul>
                <RxPreview rx={c.prescription} />
                <footer className="record-foot">
                  <span><CalendarDays aria-hidden="true" />Since {formatDate(c.createdAt)}</span>
                  <span><ReceiptText aria-hidden="true" />{count} {count === 1 ? 'order' : 'orders'}</span>
                </footer>
              </li>
            )
          })}
        </ul>
      )}
      {rows.length > limit && (
        <button className="btn show-more" onClick={() => setLimit((n) => n + PAGE)}>
          Show {Math.min(PAGE, rows.length - limit)} more <span className="muted">({rows.length - limit} left)</span>
        </button>
      )}
      {editing && (
        <Modal title={data.customers.some((c) => c.id === editing.id) ? 'Edit customer' : 'New customer'} onClose={() => setEditing(null)}>
          <form className="form" onSubmit={save}>
            <PersonFields idPrefix="customer" value={editing} onChange={set} />
            <RxFields value={editing.prescription} onChange={(prescription) => set({ prescription })} />
            <Field label="Notes" wide><textarea value={editing.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn primary"><Save aria-hidden="true" />Save customer</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
