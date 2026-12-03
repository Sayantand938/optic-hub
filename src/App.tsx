import { useEffect } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { BookOpenText, CalendarClock, Contact, House, Sparkles, LayoutDashboard, Moon, ReceiptText, Settings as Cog, Stethoscope, Sun, TriangleAlert, Users } from 'lucide-react'
import { useStore } from './store'
import { useTheme } from './theme'
import { isoDate } from './utils'
import Home from './pages/Home'
import Dashboard from './pages/Dashboard'
import OrderBook from './pages/OrderBook'
import Appointments from './pages/Appointments'
import AppointmentForm from './pages/AppointmentForm'
import Customers from './pages/Customers'
import Orders from './pages/Orders'
import Consultants from './pages/Consultants'
import Settings from './pages/Settings'
import CustomerView from './pages/CustomerView'
import CustomerForm from './pages/CustomerForm'
import ConsultantForm from './pages/ConsultantForm'
import OrderForm from './pages/OrderForm'
import Invoice from './pages/Invoice'
import StaffList from './pages/StaffList'
import LensCatalogue from './pages/LensCatalogue'
import LensForm from './pages/LensForm'
import StaffForm from './pages/StaffForm'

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
  const today = isoDate()
  const atLab = data.orders.filter((o) => o.status === 'In Lab').length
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
          <Link to="/" className="brand-link" aria-label={`${data.settings.shopName}, home`}>
            <Logo />
            <div><b>{data.settings.shopName}</b><small>{data.settings.branch || 'Optical shop manager'}</small></div>
          </Link>
          {themeButton}
        </div>
        <nav aria-label="Main">
          {links.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <span className="nav-icon"><Icon aria-hidden="true" />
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
        {saveError && <p className="notice warn"><TriangleAlert aria-hidden="true" />Changes could not be saved in this browser. Export a backup from Settings.</p>}
        {/* The order wizard keeps its step in the address; changing step must not restart the page. */}
        <div className="page" key={location.pathname + (/^\/orders\/(new|[^/]+\/edit)$/.test(location.pathname) ? '' : location.search)}>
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
        </div>
      </main>
    </div>
  )
}
