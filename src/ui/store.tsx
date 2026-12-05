// The screens' read-only copy of the shop's records. It comes from the API and is fetched again after every
// change made through the API; screens never change it directly.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, onChange } from '../api'
import type { Data } from '../types'

interface Store { data: Data; saveError: boolean }
const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<Store | null>(null)

  useEffect(() => {
    let live = true
    const refresh = async () => {
      const [data, status] = await Promise.all([api.getData(), api.storageStatus()])
      if (live) setStore({ data, saveError: !status.saved })
    }
    void refresh()
    const stop = onChange(() => void refresh())
    return () => { live = false; stop() }
  }, [])

  // The first read is near-instant; nothing is shown until it arrives.
  if (!store) return null
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore must be used inside StoreProvider')
  return s
}
