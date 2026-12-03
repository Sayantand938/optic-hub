// The core's commands: every change to the shop's records, with the rules it must follow.
// Each one is what the desktop app's Rust core will offer as a Tauri command, under the same name
// and with the same arguments; src/api.ts is the only caller.
import type { Appointment, AppointmentStatus, Consultant, Customer, Data, Draft, LensProduct, Order, OrderStatus, Settings, Staff } from '../types'
import { APPOINTMENT_STATUSES, DAYS, ORDER_STATUSES } from '../types'
import { cleanPhone, emptyPrescription, fullName, groupItems, isoDate, nextShopNo, uid, withStatus } from '../utils'
import { isSaved, read, write } from './db'
import { isData, normalize } from './migrate'
import { seed } from './seed'

/** A command refused: the message is written for the person using the app. */
export class CoreError extends Error {}
const fail = (message: string): never => { throw new CoreError(message) }

/** Insert the record, or replace the one with the same id. */
const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]
const change = (fn: (d: Data) => Data) => write(fn(read()))
const t = (s: string) => s.trim()
const tidyPerson = <P extends { name: string; email: string; city: string; phone: string; altPhone: string }>(p: P): P =>
  ({ ...p, name: t(p.name), email: t(p.email), city: t(p.city), phone: cleanPhone(p.phone), altPhone: cleanPhone(p.altPhone) })
const nextNumber = (d: Data) => Math.max(1000, ...d.orders.map((o) => o.number)) + 1

// ---- Reading ---------------------------------------------------------------------------------

export const get_data = (): Data => read()
export const storage_status = () => ({ saved: isSaved() })

// ---- Customers, consultants, staff, lenses, settings ---------------------------------------

export function save_customer({ customer }: { customer: Customer }): Customer {
  if (!t(customer.name)) fail('Enter the customer\'s name.')
  const c = { ...tidyPerson(customer), id: customer.id || uid(), createdAt: customer.createdAt || isoDate() }
  change((d) => ({ ...d, customers: upsert(d.customers, c) }))
  return c
}

export function delete_customer({ id }: { id: string }) {
  const d = read()
  const c = d.customers.find((x) => x.id === id)
  if (c && d.orders.some((o) => o.customerId === id)) fail(`${fullName(c)} has orders and cannot be deleted.`)
  if (c && d.appointments.some((a) => a.customerId === id)) fail(`${fullName(c)} has appointments and cannot be deleted.`)
  write({ ...d, customers: d.customers.filter((x) => x.id !== id) })
}

export function save_consultant({ consultant }: { consultant: Consultant }): Consultant {
  if (!t(consultant.name)) fail('Enter the consultant\'s name.')
  const c = { ...tidyPerson(consultant), id: consultant.id || uid() }
  change((d) => ({ ...d, consultants: upsert(d.consultants, c) }))
  return c
}

export function delete_consultant({ id }: { id: string }) {
  const d = read()
  const c = d.consultants.find((x) => x.id === id)
  if (c && d.orders.some((o) => o.consultantId === id)) fail(`${fullName(c)} is linked to orders. Mark them inactive instead.`)
  if (c && d.appointments.some((a) => a.consultantId === id)) fail(`${fullName(c)} has appointments. Mark them inactive instead.`)
  write({ ...d, consultants: d.consultants.filter((x) => x.id !== id) })
}

export function save_staff({ staff }: { staff: Staff }): Staff {
  if (!t(staff.name)) fail('Enter the staff member\'s name.')
  const s = { ...tidyPerson(staff), id: staff.id || uid(), designation: t(staff.designation) }
  change((d) => ({ ...d, staff: upsert(d.staff, s) }))
  return s
}

export const delete_staff = ({ id }: { id: string }) =>
  change((d) => ({ ...d, staff: d.staff.filter((x) => x.id !== id) }))

export function save_lens({ lens: l }: { lens: LensProduct }): LensProduct {
  if (!t(l.name)) fail('Enter the lens name.')
  if (!(l.price >= 0) || !(l.mrp >= 0)) fail('Prices cannot be negative.')
  if (l.mrp > 0 && l.price > l.mrp) fail('The selling price cannot be more than the MRP.')
  const lens = { ...l, id: l.id || uid(), name: t(l.name), type: t(l.type), material: t(l.material), coating: t(l.coating) || 'None', index: t(l.index), features: t(l.features) }
  change((d) => ({ ...d, lenses: upsert(d.lenses, lens) }))
  return lens
}

export const delete_lens = ({ id }: { id: string }) =>
  change((d) => ({ ...d, lenses: d.lenses.filter((x) => x.id !== id) }))

export function save_settings({ settings }: { settings: Settings }): Settings {
  if (!t(settings.shopName)) fail('Enter the shop name.')
  const s = { ...settings, shopName: t(settings.shopName), phone: cleanPhone(settings.phone), altPhone: cleanPhone(settings.altPhone) }
  change((d) => ({ ...d, settings: s }))
  return s
}

// ---- Orders ----------------------------------------------------------------------------------

/** The part of an order a problem is in, matching the order form's steps. */
export type OrderPart = 'customer' | 'items' | 'payment'
export interface OrderProblem { part: OrderPart; message: string }

/** The first reason the order can't be saved as it is, and which part it is in; null when it can be saved. */
export function check_order({ order: o }: { order: Order }): OrderProblem | null {
  const d = read()
  const no = (part: OrderPart, message: string) => ({ part, message })
  if (!d.customers.some((c) => c.id === o.customerId)) return no('customer', 'Choose the customer.')
  if (!(o.shopNo > 0)) return no('customer', 'Enter the shop order number.')
  const clash = d.orders.find((x) => x.shopNo === o.shopNo && x.id !== o.id)
  if (clash) return no('customer', `Order no. ${o.shopNo} is already used by invoice #${clash.number}.`)
  if (!o.date) return no('customer', 'Enter the order date.')
  if (!ORDER_STATUSES.includes(o.status)) return no('customer', 'Choose the order status.')
  if (o.status === 'Delivered' && !o.deliveredOn) return no('customer', 'Enter the delivery date.')
  if (o.deliveredOn && (o.deliveredOn < o.date || o.deliveredOn > isoDate())) return no('customer', 'The delivery date must be between the order date and today.')
  if (o.items.length === 0) return no('items', 'Add an eyewear, a frame or a lens.')
  const half = groupItems(o.items).find((g) => g.type === 'eyewear' && (!g.frame || !g.lens))
  if (half && half.type === 'eyewear') return no('items', `Eyewear ${half.no} has no ${half.frame ? 'lens' : 'frame'} yet. Edit it, or remove it.`)
  if (o.items.some((i) => !(i.qty >= 1) || !(i.price >= 0))) return no('items', 'Every item needs a quantity of at least 1 and a price.')
  const overMrp = o.items.find((i) => i.mrp && i.price > i.mrp)
  if (overMrp) return no('items', `The selling price of ${overMrp.description || 'an item'} is more than its MRP.`)
  if (o.payments.some((p) => !(p.amount > 0) || !p.date)) return no('payment', 'Every payment needs a date and an amount.')
  return null
}

/** Whether this order is the customer's latest, which carries their current prescription. */
export function is_latest_order({ order: o }: { order: Pick<Order, 'id' | 'customerId' | 'date' | 'number'> }): boolean {
  return !read().orders.some((x) => x.customerId === o.customerId && x.id !== o.id
    && (x.date > o.date || (x.date === o.date && x.number > o.number)))
}

/**
 * Save a new or changed order. A new order (or finished draft) takes the next invoice number now,
 * in case others were saved meanwhile, and its draft is removed. The customer's latest order
 * carries their current prescription, so saving it updates the customer too.
 */
export function save_order({ order }: { order: Order }): Order {
  const problem = check_order({ order })
  if (problem) fail(problem.message)
  const d = read()
  const existing = d.orders.some((x) => x.id === order.id)
  const { updatedAt: _, ...plain } = order as Draft
  const o: Order = existing ? plain : { ...plain, number: nextNumber(d) }
  const latest = is_latest_order({ order: o })
  write({
    ...d,
    orders: upsert(d.orders, o),
    drafts: d.drafts.filter((x) => x.id !== o.id),
    customers: latest ? d.customers.map((c) => (c.id === o.customerId ? { ...c, prescription: structuredClone(o.prescription) } : c)) : d.customers,
  })
  return o
}

export function set_order_status({ id, status }: { id: string; status: OrderStatus }): Order {
  const o = read().orders.find((x) => x.id === id) ?? fail('That order no longer exists.')
  const next = withStatus(o, status)
  change((d) => ({ ...d, orders: upsert(d.orders, next) }))
  return next
}

export const delete_order = ({ id }: { id: string }) =>
  change((d) => ({ ...d, orders: d.orders.filter((x) => x.id !== id) }))

/** A blank new order with the next invoice and shop order numbers, for the customer if one is given. */
export function new_order({ customerId = '' }: { customerId?: string }): Order {
  const d = read()
  const c = d.customers.find((x) => x.id === customerId)
  return {
    id: uid(), number: nextNumber(d), customerId: c ? c.id : '', consultantId: '', date: isoDate(), deliveredOn: '',
    items: [], discount: 0, taxRate: 0, shopNo: nextShopNo(d.orders), payments: [], status: 'Pending', notes: '',
    prescription: structuredClone(c?.prescription ?? emptyPrescription()),
  }
}

/**
 * A draft reopened to carry on: it gets the next invoice number, and keeps its shop order number
 * unless another order took it meanwhile. null when the draft no longer exists.
 */
export function open_draft({ id }: { id: string }): Order | null {
  const d = read()
  const draft = d.drafts.find((x) => x.id === id)
  if (!draft) return null
  const { updatedAt: _, ...order } = structuredClone(draft)
  const taken = !order.shopNo || d.orders.some((x) => x.shopNo === order.shopNo)
  return { ...order, number: nextNumber(d), shopNo: taken ? nextShopNo(d.orders) : order.shopNo }
}

// ---- Drafts ----------------------------------------------------------------------------------

/** Keep a new order that is still being filled in. Only orders that are not saved yet can be drafts. */
export function save_draft({ order }: { order: Order }): Draft {
  if (read().orders.some((x) => x.id === order.id)) fail('This order is already saved.')
  const draft: Draft = { ...order, updatedAt: new Date().toISOString() }
  change((d) => ({ ...d, drafts: upsert(d.drafts, draft) }))
  return draft
}

export const discard_draft = ({ id }: { id: string }) =>
  change((d) => ({ ...d, drafts: d.drafts.filter((x) => x.id !== id) }))

// ---- Appointments ----------------------------------------------------------------------------

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
/** The weekday of a YYYY-MM-DD date, as consultants' available days name it (Mon … Sun). */
const weekday = (iso: string) => DAYS[(new Date(iso + 'T00:00:00').getDay() + 6) % 7]

/**
 * Book or change an appointment. A new booking, or a change of day, time or consultant, must be for today or
 * later, on one of the consultant's days, and not at a time the consultant is already booked.
 */
export function save_appointment({ appointment: a }: { appointment: Appointment }): Appointment {
  const d = read()
  const old = d.appointments.find((x) => x.id === a.id)
  if (!d.customers.some((c) => c.id === a.customerId)) fail('Choose the patient.')
  const consultant = d.consultants.find((c) => c.id === a.consultantId)
  if (!consultant) fail('Choose the consultant.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date)) fail('Choose the day of the appointment.')
  if (!TIME.test(a.time)) fail('Choose the time of the appointment.')
  if (!APPOINTMENT_STATUSES.includes(a.status)) fail('Choose a valid status.')
  const moved = !old || old.date !== a.date || old.time !== a.time || old.consultantId !== a.consultantId
  if (moved) {
    const name = fullName(consultant!)
    if (a.date < isoDate()) fail('Appointments can be booked for today or a later day.')
    if (!old && !consultant!.active) fail(`${name} is not taking appointments (marked inactive).`)
    if (consultant!.days.length && !consultant!.days.includes(weekday(a.date)))
      fail(`${name} sees patients on ${consultant!.days.join(', ')}. Choose one of those days.`)
  }
  const clash = a.status === 'Booked' && d.appointments.find((x) => x.id !== a.id && x.status === 'Booked' &&
    x.consultantId === a.consultantId && x.date === a.date && x.time === a.time)
  if (clash) {
    const [h, m] = a.time.split(':').map(Number)
    fail(`${fullName(consultant!)} already has an appointment at ${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'} that day.`)
  }
  const appointment = { ...a, id: a.id || uid(), reason: t(a.reason), notes: t(a.notes), createdAt: a.createdAt || isoDate() }
  write({ ...d, appointments: upsert(d.appointments, appointment) })
  return appointment
}

export function set_appointment_status({ id, status }: { id: string; status: AppointmentStatus }): Appointment {
  const a = read().appointments.find((x) => x.id === id)
  if (!a) fail('That appointment no longer exists.')
  return save_appointment({ appointment: { ...a!, status } })
}

export const delete_appointment = ({ id }: { id: string }) =>
  change((d) => ({ ...d, appointments: d.appointments.filter((x) => x.id !== id) }))

// ---- Whole data ------------------------------------------------------------------------------

export const export_data = (): string => JSON.stringify(read(), null, 2)

/** Restore a backup file's contents, from any earlier version. */
export function import_data({ json }: { json: string }): Data {
  let raw: unknown
  try { raw = JSON.parse(json) } catch { fail('That file is not a valid backup.') }
  if (!isData(raw)) fail('That file is not a valid backup.')
  const d = normalize(raw as Data)
  write(d)
  return d
}

export function load_sample_data(): Data {
  const d = normalize(seed())
  write(d)
  return d
}

/** Delete every customer, order, appointment, consultant and staff member; the lens catalogue and shop details stay. */
export function clear_records(): Data {
  const { lenses, settings } = read()
  const d: Data = { customers: [], consultants: [], staff: [], orders: [], drafts: [], appointments: [], lenses, settings }
  write(d)
  return d
}
