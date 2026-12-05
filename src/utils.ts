import type { Eye, Lens, Order, Person, Prescription } from './types'

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

/** Local calendar date as YYYY-MM-DD, offset by a number of days. */
export const isoDate = (offset = 0, from = new Date()) => {
  const d = new Date(from)
  d.setDate(d.getDate() + offset)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const formatDate = (iso: string) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

export const money = (n: number, currency: string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(n)

const round = (n: number) => Math.round(n * 100) / 100

/** Next shop order number: 1 for the very first order, then one more than the highest so far. */
export const nextShopNo = (orders: { shopNo: number }[]) => Math.max(0, ...orders.map((o) => o.shopNo || 0)) + 1

/** Total received so far, across all payments. */
export const paidOf = (o: Pick<Order, 'payments'>) => round(o.payments.reduce((s, p) => s + (p.amount || 0), 0))

type Totals = { subtotal: number; tax: number; total: number; paid: number; balance: number }
/** Stored orders are frozen, so their totals never change: worked out once per order object. */
const totalsCache = new WeakMap<object, Totals>()

export function totals(o: Pick<Order, 'items' | 'discount' | 'taxRate' | 'payments' | 'status'>): Totals {
  if (!Object.isFrozen(o)) return computeTotals(o)
  let t = totalsCache.get(o)
  if (!t) totalsCache.set(o, (t = computeTotals(o)))
  return t
}

function computeTotals(o: Pick<Order, 'items' | 'discount' | 'taxRate' | 'payments' | 'status'>): Totals {
  const subtotal = round(o.items.reduce((s, i) => s + i.qty * i.price, 0))
  const taxable = Math.max(0, subtotal - o.discount)
  const tax = round((taxable * o.taxRate) / 100)
  const total = round(taxable + tax)
  const paid = paidOf(o)
  const balance = o.status === 'Cancelled' ? 0 : round(Math.max(0, total - paid))
  return { subtotal, tax, total, paid, balance }
}

export const emptyLens = (): Lens => ({ sph: '', cyl: '', axis: '', va: '' })
export const emptyEye = (): Eye => ({ ...emptyLens(), add: '', nearVa: '', cl: emptyLens() })
export const emptyPrescription = (): Prescription => ({ right: emptyEye(), left: emptyEye(), pd: '', pdRight: '', pdLeft: '', medicine: '' })

const num = (v: string) => (v.trim() === '' || isNaN(Number(v)) ? null : Number(v))

/** Lens power as optometrists write it: signed, two decimals ("-2.00", "+1.25", "0.00"). Text that is not a number is left alone. */
export const formatPower = (v: string) => {
  const n = num(v)
  return n === null ? v.trim() : n === 0 ? '0.00' : (n > 0 ? '+' : '') + n.toFixed(2)
}

/** Whole-degree axis, 0–180. */
export const formatAxis = (v: string) => {
  const n = num(v)
  return n === null ? v.trim() : String(Math.min(180, Math.max(0, Math.round(n))))
}

/** Near SPH = distance SPH + ADD. Blank distance SPH counts as plano. Empty when there is no ADD. */
export const nearSph = (e: Eye) => {
  const add = num(e.add)
  return add === null ? '' : formatPower(String((num(e.sph) ?? 0) + add))
}

/** Total PD from both monocular values, or '' when either is missing. */
export const pdTotal = (r: string, l: string) => {
  const a = num(r), b = num(l)
  return a === null || b === null ? '' : String(Math.round((a + b) * 10) / 10)
}

/** Short currency for chart axes: ₹12K, ₹1.2L-style compact notation. */
export const compactMoney = (n: number, currency: string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(n)

export const greeting = (d = new Date()) => {
  const h = d.getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** Stable hue (0–359) for a string, used to tint avatars. */
export const hueOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)

export const initials = (name: string) => name.replace(/^(Mr|Mrs|Ms|Miss|Dr|Master)\.?\s+/i, '').split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase()

export const shortDay = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

/** Name with salutation, e.g. "Dr. Meera Iyer". */
export const fullName = (p: Pick<Person, 'salutation' | 'name'>) => [p.salutation, p.name].filter(Boolean).join(' ')

export const emptyPerson = (): Person => ({
  salutation: '', name: '', gender: '', ageGroup: '', phone: '', altPhone: '', email: '', city: '',
})

/** Phone numbers are kept as plain digits (and an optional leading +): "98450 00123" becomes "9845000123". */
export const cleanPhone = (v: string) => v.replace(/(?!^\+)[^0-9]/g, '')

/** Search that ignores case and spaces, so "9900155667" finds "99001 55667" and the other way round. */
const squash = (v: string) => v.toLowerCase().replace(/[\s-]+/g, '')
export const matches = (text: string, query: string) => squash(text).includes(squash(query))

/** One eyewear (a frame with its lenses), a frame or lens sold on its own, or any other item. */
export type ItemGroup<T extends { set?: string; kind?: 'frame' | 'lens' }> =
  | { type: 'eyewear'; set: string; no: number; frame?: { item: T; i: number }; lens?: { item: T; i: number } }
  | { type: 'single'; item: T; i: number }

/** Groups order lines into eyewear sets and single items, keeping the order lines were added in. */
export function groupItems<T extends { set?: string; kind?: 'frame' | 'lens' }>(items: T[]): ItemGroup<T>[] {
  const out: ItemGroup<T>[] = []
  const sets = new Map<string, Extract<ItemGroup<T>, { type: 'eyewear' }>>()
  items.forEach((item, i) => {
    if (!item.set || !item.kind) return void out.push({ type: 'single', item, i })
    let g = sets.get(item.set)
    if (!g) { g = { type: 'eyewear', set: item.set, no: sets.size + 1 }; sets.set(item.set, g); out.push(g) }
    g[item.kind] = { item, i }
  })
  return out
}

/** Changing status: delivering an order records today as its delivery date (editable on the form); any other status clears it. */
export const withStatus = <T extends { status: string; deliveredOn: string }>(o: T, status: T['status']): T =>
  ({ ...o, status, deliveredOn: status === 'Delivered' ? o.deliveredOn || isoDate() : '' })
