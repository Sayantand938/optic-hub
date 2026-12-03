import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { LayoutDashboard, Moon, ReceiptText, Settings as Cog, Stethoscope, Sun, TriangleAlert, Users } from 'lucide-react'
import { useStore } from './store'
import { isoDate } from './utils'
import Dashboard from './pages/Dashboard'
import Customers from './pages/Customers'
import Orders from './pages/Orders'
import Consultants from './pages/Consultants'
import Settings from './pages/Settings'

const links = [
  ['/', 'Dashboard', LayoutDashboard], ['/orders', 'Orders', ReceiptText], ['/customers', 'Customers', Users],
  ['/consultants', 'Consultants', Stethoscope], ['/settings', 'Settings', Cog],
] as const

type Theme = 'light' | 'dark'
const THEME_KEY = 'optical-shop-theme'

function useTheme() {
  const [theme, setTheme] = useState<Theme>(() =>
    (localStorage.getItem(THEME_KEY) as Theme | null) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(THEME_KEY, theme)
  }, [theme])
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))] as const
}

/** Spectacles mark: the frame draws itself in, the lenses catch a glint. */
function Logo() {
  return (
    <svg className="logo" viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="13" fill="var(--brand)" />
      <g fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round">
        <circle className="logo-lens" cx="15.5" cy="26" r="7" pathLength={1} />
        <circle className="logo-lens" cx="32.5" cy="26" r="7" pathLength={1} style={{ animationDelay: '.15s' }} />
        <path className="logo-lens" d="M22.5 25c1-1.3 2-1.3 3 0M8.5 25 6 18m33.5 7L42 18" pathLength={1} style={{ animationDelay: '.3s' }} />
      </g>
      <path className="logo-glint" d="M12 23.5a4 4 0 0 1 3-2.5M29 23.5a4 4 0 0 1 3-2.5" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export default function App() {
  const { data, saveError } = useStore()
  const [theme, toggleTheme] = useTheme()
  const location = useLocation()
  const today = isoDate()
  const overdue = data.orders.filter((o) => (o.status === 'Pending' || o.status === 'In Lab') && o.dueDate < today).length
  const ready = data.orders.filter((o) => o.status === 'Ready').length

  useEffect(() => { window.scrollTo({ top: 0 }) }, [location.pathname])

  const ThemeIcon = theme === 'dark' ? Sun : Moon
  const themeButton = (
    <button type="button" className="icon-btn theme-btn" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} title="Toggle theme">
      <ThemeIcon key={theme} aria-hidden="true" />
    </button>
  )

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <Logo />
          <div><b>{data.settings.shopName}</b><small>Optical shop manager</small></div>
          {themeButton}
        </div>
        <nav aria-label="Main">
          {links.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <span className="nav-icon"><Icon aria-hidden="true" />
                {to === '/orders' && overdue > 0 && <span className="nav-badge" aria-label={`${overdue} overdue`}>{overdue}</span>}
              </span>
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-card">
          <span className="pulse" aria-hidden="true" />
          <div>
            <b>{ready} ready for pickup</b>
            <small>{overdue ? `${overdue} overdue at the lab` : 'Nothing overdue at the lab'}</small>
          </div>
        </div>
      </aside>
      <main>
        {saveError && <p className="notice warn"><TriangleAlert aria-hidden="true" />Changes could not be saved in this browser. Export a backup from Settings.</p>}
        <div className="page" key={location.pathname}>
          <Routes location={location}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/customers" element={<Customers />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/consultants" element={<Consultants />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  )
}
