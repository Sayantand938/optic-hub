import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Mode = 'light' | 'dark'
/** Colour themes. light/dark are the accent swatches shown in Settings; the real tokens live in styles.css. */
export const ACCENTS = [
  { value: 'mono', label: 'Black & white', light: '#000000', dark: '#ffffff' },
  { value: 'cobalt', label: 'Cobalt', light: '#3048d9', dark: '#7088ff' },
  { value: 'emerald', label: 'Emerald', light: '#047857', dark: '#34d399' },
  { value: 'teal', label: 'Teal', light: '#0f766e', dark: '#2dd4bf' },
  { value: 'violet', label: 'Violet', light: '#6d28d9', dark: '#a78bfa' },
  { value: 'rose', label: 'Rose', light: '#be185d', dark: '#f472b6' },
  { value: 'amber', label: 'Amber', light: '#b45309', dark: '#fbbf24' },
] as const
export type Accent = (typeof ACCENTS)[number]['value']

const MODE_KEY = 'optical-shop-theme'
const ACCENT_KEY = 'optical-shop-accent'

interface Theme { mode: Mode; accent: Accent; setMode: (m: Mode) => void; setAccent: (a: Accent) => void; toggleMode: () => void }
const Ctx = createContext<Theme | null>(null)

/** Light/dark mode (defaults to the device setting) and colour theme (defaults to black & white), remembered per browser. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>(() =>
    (localStorage.getItem(MODE_KEY) as Mode | null) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  const [accent, setAccent] = useState<Accent>(() => {
    const saved = localStorage.getItem(ACCENT_KEY)
    return ACCENTS.find((a) => a.value === saved)?.value ?? 'mono'
  })

  useEffect(() => {
    document.documentElement.dataset.theme = mode
    localStorage.setItem(MODE_KEY, mode)
  }, [mode])
  useEffect(() => {
    document.documentElement.dataset.accent = accent
    localStorage.setItem(ACCENT_KEY, accent)
  }, [accent])

  const toggleMode = () => setMode((m) => (m === 'dark' ? 'light' : 'dark'))
  return <Ctx.Provider value={{ mode, accent, setMode, setAccent, toggleMode }}>{children}</Ctx.Provider>
}

export function useTheme() {
  const t = useContext(Ctx)
  if (!t) throw new Error('useTheme must be used inside ThemeProvider')
  return t
}
