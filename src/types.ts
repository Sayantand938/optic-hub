/** One row of lens powers with the visual acuity reached through it. */
export interface Lens { sph: string; cyl: string; axis: string; va: string }

/**
 * One eye. sph/cyl/axis/va are the distance (D) row. The near (N) row is not stored:
 * its SPH is distance SPH + ADD and its CYL and AXIS are the distance ones; only its VA is entered.
 */
export interface Eye extends Lens { add: string; nearVa: string; cl: Lens }

/** pd is the total; pdRight and pdLeft are the optional monocular values, all in mm. medicine is free text. */
export interface Prescription { right: Eye; left: Eye; pd: string; pdRight: string; pdLeft: string; medicine: string }

export const SALUTATIONS = ['Mr.', 'Mrs.', 'Ms.', 'Miss', 'Dr.', 'Master'] as const
export const GENDERS = ['Male', 'Female', 'Other'] as const
export const AGE_GROUPS = ['Under 13', '13–17', '18–30', '31–45', '46–60', 'Over 60'] as const
export const ROLES = ['Optometrist', 'Ophthalmologist'] as const
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export type Salutation = (typeof SALUTATIONS)[number]
export type Gender = (typeof GENDERS)[number]
export type AgeGroup = (typeof AGE_GROUPS)[number]
export type Role = (typeof ROLES)[number]

/** Contact details shared by customers and consultants. Empty string means not set yet. */
export interface Person {
  salutation: Salutation | ''; name: string; gender: Gender | ''; ageGroup: AgeGroup | ''
  phone: string; altPhone: string; email: string; city: string
}

export interface Customer extends Person {
  id: string; createdAt: string; prescription: Prescription; notes: string
}

export interface Consultant extends Person {
  id: string; role: Role; fee: number; days: string[]; active: boolean
}

export const ORDER_STATUSES = ['Pending', 'In Lab', 'Ready', 'Delivered', 'Cancelled'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

/** Frame details picked on the order form; they make up the frame's line on the bill. */
export interface FrameSpec { model: string; gender: string; material: string; size: string; shape: string; colour: string; warranty: string }

/** One line on the bill. A frame or lens picked from the product pickers also carries its MRP and a spec line. */
/** Money received towards an order. */
export interface Payment { id: string; date: string; amount: number; note: string }

export interface OrderItem {
  description: string; qty: number; price: number
  /** Set on frame and lens lines so their editors keep their place when lines are added or removed. */
  id?: string
  /** Frame and lens lines with the same set id form one eyewear (a frame with its lenses). */
  set?: string
  kind?: 'frame' | 'lens'; mrp?: number; specs?: string
  frame?: FrameSpec; lensId?: string
}

/** A lens in the shop's catalogue. price is the selling price. */
export interface LensProduct {
  id: string; type: string; name: string; material: string; coating: string; index: string
  mrp: number; price: number; features: string
}

export const FRAME_GENDERS = ['MEN', 'WOMEN', 'KIDS', 'UNISEX']
export const FRAME_MATERIALS = ['PLASTIC', 'TR90', 'PREMIUM THERMOPLASTIC TR100', 'SHELL', 'PREMIUM ACETATE', 'FULL RIM METAL',
  'SEMI-RIMLESS / SUPRA', 'RIMLESS / 3 PIECE', 'MIXED METAL-TR']
export const FRAME_SIZES = ['Small', 'Medium', 'Large', 'Oversized']
export const FRAME_SHAPES = ['SQUARE / RECTANGULAR', 'ROUND / OVAL / PANTO', 'CAT EYE / BUTTERFLY', 'HEXA / GEOMETRIC',
  'AVIATOR / DOUBLE BRIDGE', 'WRAP / SPORTY', 'CLUBMASTER / BROWLINE', 'WAYFARER']
export const FRAME_COLOURS = ['Gold', 'Rose Gold', 'Silver', 'Gunmetal', 'Transparent', 'White', 'Black', 'Brown', 'Tortoise', 'Blue', 'Red',
  'Maroon', 'Orange', 'Yellow', 'Beige', 'Pink', 'Purple', 'Violet', 'Green', 'Grey', 'Multi-Colour']
export const FRAME_WARRANTIES = ['3 MONTHS WARRANTY', '6 MONTHS WARRANTY', '1 YEAR WARRANTY', '1.5 YEARS WARRANTY']

export interface Order {
  id: string; number: number; customerId: string; consultantId: string
  date: string
  /** The day the order was handed over; empty until its status is Delivered. */
  deliveredOn: string
  items: OrderItem[]; discount: number
  taxRate: number
  /** Every payment towards the order: an advance when ordering, more later, the rest on delivery. */
  payments: Payment[]
  status: OrderStatus
  /** The shop's own order number: starts at 1, goes up by one, and can be changed by hand. `number` is the invoice number. */
  shopNo: number
  prescription: Prescription; notes: string
}

export interface Settings {
  shopName: string; branch: string; address: string; phone: string; altPhone: string; email: string; gstin: string; owner: string
  currency: string
}

/** Shop staff: the same personal details as a customer, plus their job and salary. salary is per month. */
export interface Staff extends Person {
  id: string; designation: string; salary: number; joinedOn: string; active: boolean; notes: string
}
export const DESIGNATIONS = ['Optician', 'Sales associate', 'Lens fitter', 'Receptionist', 'Accountant', 'Helper']

export const APPOINTMENT_STATUSES = ['Booked', 'Visited', 'No-show', 'Cancelled'] as const
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number]
export const APPOINTMENT_REASONS = ['Eye test', 'Contact lens fitting', 'Follow-up', 'Eye checkup']

/** A customer's visit to a consultant, booked for today or a later day. time is HH:MM, 24-hour. */
export interface Appointment {
  id: string; customerId: string; consultantId: string; date: string; time: string
  reason: string; status: AppointmentStatus; notes: string; createdAt: string
}

/** A new order that was left before it was saved. It gets its real number when it is saved as an order. */
export interface Draft extends Order { updatedAt: string }

export interface Data {
  customers: Customer[]; consultants: Consultant[]; staff: Staff[]; orders: Order[]; drafts: Draft[]; appointments: Appointment[]; lenses: LensProduct[]; settings: Settings
}
