import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Change, Snapshot, Storage } from './db'
import type { Customer, Data } from '../types'

/** Storage kept in memory, recording every batch it is asked to store. */
function memoryStorage(initial?: Snapshot) {
  const tables = new Map<string, Map<string, unknown>>()
  if (initial) {
    for (const [t, rows] of Object.entries(initial.collections)) tables.set(t, new Map((rows ?? []).map((r) => [(r as { id: string }).id, r])))
    tables.set('kv', new Map(Object.entries(initial.kv)))
  }
  const batches: Change[][] = []
  let failNext = false
  const storage: Storage = {
    kind: 'sqlite',
    async load() {
      const kv = Object.fromEntries(tables.get('kv') ?? [])
      const collections = Object.fromEntries([...tables].filter(([t]) => t !== 'kv').map(([t, rows]) => [t, [...rows.values()]]))
      return { collections, kv, fresh: !('settings' in kv) && !Object.values(collections).some((r) => r.length) }
    },
    async apply(changes) {
      if (failNext) { failNext = false; throw new Error('disk full') }
      batches.push(changes)
      for (const c of changes) {
        const rows = tables.get(c.table) ?? new Map()
        tables.set(c.table, rows)
        if (c.data === null) rows.delete(c.id)
        else rows.set(c.id, JSON.parse(JSON.stringify(c.data)))
      }
    },
  }
  return { storage, batches, failOnce: () => { failNext = true }, snapshot: () => storage.load() }
}

/** A fresh copy of the core (its records are module state), opened on the given storage. */
async function openCore(storage: Storage) {
  vi.resetModules()
  const db = await import('./db')
  const commands = await import('./commands')
  await db.init(storage)
  return { db, commands }
}

const customer = (patch: Partial<Customer> = {}): Customer => ({
  id: '', createdAt: '', salutation: '', name: 'Asha Rao', gender: '', ageGroup: '', phone: '98450 12345', altPhone: '',
  email: '', city: ' Mysuru ', notes: '',
  prescription: { right: { sph: '', cyl: '', axis: '', va: '', add: '', nearVa: '', cl: { sph: '', cyl: '', axis: '', va: '' } },
    left: { sph: '', cyl: '', axis: '', va: '', add: '', nearVa: '', cl: { sph: '', cyl: '', axis: '', va: '' } }, pd: '', pdRight: '', pdLeft: '', medicine: '' },
  ...patch,
})

describe('core records', () => {
  let mem: ReturnType<typeof memoryStorage>
  beforeEach(() => { mem = memoryStorage() })

  it('starts with sample data the first time and stores all of it', async () => {
    const { db } = await openCore(mem.storage)
    const d = db.read()
    expect(d.customers.length).toBeGreaterThan(0)
    expect(d.orders.length).toBeGreaterThan(0)
    const stored = mem.batches.flat()
    expect(stored.filter((c) => c.table === 'orders')).toHaveLength(d.orders.length)
    expect(stored.some((c) => c.table === 'kv' && c.id === 'settings')).toBe(true)
  })

  it('stores only the record that changed', async () => {
    const { db, commands } = await openCore(mem.storage)
    mem.batches.length = 0
    const saved = commands.save_customer({ customer: customer() })
    await db.flush()
    expect(saved.id).toBeTruthy()
    expect(saved.city).toBe('Mysuru')
    expect(mem.batches).toHaveLength(1)
    expect(mem.batches[0]).toEqual([{ table: 'customers', id: saved.id, data: saved }])
  })

  it('refuses invalid records with a message for the person', async () => {
    const { commands } = await openCore(mem.storage)
    expect(() => commands.save_customer({ customer: customer({ name: '  ' }) })).toThrow(commands.CoreError)
    expect(() => commands.save_customer({ customer: customer({ name: '  ' }) })).toThrow('Enter the customer\'s name.')
  })

  it('keeps the records read-only, so screens cannot change them by accident', async () => {
    const { db } = await openCore(mem.storage)
    const d = db.read() as Data
    expect(Object.isFrozen(d.customers)).toBe(true)
    expect(() => { (d.customers[0] as { name: string }).name = 'x' }).toThrow()
  })

  it('numbers a new order, removes its draft and updates the customer\'s prescription', async () => {
    const { db, commands } = await openCore(mem.storage)
    const c = commands.save_customer({ customer: customer() })
    const order = commands.new_order({ customerId: c.id })
    commands.save_draft({ order })
    expect(db.read().drafts.some((x) => x.id === order.id)).toBe(true)
    const rx = structuredClone(order.prescription)
    rx.right.sph = '-1.25'
    const before = Math.max(...db.read().orders.map((o) => o.number))
    const saved = commands.save_order({ order: { ...order, prescription: rx, items: [{ description: 'Frame', qty: 1, price: 1500 }] } })
    expect(saved.number).toBe(before + 1)
    expect(db.read().drafts.some((x) => x.id === order.id)).toBe(false)
    expect(db.read().customers.find((x) => x.id === c.id)!.prescription.right.sph).toBe('-1.25')
    expect(() => commands.save_order({ order: { ...order, id: 'other', shopNo: saved.shopNo, items: saved.items } })).toThrow(/already used/)
  })

  it('keeps changes that failed to store and stores them with the next change', async () => {
    const { db, commands } = await openCore(mem.storage)
    mem.failOnce()
    const a = commands.save_customer({ customer: customer({ name: 'First' }) })
    await db.flush()
    expect(db.isSaved()).toBe(false)
    const b = commands.save_customer({ customer: customer({ name: 'Second' }) })
    await db.flush()
    expect(db.isSaved()).toBe(true)
    const ids = mem.batches.at(-1)!.map((c) => c.id)
    expect(ids).toEqual(expect.arrayContaining([a.id, b.id]))
  })

  it('opens stored records again without rewriting them', async () => {
    const first = await openCore(mem.storage)
    first.commands.save_customer({ customer: customer() })
    await first.db.flush()
    const count = first.db.read().customers.length
    const again = memoryStorage(await mem.snapshot())
    const second = await openCore(again.storage)
    expect(second.db.read().customers).toHaveLength(count)
    expect(again.batches).toHaveLength(0)
  })

  it('imports a backup, replacing everything, and refuses a file that is not one', async () => {
    const { db, commands } = await openCore(mem.storage)
    const json = commands.export_data()
    commands.clear_records()
    expect(db.read().customers).toHaveLength(0)
    commands.import_data({ json })
    expect(db.read().customers.length).toBeGreaterThan(0)
    expect(() => commands.import_data({ json: '{"nope":1}' })).toThrow('That file is not a valid backup.')
  })

  it('remembers preferences per device', async () => {
    const { db } = await openCore(mem.storage)
    db.setPref('theme', 'dark')
    await db.flush()
    const again = await openCore(memoryStorage(await mem.snapshot()).storage)
    expect(again.db.getPref('theme', 'light')).toBe('dark')
  })
})

describe('upgrading older records', () => {
  it('maps the old age ranges to child, teenager, adult and senior citizen', async () => {
    const { normalize } = await import('./migrate')
    const { seed } = await import('./seed')
    const d = seed()
    const old = ['Under 13', '13–17', '31–45', 'Over 60', 'nonsense']
    const raw = { ...d, customers: d.customers.slice(0, 5).map((c, i) => ({ ...c, ageGroup: old[i] })) }
    expect(normalize(raw as Data).customers.map((c) => c.ageGroup)).toEqual(['Child', 'Teenager', 'Adult', 'Senior citizen', ''])
  })
})
