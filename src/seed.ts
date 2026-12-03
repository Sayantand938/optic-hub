import { DEFAULT_LENSES } from './lensCatalogue'
import type { Customer, Data, Order, OrderItem, OrderStatus, Prescription } from './types'
import { emptyLens, isoDate, totals } from './utils'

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
const EXTRAS: [string, number][] = [
  ['Monthly contact lenses (6 pack)', 1800], ['Lens cleaning kit', 250], ['Hard case', 300], ['Polarised sunglasses', 3200],
]

/** Sample data, dated relative to today so the dashboard is never empty. */
export function seed(): Data {
  const rand = rng(20261203)
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]

  type Row = [string, Customer['salutation'], string, Customer['gender'], Customer['ageGroup'], string, string, string, string, Prescription]
  const rows: Row[] = [
    ['c1', 'Ms.', 'Ananya Sharma', 'Female', '18–30', '98765 43210', '80 4123 5566', 'ananya@example.com', 'Bengaluru', rx('-2.00 -0.50 90', '-1.75 -0.50 85', '62')],
    ['c2', 'Mr.', 'Rahul Verma', 'Male', '46–60', '98450 11223', '98450 11224', 'rahul@example.com', 'Bengaluru', rx('+1.25 0.00 0 +2.00', '+1.50 0.00 0 +2.00', '64', 'Carboxymethylcellulose 0.5% eye drops, 1 drop in both eyes 3 times a day, for 1 month')],
    ['c3', 'Mrs.', 'Fatima Khan', 'Female', '31–45', '99001 55667', '99001 55668', 'fatima@example.com', 'Mysuru', rx('-3.25 -1.00 180', '-3.00 -0.75 175', '60')],
    ['c4', 'Mr.', 'Joseph Mathew', 'Male', 'Over 60', '97412 88990', '97412 88991', '', 'Bengaluru', rx('-0.75', '-1.00', '65')],
    ['c5', 'Ms.', 'Priya Nair', 'Female', '18–30', '98804 33445', '94480 12121', 'priya@example.com', 'Bengaluru', rx('-1.50 -0.25 45', '-1.25 -0.50 135', '61')],
    ['c6', 'Mr.', 'Vikram Singh', 'Male', '46–60', '99860 77812', '99860 77813', 'vikram@example.com', 'Tumakuru', rx('+0.75 -0.50 100 +1.50', '+1.00 -0.25 80 +1.50', '66')],
    ['c7', 'Miss', 'Sneha Reddy', 'Female', '13–17', '97399 20145', '97399 20146', '', 'Bengaluru', rx('-4.50 -1.25 10', '-4.25 -1.00 170', '59', 'Moxifloxacin 0.5% eye drops, 1 drop in the right eye 4 times a day, for 5 days')],
    ['c8', 'Master', 'Arun Kumar', 'Male', 'Under 13', '98455 60023', '98455 60024', '', 'Bengaluru', rx('-0.50', '-0.75 -0.25 90', '56')],
    ['c9', 'Mrs.', 'Lakshmi Menon', 'Female', 'Over 60', '99020 14587', '99020 14588', 'lakshmi@example.com', '', rx('+2.00 0.00 0 +2.50', '+2.25 0.00 0 +2.50', '62')],
    ['c10', 'Mr.', 'Imran Sheikh', 'Male', '31–45', '98861 90012', '98861 90013', '', 'Hosur', rx('-2.75 -0.75 175', '-2.50 -0.50 5', '64')],
  ]
  const customers: Customer[] = rows.map(([id, salutation, name, gender, ageGroup, phone, altPhone, email, city, prescription], i) => ({
    id, salutation, name, gender, ageGroup, phone, altPhone, email, city, prescription, notes: '', createdAt: isoDate(-120 + i * 11),
  }))

  const consultants: Data['consultants'] = [
    { id: 'd1', salutation: 'Dr.', name: 'Meera Iyer', gender: 'Female', ageGroup: '31–45', phone: '98860 12345', altPhone: '80 4000 1235', email: 'meera@example.com', city: 'Bengaluru',
      role: 'Optometrist', fee: 300, days: ['Mon', 'Wed', 'Fri'], active: true },
    { id: 'd2', salutation: 'Dr.', name: 'Arjun Rao', gender: 'Male', ageGroup: '46–60', phone: '98861 67890', altPhone: '80 4000 1236', email: 'arjun@example.com', city: 'Bengaluru',
      role: 'Ophthalmologist', fee: 600, days: ['Tue', 'Thu', 'Sat'], active: true },
    { id: 'd3', salutation: 'Ms.', name: 'Kavya Joshi', gender: 'Female', ageGroup: '18–30', phone: '98862 24680', altPhone: '98862 24681', email: '', city: 'Bengaluru',
      role: 'Optometrist', fee: 200, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], active: true },
  ]

  const staff: Data['staff'] = [
    { id: 's1', salutation: 'Mr.', name: 'Suresh Kumar', gender: 'Male', ageGroup: '31–45', phone: '98450 33210', altPhone: '', email: '', city: 'Bengaluru',
      designation: 'Optician', salary: 28000, joinedOn: '2023-06-01', active: true, notes: '' },
    { id: 's2', salutation: 'Ms.', name: 'Nisha Pillai', gender: 'Female', ageGroup: '18–30', phone: '98450 44321', altPhone: '98450 44322', email: 'nisha@example.com', city: 'Bengaluru',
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
    if (rand() < 0.85) items.push({ description: pick(FRAMES)[0], qty: 1, price: 0 })
    items.push({ description: pick(LENSES)[0], qty: 1, price: 0 })
    if (rand() < 0.35) items.push({ description: pick(EXTRAS)[0], qty: 1, price: 0 })
    for (const it of items) it.price = [...FRAMES, ...LENSES, ...EXTRAS].find(([d]) => d === it.description)![1]

    const status = statusFor(offset)
    const draft = {
      items, status, taxRate: 0, advance: 0,
      discount: rand() < 0.2 ? Math.round(items.reduce((s, i) => s + i.price, 0) * 0.05 / 10) * 10 : 0,
    }
    const { total } = totals(draft)
    const advance = status === 'Delivered' ? total : status === 'Cancelled' ? 0 : Math.round((total * (0.3 + rand() * 0.4)) / 100) * 100
    return {
      id: 'o' + (1001 + n), number: 1001 + n, shopNo: n + 1, customerId: customer.id, consultantId: pick(['d1', 'd1', 'd2', 'd3', '']),
      date: isoDate(offset), dueDate: isoDate(offset + 5), prescription: structuredClone(customer.prescription), notes: '',
      ...draft, advance,
    }
  })

  return {
    customers,
    consultants,
    staff,
    orders,
    drafts: [],
    lenses: DEFAULT_LENSES,
    settings: {
      shopName: 'ClearView Opticals', branch: 'Indiranagar', owner: 'Rakesh Menon',
      phone: '080 4000 1234', altPhone: '98450 00123', email: 'hello@clearview.example',
      address: '12, 100 Feet Road, Bengaluru 560038', gstin: '', currency: 'INR', deliveryDays: 5,
    },
  }
}
