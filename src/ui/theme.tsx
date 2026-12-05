import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '../api'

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

const MODE_KEY = 'theme'
const ACCENT_KEY = 'accent'

interface Theme { mode: Mode; accent: Accent; setMode: (m: Mode) => void; setAccent: (a: Accent) => void; toggleMode: () => void }
const Ctx = createContext<Theme | null>(null)

/** Light/dark mode (defaults to the device setting) and colour theme (defaults to black & white), remembered on this device. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>(() =>
    api.prefs.get<Mode | null>(MODE_KEY, null) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  const [accent, setAccent] = useState<Accent>(() => {
    const saved = api.prefs.get(ACCENT_KEY, 'mono')
    return ACCENTS.find((a) => a.value === saved)?.value ?? 'mono'
  })

  useEffect(() => {
    document.documentElement.dataset.theme = mode
    api.prefs.set(MODE_KEY, mode)
  }, [mode])
  useEffect(() => {
    document.documentElement.dataset.accent = accent
    api.prefs.set(ACCENT_KEY, accent)
  }, [accent])

  const toggleMode = () => setMode((m) => (m === 'dark' ? 'light' : 'dark'))
  return <Ctx.Provider value={{ mode, accent, setMode, setAccent, toggleMode }}>{children}</Ctx.Provider>
}

export function useTheme() {
  const t = useContext(Ctx)
  if (!t) throw new Error('useTheme must be used inside ThemeProvider')
  return t
}
