import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type AnchorHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { cleanPhone, emptyEye, hueOf, initials, nearSph, pdTotal } from '../utils'
import { RxPicker, type RxKind } from './RxPicker'
import { Select } from './Select'
import { isDesktop, openExternal } from '../api'
import { ArrowLeft, Ban, CircleCheck, Copy, Eraser, SearchX, Clock, Eye as Eye_, FlaskConical, EllipsisVertical, Pill, Ruler, PackageCheck, Search as SearchIcon, X, type LucideIcon } from 'lucide-react'
import { AGE_GROUPS, GENDERS, SALUTATIONS, type Eye, type OrderStatus, type Person, type Prescription } from '../types'
import { ask } from './feedback'

export const STATUS_ICONS: Record<OrderStatus, LucideIcon> = {
  Pending: Clock, 'In Lab': FlaskConical, Ready: PackageCheck, Delivered: CircleCheck, Cancelled: Ban,
}
export const statusClass = (s: OrderStatus) => 'status ' + s.toLowerCase().replace(' ', '-')

export function PageHeader({ title, icon: Icon, subtitle, children }: { title: string; icon: LucideIcon; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="page-title">
        <span className="page-icon" aria-hidden="true"><Icon /></span>
        <Link to="/" className="icon-btn back-btn home-btn" aria-label="Back to home" title="Home"><ArrowLeft aria-hidden="true" /></Link>
        <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      </div>
      {children && <div className="actions">{children}</div>}
    </header>
  )
}

export function Avatar({ name, icon: Icon }: { name: string; icon?: LucideIcon }) {
  return (
    <span className="avatar" aria-hidden="true" style={{ '--h': hueOf(name) } as CSSProperties}>
      {Icon ? <Icon /> : initials(name)}
    </span>
  )
}

export function Chips<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; label: string
  options: { value: T; label: string; icon?: LucideIcon; count?: number; tone?: string }[]
}) {
  return (
    <div className="chips" role="radiogroup" aria-label={label}>
      {options.map(({ value: v, label: l, icon: Icon, count, tone }) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} className={'chip ' + (tone ?? '')} onClick={() => onChange(v)}>
          {Icon && <Icon aria-hidden="true" />}{l}{count !== undefined && <span className="chip-count">{count}</span>}
        </button>
      ))}
    </div>
  )
}

export function IconButton({ icon: Icon, label, onClick, danger, disabled }: {
  icon: LucideIcon; label: string; onClick: () => void; danger?: boolean; disabled?: boolean
}) {
  return (
    <button type="button" className={danger ? 'icon-btn danger' : 'icon-btn'} aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      <Icon aria-hidden="true" />
    </button>
  )
}

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={wide ? 'field wide' : 'field'}><span>{label}</span>{children}</label>
}

export function Search({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="search">
      <SearchIcon aria-hidden="true" />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape' && value) { e.preventDefault(); e.stopPropagation(); onChange('') } }} />
    </label>
  )
}

/**
 * "Show more" under a long list. It also loads the next page by itself as it scrolls into view, so a list
 * reads as one; the button stays for keyboards and screen readers.
 */
export function ShowMore({ shown, total, page, onMore }: { shown: number; total: number; page: number; onMore: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const more = useRef(onMore)
  more.current = onMore
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((entries) => { if (entries[0].isIntersecting) more.current() }, { rootMargin: '600px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [shown])
  if (total <= shown) return null
  return (
    <button ref={ref} type="button" className="btn show-more" onClick={onMore}>
      Show {Math.min(page, total - shown)} more <span className="muted">({total - shown} left)</span>
    </button>
  )
}

export function Empty({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return <div className="empty"><Icon aria-hidden="true" /><p>{text}</p></div>
}

/** Trial-lens convention: minus powers are marked red. */
export const powerClass = (v: string) => (v.trim().startsWith('-') ? 'minus' : '')

/** Cylinder axis on the standard 0–180° scale, counted anticlockwise from the right. */
export function AxisDial({ eye }: { eye: Eye }) {
  const deg = eye.axis.trim() === '' ? NaN : Number(eye.axis)
  const valid = Number(eye.cyl) !== 0 && deg >= 0 && deg <= 180
  const at = (a: number, r: number) => [40 + r * Math.cos((a * Math.PI) / 180), 40 - r * Math.sin((a * Math.PI) / 180)]
  return (
    <svg className="dial" viewBox="0 0 80 46" role="img" aria-label={valid ? `Axis ${deg} degrees` : 'No axis'}>
      <path d="M6 40 A34 34 0 0 1 74 40 Z" />
      {[0, 30, 60, 90, 120, 150, 180].map((a) => {
        const [x1, y1] = at(a, 29), [x2, y2] = at(a, 34)
        return <line key={a} className="tick" x1={x1} y1={y1} x2={x2} y2={y2} />
      })}
      {valid && <line className="needle" x1="40" y1="40" x2={at(deg, 32)[0]} y2={at(deg, 32)[1]} />}
      <circle cx="40" cy="40" r="2.5" />
    </svg>
  )
}

const RX_COLS = ['sph', 'cyl', 'axis', 'va'] as const
type RxCol = (typeof RX_COLS)[number]

/** The axis is typed, 0 to 180: a wheel of 181 values was slow to scroll. */
function AxisInput({ title, value, onChange }: { title: string; value: string; onChange: (v: string) => void }) {
  return (
    <input className="rx-cell rx-type" aria-label={title} inputMode="numeric" pattern="[0-9]*" maxLength={3} placeholder="–"
      value={value} onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 3))}
      onBlur={(e) => { const v = e.currentTarget.value; if (v) onChange(String(Math.min(180, Number(v)))) }} />
  )
}

/** One prescription cell: shows the value and opens the wheel picker when tapped (the axis is typed instead). */
function RxInput({ kind, title, value, onChange }: { kind: RxKind; title: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  if (kind === 'axis') return <AxisInput title={title} value={value} onChange={onChange} />
  const power = kind === 'sph' || kind === 'cyl' || kind === 'add'
  return (
    <>
      <button type="button" aria-label={`${title}: ${value || 'not set'}`} aria-haspopup="dialog"
        className={'rx-cell rx-pick' + (power ? ' ' + powerClass(value) : '') + (value ? '' : ' empty')} onClick={() => setOpen(true)}>
        {value || '–'}
      </button>
      {open && <RxPicker kind={kind} title={title} value={value} onDone={onChange} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Whether any power, VA or contact lens value is entered for the eye. */
const hasValues = (e: Eye) => [e.sph, e.cyl, e.axis, e.va, e.add, e.nearVa, e.cl.sph, e.cl.cyl, e.cl.axis, e.cl.va].some((v) => v.trim())

function EyeFields({ side, eye, onChange, copyFrom }: { side: 'right' | 'left'; eye: Eye; onChange: (e: Eye) => void; copyFrom?: Eye }) {
  const name = side === 'right' ? 'Right eye' : 'Left eye'
  async function clear() {
    if (await ask(`Clear every value for the ${name.toLowerCase()}?`)) onChange(emptyEye())
  }
  async function copy() {
    if (!copyFrom) return
    if (hasValues(eye) && !(await ask('Replace the left eye with the right eye\'s power?'))) return
    onChange(structuredClone(copyFrom))
  }
  const hasAdd = eye.add.trim() !== ''
  const near = nearSph(eye)
  return (
    <fieldset className="eye-rx">
      <legend><Eye_ aria-hidden="true" />{name} <span className="muted">({side === 'right' ? 'OD' : 'OS'})</span></legend>
      <div className="eye-actions">
        {copyFrom && (
          <button type="button" className="btn small" disabled={!hasValues(copyFrom)} onClick={copy}><Copy aria-hidden="true" />Same as right eye</button>
        )}
        <button type="button" className="btn small" disabled={!hasValues(eye)} onClick={clear}><Eraser aria-hidden="true" />Clear</button>
      </div>
      <div className="rx-grid">
        <span />
        {RX_COLS.map((c) => <span className="col" key={c}>{c.toUpperCase()}</span>)}

        <b title="Distance">D</b>
        {RX_COLS.map((c) => <RxInput key={c} kind={c} title={`${name} · Distance ${c.toUpperCase()}`} value={eye[c]} onChange={(v) => onChange({ ...eye, [c]: v })} />)}

        <b title="Near">N</b>
        <output className={'rx-cell derived ' + powerClass(near)} aria-label={`${name} near sph`}>{near || '–'}</output>
        <output className={'rx-cell derived ' + (hasAdd ? powerClass(eye.cyl) : '')} aria-label={`${name} near cyl`}>{hasAdd && eye.cyl ? eye.cyl : '–'}</output>
        <output className="rx-cell derived" aria-label={`${name} near axis`}>{hasAdd && eye.axis ? eye.axis : '–'}</output>
        <RxInput kind="nearVa" title={`${name} · Near VA`} value={eye.nearVa} onChange={(nearVa) => onChange({ ...eye, nearVa })} />

        <b title="Addition">ADD</b>
        <RxInput kind="add" title={`${name} · ADD`} value={eye.add} onChange={(add) => onChange({ ...eye, add })} />
        <span className="rx-hint">Near row = distance + ADD</span>

        <b title="Contact lens">CL</b>
        {RX_COLS.map((c) => <RxInput key={c} kind={c} title={`${name} · Contact lens ${c.toUpperCase()}`} value={eye.cl[c]} onChange={(v) => onChange({ ...eye, cl: { ...eye.cl, [c]: v } })} />)}
      </div>
    </fieldset>
  )
}

export function RxFields({ value, onChange }: { value: Prescription; onChange: (p: Prescription) => void }) {
  const both = pdTotal(value.pdRight, value.pdLeft)
  const setMono = (patch: Partial<Prescription>) => {
    const next = { ...value, ...patch }
    onChange({ ...next, pd: pdTotal(next.pdRight, next.pdLeft) || (both ? '' : next.pd) })
  }
  const mm = { inputMode: 'decimal', placeholder: '–', autoComplete: 'off', className: 'rx-cell' } as const
  return (
    <div className="rx-fields wide">
      <EyeFields side="right" eye={value.right} onChange={(right) => onChange({ ...value, right })} />
      <EyeFields side="left" eye={value.left} copyFrom={value.right} onChange={(left) => onChange({ ...value, left })} />
      <fieldset className="pd-rx">
        <legend><Ruler aria-hidden="true" />PD (mm)</legend>
        <div className="pd-grid">
          <label><span>Right</span><input {...mm} value={value.pdRight} onChange={(e) => setMono({ pdRight: e.target.value })} /></label>
          <label><span>Left</span><input {...mm} value={value.pdLeft} onChange={(e) => setMono({ pdLeft: e.target.value })} /></label>
          <label><span>Total</span>
            <input {...mm} className={'rx-cell' + (both ? ' derived' : '')} readOnly={!!both} value={both || value.pd}
              onChange={(e) => onChange({ ...value, pd: e.target.value })} />
          </label>
        </div>
        <p className="rx-hint">Enter the total, or each eye's PD and the total is worked out.</p>
      </fieldset>
      <fieldset className="medicine-rx">
        <legend><Pill aria-hidden="true" />Prescribe medicine</legend>
        <textarea aria-label="Prescribed medicine" rows={3} value={value.medicine}
          placeholder="Name, strength, dose, how often and for how long"
          onChange={(e) => onChange({ ...value, medicine: e.target.value })} />
      </fieldset>
    </div>
  )
}

/** Single choice shown as a row of buttons; a native radio group underneath, so it is keyboard and form friendly. */
export function Choice<T extends string>({ label, name, value, options, onChange, required, wide }: {
  label: string; name: string; value: T | ''; options: readonly T[]; onChange: (v: T) => void; required?: boolean; wide?: boolean
}) {
  return (
    <fieldset className={'choice' + (wide ? ' wide' : '')}>
      <legend>{label}</legend>
      <div>
        {options.map((o) => (
          <label key={o}>
            <input type="radio" name={name} value={o} checked={value === o} required={required} onChange={() => onChange(o)} />
            <span>{o}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export const PHONE = { type: 'tel', inputMode: 'tel', pattern: '\\+?[0-9]{7,15}', title: 'Use 7 to 15 digits, with an optional + at the start' } as const

/** Contact details shared by the customer and consultant forms. */
export function PersonFields({ value, onChange, idPrefix }: { value: Person; onChange: (patch: Partial<Person>) => void; idPrefix: string }) {
  return (
    <>
      <div className="name-row wide">
        <Field label="Salutation *">
          <Select label="Salutation" required value={value.salutation} options={SALUTATIONS.map((s) => ({ value: s, label: s }))}
            onChange={(salutation) => onChange({ salutation })} />
        </Field>
        <Field label="Name *"><input required autoFocus autoComplete="off" value={value.name} onChange={(e) => onChange({ name: e.target.value })} /></Field>
      </div>
      <Choice label="Gender *" name={idPrefix + '-gender'} required value={value.gender} options={GENDERS} onChange={(gender) => onChange({ gender })} />
      <Choice label="Age group *" name={idPrefix + '-age'} required value={value.ageGroup} options={AGE_GROUPS} onChange={(ageGroup) => onChange({ ageGroup })} />
      <Field label="Phone number *"><input required {...PHONE} value={value.phone} onChange={(e) => onChange({ phone: cleanPhone(e.target.value) })} /></Field>
      <Field label="Alternative phone number (optional)"><input {...PHONE} value={value.altPhone} onChange={(e) => onChange({ altPhone: cleanPhone(e.target.value) })} /></Field>
      <Field label="Email (optional)"><input type="email" value={value.email} onChange={(e) => onChange({ email: e.target.value })} /></Field>
      <Field label="City (optional)"><input autoComplete="address-level2" value={value.city} onChange={(e) => onChange({ city: e.target.value })} /></Field>
    </>
  )
}

/** "Female, adult" style summary of the optional profile fields. */
export const profileLine = (p: Person) => [p.gender, p.ageGroup && p.ageGroup.toLowerCase()].filter(Boolean).join(', ')

export interface MenuItem { label: string; icon: LucideIcon; onSelect: () => void; danger?: boolean }

/**
 * Three-dot (kebab) button that opens a small action menu.
 * The menu is portalled to <body> with fixed coordinates so scrolling tables and cards never clip it.
 * Keyboard: arrows move, Home/End jump, Escape closes and returns focus to the button.
 */
export function KebabMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [pos, setPos] = useState<{ top: number; right: number; up: boolean } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  const open = () => {
    const r = btn.current!.getBoundingClientRect()
    const up = r.bottom + items.length * 44 + 20 > window.innerHeight - 80
    setPos({ top: up ? r.top - 6 : r.bottom + 6, right: Math.max(8, window.innerWidth - r.right), up })
  }
  const close = (refocus = true) => {
    setPos(null)
    if (refocus) btn.current?.focus()
  }

  useEffect(() => {
    if (!pos) return
    menu.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus()
    const outside = (e: PointerEvent) => {
      const t = e.target as Node
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) setPos(null)
    }
    const dismiss = () => setPos(null)
    document.addEventListener('pointerdown', outside)
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [pos])

  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const all = [...(menu.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
    const i = all.indexOf(document.activeElement as HTMLElement)
    const go = (n: number) => { e.preventDefault(); all[(n + all.length) % all.length]?.focus() }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(all.length - 1)
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
    else if (e.key === 'Tab') setPos(null)
  }

  return (
    <>
      <button ref={btn} type="button" className={'icon-btn kebab' + (pos ? ' open' : '')} aria-label={label} title={label}
        aria-haspopup="menu" aria-expanded={!!pos} onClick={() => (pos ? close() : open())}>
        <EllipsisVertical aria-hidden="true" />
      </button>
      {pos && createPortal(
        <div ref={menu} role="menu" aria-label={label} className={'menu' + (pos.up ? ' up' : '')}
          style={{ top: pos.top, right: pos.right }} onKeyDown={onKey}>
          {items.map(({ label: l, icon: Icon, onSelect, danger }) => (
            <button key={l} type="button" role="menuitem" tabIndex={-1} className={'menu-item' + (danger ? ' danger' : '')}
              onClick={() => { close(); onSelect() }}>
              <Icon aria-hidden="true" />{l}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}

/** Read-only prescription summary for list cards: distance SPH / CYL / AXIS / ADD per eye, plus PD. */
export function RxPreview({ rx }: { rx: Prescription }) {
  const eyes = [['R', rx.right], ['L', rx.left]] as const
  const empty = eyes.every(([, e]) => !e.sph && !e.cyl && !e.axis && !e.add)
  const med = rx.medicine.trim() && <p className="rx-preview-med"><Pill aria-hidden="true" /><span>{rx.medicine}</span></p>
  if (empty) return <>{<p className="rx-preview-empty"><Eye_ aria-hidden="true" />No prescription recorded</p>}{med}</>
  const pd = pdTotal(rx.pdRight, rx.pdLeft) || rx.pd
  return (
    <>
    <table className="rx-preview">
      <caption className="sr-only">Prescription</caption>
      <thead><tr><th scope="col"><span className="sr-only">Eye</span></th><th scope="col">SPH</th><th scope="col">CYL</th><th scope="col">AXIS</th><th scope="col">ADD</th></tr></thead>
      <tbody>
        {eyes.map(([k, e]) => (
          <tr key={k}>
            <th scope="row">{k}</th>
            <td className={powerClass(e.sph)}>{e.sph || '–'}</td>
            <td className={powerClass(e.cyl)}>{e.cyl || '–'}</td>
            <td>{e.axis || '–'}</td>
            <td>{e.add || '–'}</td>
          </tr>
        ))}
      </tbody>
      {pd && <tfoot><tr><th scope="row">PD</th><td colSpan={4}>{pd} mm</td></tr></tfoot>}
    </table>
    {med}
    </>
  )
}

/**
 * Go back to where the person came from inside the app, or to `fallback` when the page was opened directly
 * (a bookmark, a refresh, a shared link) and there is no in-app history to return to.
 */
export function useGoBack(fallback: string) {
  const navigate = useNavigate()
  return () => ((window.history.state as { idx?: number } | null)?.idx ? navigate(-1) : navigate(fallback, { replace: true }))
}

/** Header for a full page that replaces a dialog: back arrow, title, optional actions. */
export function SubPageHeader({ title, subtitle, back, backLabel, onBack, children }: {
  title: ReactNode; subtitle?: ReactNode; back: string; backLabel: string; onBack?: () => void; children?: ReactNode
}) {
  const goBack = useGoBack(back)
  return (
    <header className="subpage-head no-print">
      <button type="button" className="icon-btn back-btn" aria-label={backLabel} title={backLabel} onClick={onBack ?? goBack}><ArrowLeft aria-hidden="true" /></button>
      <div className="subpage-title"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      {children && <div className="actions">{children}</div>}
    </header>
  )
}

/** Shown when an edit or invoice address points at a record that does not exist (deleted, or a stale link). */
export function NotFound({ what, back, backLabel }: { what: string; back: string; backLabel: string }) {
  return (
    <div className="empty panel">
      <SearchX aria-hidden="true" />
      <p>This {what} doesn't exist. It may have been deleted, or the link is out of date.</p>
      <Link className="btn" to={back}><ArrowLeft aria-hidden="true" />{backLabel}</Link>
    </div>
  )
}

/** A titled block of a page form. */
export function FormSection({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <section className="panel form-section">
      <h2><Icon aria-hidden="true" />{title}</h2>
      <div className="form">{children}</div>
    </section>
  )
}

/**
 * A link to another app: phone (tel:), SMS (sms:), email (mailto:), WhatsApp or the web.
 * In a browser it is an ordinary link; in the desktop app it opens through src/platform.ts.
 */
export function ExternalLink({ href, children, ...rest }: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'target'> & { href: string }) {
  const web = /^https?:/.test(href)
  return (
    <a href={href} {...rest} {...(web ? { target: '_blank', rel: 'noreferrer' } : {})}
      onClick={(e) => { if (isDesktop()) { e.preventDefault(); void openExternal(href) } }}>
      {children}
    </a>
  )
}
