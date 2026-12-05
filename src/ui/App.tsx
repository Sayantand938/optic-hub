import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { BookOpenText, CalendarClock, Contact, House, Sparkles, LayoutDashboard, Moon, ReceiptText, Settings as Cog, Stethoscope, Sun, TriangleAlert, Users } from 'lucide-react'
import { useStore } from './store'
import { useTheme } from './theme'
import { isoDate } from '../utils'
import Home from './pages/Home'

// Screens are loaded on their own, so the app starts faster; once it is idle, the rest are loaded in the background
// so opening any screen later is instant.
const loaders: (() => Promise<unknown>)[] = []
function page<T extends ComponentType>(load: () => Promise<{ default: T }>) {
  loaders.push(load)
  return lazy(load)
}
const Dashboard = page(() => import('./pages/Dashboard'))
const OrderBook = page(() => import('./pages/OrderBook'))
const Appointments = page(() => import('./pages/Appointments'))
const AppointmentForm = page(() => import('./pages/AppointmentForm'))
const Customers = page(() => import('./pages/Customers'))
const Orders = page(() => import('./pages/Orders'))
const Consultants = page(() => import('./pages/Consultants'))
const Settings = page(() => import('./pages/Settings'))
const CustomerView = page(() => import('./pages/CustomerView'))
const CustomerForm = page(() => import('./pages/CustomerForm'))
const ConsultantForm = page(() => import('./pages/ConsultantForm'))
const OrderForm = page(() => import('./pages/OrderForm'))
const Invoice = page(() => import('./pages/Invoice'))
const StaffList = page(() => import('./pages/StaffList'))
const LensCatalogue = page(() => import('./pages/LensCatalogue'))
const LensForm = page(() => import('./pages/LensForm'))
const StaffForm = page(() => import('./pages/StaffForm'))

const links = [
  ['/', 'Home', House], ['/dashboard', 'Dashboard', LayoutDashboard], ['/orders', 'Orders', ReceiptText],
  ['/order-book', 'Order book', BookOpenText], ['/appointments', 'Appointments', CalendarClock], ['/customers', 'Customers', Users],
  ['/consultants', 'Consultants', Stethoscope], ['/staff', 'Staff', Contact], ['/lenses', 'Lenses', Sparkles], ['/settings', 'Settings', Cog],
] as const

/** Spectacles mark: the frame draws itself in, the lenses catch a glint. */
function Logo() {
  return (
    <svg className="logo" viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="13" fill="var(--brand)" />
      <g fill="none" stroke="var(--on-brand)" strokeWidth="2.6" strokeLinecap="round">
        <circle className="logo-lens" cx="15.5" cy="26" r="7" pathLength={1} />
        <circle className="logo-lens" cx="32.5" cy="26" r="7" pathLength={1} style={{ animationDelay: '.15s' }} />
        <path className="logo-lens" d="M22.5 25c1-1.3 2-1.3 3 0M8.5 25 6 18m33.5 7L42 18" pathLength={1} style={{ animationDelay: '.3s' }} />
      </g>
      <path className="logo-glint" d="M12 23.5a4 4 0 0 1 3-2.5M29 23.5a4 4 0 0 1 3-2.5" fill="none" stroke="var(--on-brand)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export default function App() {
  const { data, saveError } = useStore()
  const { mode: theme, toggleMode: toggleTheme } = useTheme()
  const location = useLocation()
  const navigate = useNavigate()
  const today = isoDate()
  const atLab = data.orders.filter((o) => o.status === 'In Lab').length
  const ready = data.orders.filter((o) => o.status === 'Ready').length
  const bookedToday = data.appointments.filter((a) => a.date === today && a.status === 'Booked').length
  // Counts on the sidebar: orders ready for pickup, and today's appointments still to come.
  const badges: Record<string, number> = { '/orders': ready, '/appointments': bookedToday }

  useEffect(() => { window.scrollTo({ top: 0 }) }, [location.pathname])
  // Shortcuts: Ctrl/⌘+N new order, Ctrl/⌘+K or / search this page, Ctrl/⌘+, settings, Alt+1…9 the sections.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable=true]')
      const mod = e.ctrlKey || e.metaKey
      if (document.querySelector('dialog[open]')) return
      if (mod && e.key.toLowerCase() === 'n' && !e.shiftKey) { e.preventDefault(); navigate('/orders/new') }
      else if (mod && e.key === ',') { e.preventDefault(); navigate('/settings') }
      else if ((mod && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing && !mod)) {
        const search = document.querySelector<HTMLInputElement>('.page .search input')
        if (search) { e.preventDefault(); search.focus(); search.select() }
      } else if (e.altKey && !mod && /^Digit[1-9]$/.test(e.code)) {
        const link = links[Number(e.code.slice(5)) - 1]
        if (link) { e.preventDefault(); navigate(link[0]) }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])
  useEffect(() => {
    const preload = () => loaders.forEach((load) => void load())
    // WebKit (the macOS and Linux app) has no requestIdleCallback.
    const idle = typeof requestIdleCallback === 'function'
    const id = idle ? requestIdleCallback(preload, { timeout: 3000 }) : setTimeout(preload, 1500)
    return () => (idle ? cancelIdleCallback(id as number) : clearTimeout(id))
  }, [])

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
          <Link to="/" className="brand-link" aria-label={`${data.settings.shopName}, home`}>
            <Logo />
            <div><b>{data.settings.shopName}</b><small>{data.settings.branch || 'Optical shop manager'}</small></div>
          </Link>
          {themeButton}
        </div>
        <nav aria-label="Main">
          {links.map(([to, label, Icon], i) => (
            <NavLink key={to} to={to} end={to === '/'} title={i < 9 ? `${label} (Alt+${i + 1})` : `${label} (Ctrl+,)`}>
              <span className="nav-icon"><Icon aria-hidden="true" />
                {badges[to] ? <span className="nav-badge" aria-label={`${badges[to]} waiting`}>{badges[to]}</span> : null}
              </span>
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-card">
          <span className="pulse" aria-hidden="true" />
          <div>
            <b>{ready} ready for pickup</b>
            <small>{atLab ? `${atLab} at the lab` : 'Nothing at the lab'}</small>
          </div>
        </div>
      </aside>
      <main>
        {saveError && <p className="notice warn"><TriangleAlert aria-hidden="true" />Changes could not be saved. They are kept and will be saved with the next change; export a backup from Settings to be safe.</p>}
        {/* The order wizard keeps its step in the address; changing step must not restart the page. */}
        <div className="page" key={location.pathname + (/^\/orders\/(new|[^/]+\/edit)$/.test(location.pathname) ? '' : location.search)}>
          <Suspense fallback={<div className="page-loading" aria-label="Loading" />}>
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/order-book" element={<OrderBook />} />
            <Route path="/appointments" element={<Appointments />} />
            <Route path="/appointments/new" element={<AppointmentForm />} />
            <Route path="/appointments/:id/edit" element={<AppointmentForm />} />
            <Route path="/customers" element={<Customers />} />
            <Route path="/customers/new" element={<CustomerForm />} />
            <Route path="/customers/:id" element={<CustomerView />} />
            <Route path="/customers/:id/edit" element={<CustomerForm />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/orders/new" element={<OrderForm />} />
            <Route path="/orders/:id/edit" element={<OrderForm />} />
            <Route path="/orders/:id/invoice" element={<Invoice />} />
            <Route path="/consultants" element={<Consultants />} />
            <Route path="/consultants/new" element={<ConsultantForm />} />
            <Route path="/consultants/:id/edit" element={<ConsultantForm />} />
            <Route path="/staff" element={<StaffList />} />
            <Route path="/staff/new" element={<StaffForm />} />
            <Route path="/staff/:id/edit" element={<StaffForm />} />
            <Route path="/lenses" element={<LensCatalogue />} />
            <Route path="/lenses/new" element={<LensForm />} />
            <Route path="/lenses/:id/edit" element={<LensForm />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </div>
      </main>
    </div>
  )
}
