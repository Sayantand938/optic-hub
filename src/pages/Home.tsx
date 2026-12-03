import { Link } from 'react-router-dom'
import {
  BadgeIndianRupee, BookOpenText, ChevronRight, ClipboardPlus, Contact, LayoutDashboard, MapPin, Phone, ReceiptText,
  Settings as Cog, Sparkles, Stethoscope, TriangleAlert, UserRound, UserRoundPlus, Users, type LucideIcon,
} from 'lucide-react'
import { useStore } from '../store'
import { greeting, isoDate } from '../utils'

interface Tile { to: string; label: string; note: string; icon: LucideIcon; alert?: string }

/** Line drawing of a pair of spectacles, used as a quiet watermark on the hero card. */
function Spectacles() {
  return (
    <svg className="hero-art" viewBox="0 0 200 90" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="52" cy="50" r="32" />
        <circle cx="148" cy="50" r="32" />
        <path d="M84 46c10-9 22-9 32 0M20 44 6 20M180 44l14-24" />
      </g>
    </svg>
  )
}

/** / — shop card and the menu of everything the app does. On phones this is the main navigation. */
export default function Home() {
  const { data } = useStore()
  const s = data.settings
  const today = isoDate()
  const open = data.orders.filter((o) => o.status === 'Pending' || o.status === 'In Lab')
  const overdue = open.filter((o) => o.dueDate < today).length
  const ready = data.orders.filter((o) => o.status === 'Ready').length
  const placedToday = data.orders.filter((o) => o.date === today).length
  const dueToday = open.filter((o) => o.dueDate === today).length
  const phones = [s.phone, s.altPhone].filter(Boolean)

  const groups: { title: string; tiles: Tile[] }[] = [
    {
      title: 'Orders',
      tiles: [
        data.drafts.length
          ? { to: '/orders', label: 'New order', note: `${data.drafts.length} ${data.drafts.length === 1 ? 'draft' : 'drafts'} to finish`, icon: ClipboardPlus }
          : { to: '/orders/new', label: 'New order', note: 'Start a bill', icon: ClipboardPlus },
        { to: '/orders', label: 'Orders', note: `${open.length} open, ${ready} ready`, icon: ReceiptText, alert: overdue ? `${overdue} overdue` : undefined },
        { to: '/order-book', label: 'Order book', note: `${placedToday} placed today`, icon: BookOpenText },
      ],
    },
    {
      title: 'People',
      tiles: [
        { to: '/customers', label: 'Customers', note: `${data.customers.length} on file`, icon: Users },
        { to: '/customers/new', label: 'Add customer', note: 'With prescription', icon: UserRoundPlus },
        { to: '/consultants', label: 'Consultants', note: `${data.consultants.filter((c) => c.active).length} active`, icon: Stethoscope },
        { to: '/staff', label: 'Staff', note: `${data.staff.filter((s) => s.active).length} working`, icon: Contact },
      ],
    },
    {
      title: 'Shop',
      tiles: [
        { to: '/lenses', label: 'Lens catalogue', note: `${data.lenses.length} lenses`, icon: Sparkles },
        { to: '/dashboard', label: 'Dashboard', note: 'Sales and charts', icon: LayoutDashboard },
        { to: '/settings', label: 'Settings', note: 'Shop, theme, backup', icon: Cog },
      ],
    },
  ]

  const stats = [
    { label: 'Placed today', value: placedToday, to: `/order-book?date=${today}` },
    { label: 'Due today', value: dueToday, to: `/order-book?date=${today}&by=delivery` },
    { label: 'Ready for pickup', value: ready, to: '/orders?status=Ready' },
  ]

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <Spectacles />
        <p className="hero-greet">
          {greeting()}, {new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}
        </p>
        <h1 id="hero-title">{s.shopName}</h1>
        {s.branch && <p className="hero-branch">{s.branch} branch</p>}
        <ul className="hero-facts">
          {s.address && <li><MapPin aria-hidden="true" /><span>{s.address}</span></li>}
          {phones.length > 0 && (
            <li><Phone aria-hidden="true" /><span>{phones.map((p, i) => (
              <span key={p}>{i > 0 && ' / '}<a className="num-text" href={`tel:${p.replace(/\s/g, '')}`}>{p}</a></span>
            ))}</span></li>
          )}
          {s.owner && <li><UserRound aria-hidden="true" /><span>{s.owner}</span></li>}
          {s.gstin && <li><BadgeIndianRupee aria-hidden="true" /><span>GSTIN <span className="num-text">{s.gstin}</span></span></li>}
        </ul>
        <div className="hero-stats">
          {stats.map((x) => (
            <Link key={x.label} to={x.to}><b>{x.value}</b><span>{x.label}</span></Link>
          ))}
        </div>
        {!s.address && !phones.length && (
          <Link className="hero-setup" to="/settings">Add your address and phone in Settings <ChevronRight aria-hidden="true" /></Link>
        )}
      </section>

      {groups.map((g) => (
        <section key={g.title} className="menu-group" aria-labelledby={`menu-${g.title}`}>
          <h2 id={`menu-${g.title}`}>{g.title}</h2>
          <ul className="menu-tiles">
            {g.tiles.map(({ to, label, note, icon: Icon, alert }) => (
              <li key={label}>
                <Link className="menu-tile panel" to={to}>
                  <span className="menu-tile-icon" aria-hidden="true"><Icon /></span>
                  <span className="menu-tile-text"><b>{label}</b><small>{note}</small></span>
                  {alert && <span className="menu-tile-alert"><TriangleAlert aria-hidden="true" />{alert}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
