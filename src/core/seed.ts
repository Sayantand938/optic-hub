import { DEFAULT_LENSES } from './lensCatalogue'
import { DAYS, APPOINTMENT_REASONS, type Appointment, type Customer, type Data, type Order, type OrderItem, type OrderStatus, type Prescription } from '../types'
import { emptyLens, isoDate, totals } from '../utils'

const rx = (r: string, l: string, pd: string, medicine = ''): Prescription => {
  const eye = (s: string) => {
    const [sph = '', cyl = '', axis = '', add = ''] = s.split(' ')
    return { sph, cyl, axis, va: '6/6', add, nearVa: add ? 'N6' : '', cl: emptyLens() }
  }
  const half = String(Number(pd) / 2)
  return { right: eye(r), left: eye(l), pd, pdRight: half, pdLeft: half, medicine }
}

/** Small deterministic PRNG so the sample data looks the same on every load. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FRAMES: [string, number][] = [
  ['Full-rim acetate frame', 2400], ['Rimless titanium frame', 3800], ['Half-rim metal frame', 1900],
  ['Sports wrap frame', 2200], ['Kids flexible frame', 1500], ['Round tortoise frame', 2900],
]
const LENSES: [string, number][] = [
  ['Anti-glare single vision lenses', 1200], ['Progressive lenses', 4500], ['Blue-cut high-index lenses', 2800],
  ['Photochromic lenses', 2600], ['Single vision lenses', 900],
]
const EXTRAS: [string, number, 'frame' | 'lens'][] = [
  ['Monthly contact lenses (6 pack)', 1800, 'lens'], ['Polarised sunglasses', 3200, 'frame'],
]

/** Sample data, dated relative to today so the dashboard is never empty. */
export function seed(): Data {
  const rand = rng(20261203)
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]

  type Row = [string, Customer['salutation'], string, Customer['gender'], Customer['ageGroup'], string, string, string, string, Prescription]
  const rows: Row[] = [
    ['c1', 'Ms.', 'Ananya Sharma', 'Female', 'Adult', '9876543210', '8041235566', 'ananya@example.com', 'Bengaluru', rx('-2.00 -0.50 90', '-1.75 -0.50 85', '62')],
    ['c2', 'Mr.', 'Rahul Verma', 'Male', 'Adult', '9845011223', '9845011224', 'rahul@example.com', 'Bengaluru', rx('+1.25 0.00 0 +2.00', '+1.50 0.00 0 +2.00', '64', 'Carboxymethylcellulose 0.5% eye drops, 1 drop in both eyes 3 times a day, for 1 month')],
    ['c3', 'Mrs.', 'Fatima Khan', 'Female', 'Adult', '9900155667', '9900155668', 'fatima@example.com', 'Mysuru', rx('-3.25 -1.00 180', '-3.00 -0.75 175', '60')],
    ['c4', 'Mr.', 'Joseph Mathew', 'Male', 'Senior citizen', '9741288990', '9741288991', '', 'Bengaluru', rx('-0.75', '-1.00', '65')],
    ['c5', 'Ms.', 'Priya Nair', 'Female', 'Adult', '9880433445', '9448012121', 'priya@example.com', 'Bengaluru', rx('-1.50 -0.25 45', '-1.25 -0.50 135', '61')],
    ['c6', 'Mr.', 'Vikram Singh', 'Male', 'Adult', '9986077812', '9986077813', 'vikram@example.com', 'Tumakuru', rx('+0.75 -0.50 100 +1.50', '+1.00 -0.25 80 +1.50', '66')],
    ['c7', 'Miss', 'Sneha Reddy', 'Female', 'Teenager', '9739920145', '9739920146', '', 'Bengaluru', rx('-4.50 -1.25 10', '-4.25 -1.00 170', '59', 'Moxifloxacin 0.5% eye drops, 1 drop in the right eye 4 times a day, for 5 days')],
    ['c8', 'Master', 'Arun Kumar', 'Male', 'Child', '9845560023', '9845560024', '', 'Bengaluru', rx('-0.50', '-0.75 -0.25 90', '56')],
    ['c9', 'Mrs.', 'Lakshmi Menon', 'Female', 'Senior citizen', '9902014587', '9902014588', 'lakshmi@example.com', '', rx('+2.00 0.00 0 +2.50', '+2.25 0.00 0 +2.50', '62')],
    ['c10', 'Mr.', 'Imran Sheikh', 'Male', 'Adult', '9886190012', '9886190013', '', 'Hosur', rx('-2.75 -0.75 175', '-2.50 -0.50 5', '64')],
  ]
  const customers: Customer[] = rows.map(([id, salutation, name, gender, ageGroup, phone, altPhone, email, city, prescription], i) => ({
    id, salutation, name, gender, ageGroup, phone, altPhone, email, city, prescription, notes: '', createdAt: isoDate(-120 + i * 11),
  }))

  const consultants: Data['consultants'] = [
    { id: 'd1', salutation: 'Dr.', name: 'Meera Iyer', gender: 'Female', ageGroup: 'Adult', phone: '9886012345', altPhone: '8040001235', email: 'meera@example.com', city: 'Bengaluru',
      role: 'Optometrist', fee: 300, days: ['Mon', 'Wed', 'Fri'], active: true },
    { id: 'd2', salutation: 'Dr.', name: 'Arjun Rao', gender: 'Male', ageGroup: 'Adult', phone: '9886167890', altPhone: '8040001236', email: 'arjun@example.com', city: 'Bengaluru',
      role: 'Ophthalmologist', fee: 600, days: ['Tue', 'Thu', 'Sat'], active: true },
    { id: 'd3', salutation: 'Ms.', name: 'Kavya Joshi', gender: 'Female', ageGroup: 'Adult', phone: '9886224680', altPhone: '9886224681', email: '', city: 'Bengaluru',
      role: 'Optometrist', fee: 200, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], active: true },
  ]

  const staff: Data['staff'] = [
    { id: 's1', salutation: 'Mr.', name: 'Suresh Kumar', gender: 'Male', ageGroup: 'Adult', phone: '9845033210', altPhone: '', email: '', city: 'Bengaluru',
      designation: 'Optician', salary: 28000, joinedOn: '2023-06-01', active: true, notes: '' },
    { id: 's2', salutation: 'Ms.', name: 'Nisha Pillai', gender: 'Female', ageGroup: 'Adult', phone: '9845044321', altPhone: '9845044322', email: 'nisha@example.com', city: 'Bengaluru',
      designation: 'Sales associate', salary: 18000, joinedOn: '2025-02-10', active: true, notes: 'Off on Sundays' },
  ]

  const statusFor = (offset: number): OrderStatus => {
    const r = rand()
    if (offset <= -10) return r < 0.93 ? 'Delivered' : 'Cancelled'
    if (offset <= -6) return r < 0.5 ? 'Delivered' : r < 0.85 ? 'Ready' : 'In Lab'
    if (offset <= -3) return r < 0.55 ? 'In Lab' : 'Ready'
    return r < 0.6 ? 'Pending' : 'In Lab'
  }

  const offsets = Array.from({ length: 150 }, () => -Math.floor(rand() * 92)).sort((a, b) => a - b)
  const orders: Order[] = offsets.map((offset, n) => {
    const customer = pick(customers)
    const items: OrderItem[] = []
    // Usually an eyewear (a frame with its lens), sometimes lenses alone, now and then sunglasses or contact lenses too.
    const set = rand() < 0.85 ? `s${n}` : undefined
    if (set) { const [d, p] = pick(FRAMES); items.push({ id: `i${n}f`, set, kind: 'frame', description: d, qty: 1, price: p, mrp: p }) }
    { const [d, p] = pick(LENSES); items.push({ id: `i${n}l`, set, kind: 'lens', description: d, qty: 1, price: p, mrp: p }) }
    if (rand() < 0.3) { const [d, p, kind] = pick(EXTRAS); items.push({ id: `i${n}x`, kind, description: d, qty: 1, price: p, mrp: p }) }

    const status = statusFor(offset)
    const draft = {
      items, status, taxRate: 0, payments: [],
      discount: rand() < 0.2 ? Math.round(items.reduce((s, i) => s + i.price, 0) * 0.05 / 10) * 10 : 0,
    }
    const { total } = totals(draft)
    const advance = status === 'Cancelled' ? 0 : Math.round((total * (0.3 + rand() * 0.4)) / 100) * 100
    const deliveredOn = status === 'Delivered' ? isoDate(Math.min(0, offset + 5)) : ''
    const payments = [
      ...(advance ? [{ id: `p${n}a`, date: isoDate(offset), amount: advance, note: 'Advance' }] : []),
      ...(deliveredOn && total > advance ? [{ id: `p${n}b`, date: deliveredOn, amount: total - advance, note: 'On delivery' }] : []),
    ]
    return {
      id: 'o' + (1001 + n), number: 1001 + n, shopNo: n + 1, customerId: customer.id, consultantId: pick(['d1', 'd1', 'd2', 'd3', '']),
      date: isoDate(offset), deliveredOn, prescription: structuredClone(customer.prescription), notes: '',
      ...draft, payments,
    }
  })

  // A week back to two weeks ahead: each consultant sees a few patients on their own days.
  const appointments: Appointment[] = []
  const slots = ['10:00', '10:30', '11:00', '11:30', '12:00', '15:00', '15:30', '16:00', '16:30', '17:00', '18:00']
  for (let offset = -7; offset <= 14; offset++) {
    const day = isoDate(offset)
    const weekday = DAYS[(new Date(day + 'T00:00:00').getDay() + 6) % 7]
    for (const c of consultants) {
      if (!c.days.includes(weekday)) continue
      const taken = new Set<string>()
      const count = Math.floor(rand() * (offset < 0 ? 3 : offset <= 3 ? 4 : 2))
      for (let k = 0; k < count; k++) {
        const time = pick(slots)
        if (taken.has(time)) continue
        taken.add(time)
        const r = rand()
        appointments.push({
          id: `a${appointments.length + 1}`, customerId: pick(customers).id, consultantId: c.id, date: day, time,
          reason: pick(APPOINTMENT_REASONS), notes: '', createdAt: isoDate(Math.min(0, offset - 3)),
          status: offset < 0 ? (r < 0.8 ? 'Visited' : r < 0.92 ? 'No-show' : 'Cancelled') : r < 0.06 ? 'Cancelled' : 'Booked',
        })
      }
    }
  }

  return {
    customers,
    consultants,
    appointments,
    staff,
    orders,
    drafts: [],
    lenses: DEFAULT_LENSES,
    settings: {
      shopName: 'ClearView Opticals', branch: 'Indiranagar', owner: 'Rakesh Menon',
      phone: '08040001234', altPhone: '9845000123', email: 'hello@clearview.example',
      address: '12, 100 Feet Road, Bengaluru 560038', gstin: '', currency: 'INR',
    },
  }
}
