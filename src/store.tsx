import { DEFAULT_LENSES } from './lensCatalogue'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { AGE_GROUPS, GENDERS, SALUTATIONS, type Consultant, type Customer, type Data, type LensProduct, type Person, type Prescription, type Staff } from './types'
import { cleanPhone, emptyEye, isoDate, emptyLens, emptyPrescription } from './utils'
import { seed } from './seed'

const KEY = 'optical-shop-data-v1'

export function isData(v: unknown): v is Data {
  const d = v as Data
  return !!d && Array.isArray(d.customers) && Array.isArray(d.consultants) && Array.isArray(d.orders) &&
    typeof d.settings?.shopName === 'string' && typeof d.settings?.currency === 'string'
}

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | '' => (list as readonly unknown[]).includes(v) ? (v as T) : ''

/** Person fields from a record of any version. Older records had a "Dr." prefix in the name and an address instead of a city. */
function person(p: any): Person {
  let name = String(p.name ?? '').trim()
  let salutation = oneOf(SALUTATIONS, p.salutation)
  const m = name.match(/^(Mr|Mrs|Ms|Miss|Dr|Master)\.?\s+(.+)$/i)
  if (!salutation && m) {
    salutation = SALUTATIONS.find((s) => s.replace('.', '').toLowerCase() === m[1].toLowerCase()) ?? ''
    name = m[2]
  }
  const city = typeof p.city === 'string' ? p.city : String(p.address ?? '').split(',').pop()!.trim()
  return {
    salutation, name, gender: oneOf(GENDERS, p.gender), ageGroup: oneOf(AGE_GROUPS, p.ageGroup),
    phone: cleanPhone(String(p.phone ?? '')), altPhone: cleanPhone(String(p.altPhone ?? '')), email: String(p.email ?? ''), city,
  }
}

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v))
const lens = (l: any) => ({ ...emptyLens(), sph: str(l?.sph), cyl: str(l?.cyl), axis: str(l?.axis), va: str(l?.va) })
const eye = (e: any) => ({ ...emptyEye(), ...lens(e), add: str(e?.add), nearVa: str(e?.nearVa), cl: lens(e?.cl) })
/** Prescriptions saved before VA, near VA, contact lens rows and monocular PD existed get those fields empty. */
function prescription(p: any): Prescription {
  if (!p) return emptyPrescription()
  return { right: eye(p.right), left: eye(p.left), pd: str(p.pd), pdRight: str(p.pdRight), pdLeft: str(p.pdLeft), medicine: str(p.medicine) }
}

/** The default tax setting was removed; each order keeps its own tax %. */
const withoutTax = ({ taxRate: _, deliveryDays: __, ...s }: any) => s

// Orders used to carry a planned delivery date; now only delivered orders have a date, the day they were handed over.
const deliveredOn = (o: any) => o.status !== 'Delivered' ? '' : str(o.deliveredOn) || (o.dueDate ? (o.dueDate > isoDate() ? isoDate() : o.dueDate) : '')
// Orders used to keep one "amount paid"; it becomes a single payment on the order date.
// Orders from before frame and lens pickers have free-text lines; sort them into frames and lenses where the
// words make it clear, pair a lone frame and lens into an eyewear, and drop blank lines.
function sortItems(items: any[], id: string) {
  const out = (Array.isArray(items) ? items : []).filter((i) => i && (str(i.description).trim() || Number(i.price)))
    .map((i: any, n: number) => {
      if (i.kind) return i
      const d = str(i.description).toLowerCase()
      const kind = /frame|sunglass|spectacle|goggle/.test(d) ? 'frame' : /lens/.test(d) && !/clean|solution|case|cloth|kit/.test(d) ? 'lens' : undefined
      return kind ? { ...i, kind, id: i.id ?? `${id}-i${n}` } : i
    })
  const loose = (k: string) => out.filter((i: any) => i.kind === k && !i.set)
  if (!out.some((i: any) => i.set) && loose('frame').length === 1 && loose('lens').length === 1) {
    for (const i of [loose('frame')[0], loose('lens')[0]]) i.set = `${id}-set`
  }
  return out
}
const withoutDue = ({ dueDate: _, advance, ...o }: any) => ({
  ...o,
  items: sortItems(o.items, str(o.id)),
  payments: Array.isArray(o.payments)
    ? o.payments.map((p: any, i: number) => ({ id: str(p.id) || `${o.id}-p${i}`, date: str(p.date) || str(o.date), amount: Number(p.amount) || 0, note: str(p.note) }))
    : Number(advance) > 0 ? [{ id: `${o.id}-p0`, date: str(o.date), amount: Number(advance), note: '' }] : [],
})

/** Orders saved before shop order numbers existed get 1, 2, 3… in the order they were placed (after any that have one). */
function withShopNumbers(orders: any[]) {
  let next = Math.max(0, ...orders.map((o) => Number(o.shopNo) || 0))
  const missing = orders.filter((o) => !(Number(o.shopNo) > 0)).sort((a, b) => a.number - b.number)
  const assigned = new Map(missing.map((o) => [o.id, ++next]))
  return orders.map((o) => ({ ...o, shopNo: assigned.get(o.id) ?? Number(o.shopNo) }))
}

/** Brings saved or imported data up to the current record shape. */
export function normalize(d: Data): Data {
  return {
    ...d,
    // Shops saved before branch, alternative phone and owner existed get them empty.
    settings: { ...withoutTax(d.settings), branch: str(d.settings.branch), altPhone: cleanPhone(str(d.settings.altPhone)), owner: str(d.settings.owner),
      email: str(d.settings.email), gstin: str(d.settings.gstin), address: str(d.settings.address), phone: cleanPhone(str(d.settings.phone)) },
    customers: d.customers.map((c: any): Customer => ({
      id: c.id, createdAt: c.createdAt ?? '', prescription: prescription(c.prescription), notes: c.notes ?? '', ...person(c),
    })),
    orders: withShopNumbers(d.orders.map((o: any) => ({ ...withoutDue(o), deliveredOn: deliveredOn(o), prescription: prescription(o.prescription) }))),
    // Saved before the lens catalogue existed: start from the client's price list.
    lenses: Array.isArray(d.lenses) ? d.lenses.map(({ offer: _, ...l }: LensProduct & { offer?: string }) => l) : DEFAULT_LENSES,
    drafts: (Array.isArray(d.drafts) ? d.drafts : []).map((o: any) => ({ ...withoutDue(o), deliveredOn: deliveredOn(o), prescription: prescription(o.prescription), updatedAt: str(o.updatedAt), shopNo: Number(o.shopNo) || 0 })),
    // Saved before staff existed: start with none.
    staff: (Array.isArray(d.staff) ? d.staff : []).map((s: any): Staff => ({
      id: s.id, ...person(s), designation: str(s.designation), salary: Number(s.salary) || 0, joinedOn: str(s.joinedOn),
      active: s.active ?? true, notes: str(s.notes),
    })),
    consultants: d.consultants.map((c: any): Consultant => ({
      id: c.id, ...person(c),
      role: c.role === 'Ophthalmologist' || c.specialization === 'Ophthalmologist' ? 'Ophthalmologist' : 'Optometrist',
      fee: Number(c.fee) || 0, days: Array.isArray(c.days) ? c.days : [], active: c.active ?? true,
    })),
  }
}

function load(): Data {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (isData(saved)) return normalize(saved)
  } catch { /* unreadable storage: fall back to sample data */ }
  return normalize(seed())
}

interface Store { data: Data; setData: (fn: (d: Data) => Data) => void; saveError: boolean }
const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(load)
  const [saveError, setSaveError] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
      setSaveError(false)
    } catch {
      setSaveError(true)
    }
  }, [data])

  return <Ctx.Provider value={{ data, setData, saveError }}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore must be used inside StoreProvider')
  return s
}

/** Insert the record, or replace the one with the same id. */
export const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]
