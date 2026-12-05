// The screens' read-only copy of the shop's records. It comes from the API and is fetched again after every
// change made through the API; screens never change it directly.
//
// Alongside the records it keeps lookups (by id, a customer's orders…) built once per change, so lists of
// thousands of orders don't search every customer for every row.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, onChange } from '../api'
import type { Appointment, Consultant, Customer, Data, Order } from '../types'

export interface Index {
  customer: (id: string) => Customer | undefined
  consultant: (id: string) => Consultant | undefined
  /** A customer's orders, newest first. */
  ordersOf: (customerId: string) => readonly Order[]
  appointmentsOf: (customerId: string) => readonly Appointment[]
}

interface Store { data: Data; saveError: boolean; index: Index }
const Ctx = createContext<Store | null>(null)

const NONE: readonly never[] = Object.freeze([])

function group<T>(list: readonly T[], key: (x: T) => string) {
  const m = new Map<string, T[]>()
  for (const x of list) {
    const k = key(x)
    const g = m.get(k)
    if (g) g.push(x); else m.set(k, [x])
  }
  return m
}

function buildIndex(d: Data): Index {
  const customers = new Map(d.customers.map((c) => [c.id, c]))
  const consultants = new Map(d.consultants.map((c) => [c.id, c]))
  const orders = group([...d.orders].sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number), (o) => o.customerId)
  const appointments = group(d.appointments, (a) => a.customerId)
  return {
    customer: (id) => customers.get(id),
    consultant: (id) => consultants.get(id),
    ordersOf: (id) => orders.get(id) ?? NONE,
    appointmentsOf: (id) => appointments.get(id) ?? NONE,
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<Store | null>(null)

  useEffect(() => {
    let live = true
    const refresh = async () => {
      const [data, status] = await Promise.all([api.getData(), api.storageStatus()])
      if (live) setStore((s) => ({ data, saveError: !status.saved, index: s?.data === data ? s.index : buildIndex(data) }))
    }
    void refresh()
    const stop = onChange(() => void refresh())
    return () => { live = false; stop() }
  }, [])

  // The records are already open (main.tsx waits for them), so this is a single microtask.
  if (!store) return null
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore must be used inside StoreProvider')
  return s
}
