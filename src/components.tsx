import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { formatAxis, formatPower, hueOf, initials, nearSph, pdTotal } from './utils'
import { Ban, CircleCheck, Clock, Eye as Eye_, FlaskConical, EllipsisVertical, Ruler, PackageCheck, Search as SearchIcon, X, type LucideIcon } from 'lucide-react'
import { AGE_GROUPS, GENDERS, SALUTATIONS, type Eye, type OrderStatus, type Person, type Prescription } from './types'

export const STATUS_ICONS: Record<OrderStatus, LucideIcon> = {
  Pending: Clock, 'In Lab': FlaskConical, Ready: PackageCheck, Delivered: CircleCheck, Cancelled: Ban,
}
export const statusClass = (s: OrderStatus) => 'status ' + s.toLowerCase().replace(' ', '-')

export function PageHeader({ title, icon: Icon, subtitle, children }: { title: string; icon: LucideIcon; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="page-title">
        <span className="page-icon" aria-hidden="true"><Icon /></span>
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

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow }
  }, [onClose])
  // Portalled to <body> so no page-level stacking context (like the page fade-in) can put the app bars above it.
  return createPortal(
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <span className="grabber" aria-hidden="true" />
        <div className="modal-head">
          <h2>{title}</h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        {children}
      </div>
    </div>,
    document.body,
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
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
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
const tidy: Record<RxCol | 'add', (v: string) => string> = {
  sph: formatPower, cyl: formatPower, add: formatPower, axis: formatAxis, va: (v) => v.trim().toUpperCase(),
}

/** One prescription cell. Tidies the value when the field is left, e.g. "-2" becomes "-2.00". */
function RxInput({ kind, label, value, onChange }: { kind: RxCol | 'add'; label: string; value: string; onChange: (v: string) => void }) {
  const power = kind === 'sph' || kind === 'cyl' || kind === 'add'
  return (
    <input aria-label={label} placeholder="–" autoComplete="off" spellCheck={false}
      inputMode={kind === 'axis' ? 'numeric' : undefined} maxLength={kind === 'va' ? 8 : 7}
      className={'rx-cell' + (power ? ' ' + powerClass(value) : '')} value={value}
      onChange={(e) => onChange(e.target.value)} onBlur={() => onChange(tidy[kind](value))} />
  )
}

function EyeFields({ side, eye, onChange }: { side: 'right' | 'left'; eye: Eye; onChange: (e: Eye) => void }) {
  const name = side === 'right' ? 'Right eye' : 'Left eye'
  const hasAdd = eye.add.trim() !== ''
  const near = nearSph(eye)
  return (
    <fieldset className="eye-rx">
      <legend><Eye_ aria-hidden="true" />{name} <span className="muted">({side === 'right' ? 'OD' : 'OS'})</span></legend>
      <div className="rx-grid">
        <span />
        {RX_COLS.map((c) => <span className="col" key={c}>{c.toUpperCase()}</span>)}

        <b title="Distance">D</b>
        {RX_COLS.map((c) => <RxInput key={c} kind={c} label={`${name} distance ${c}`} value={eye[c]} onChange={(v) => onChange({ ...eye, [c]: v })} />)}

        <b title="Near">N</b>
        <output className={'rx-cell derived ' + powerClass(near)} aria-label={`${name} near sph`}>{near || '–'}</output>
        <output className={'rx-cell derived ' + (hasAdd ? powerClass(eye.cyl) : '')} aria-label={`${name} near cyl`}>{hasAdd && eye.cyl ? eye.cyl : '–'}</output>
        <output className="rx-cell derived" aria-label={`${name} near axis`}>{hasAdd && eye.axis ? eye.axis : '–'}</output>
        <RxInput kind="va" label={`${name} near va`} value={eye.nearVa} onChange={(nearVa) => onChange({ ...eye, nearVa })} />

        <b title="Addition">ADD</b>
        <RxInput kind="add" label={`${name} add`} value={eye.add} onChange={(add) => onChange({ ...eye, add })} />
        <span className="rx-hint">Near row = distance + ADD</span>

        <b title="Contact lens">CL</b>
        {RX_COLS.map((c) => <RxInput key={c} kind={c} label={`${name} contact lens ${c}`} value={eye.cl[c]} onChange={(v) => onChange({ ...eye, cl: { ...eye.cl, [c]: v } })} />)}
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
      <EyeFields side="left" eye={value.left} onChange={(left) => onChange({ ...value, left })} />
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

const PHONE = { type: 'tel', inputMode: 'tel', pattern: '\\+?[0-9 \\-]{7,}', title: 'Use digits, with spaces or dashes if you like, and an optional + at the start' } as const

/** Contact details shared by the customer and consultant forms. */
export function PersonFields({ value, onChange, idPrefix }: { value: Person; onChange: (patch: Partial<Person>) => void; idPrefix: string }) {
  return (
    <>
      <div className="name-row wide">
        <Field label="Salutation *">
          <select required value={value.salutation} onChange={(e) => onChange({ salutation: e.target.value as Person['salutation'] })}>
            <option value="" disabled>Select</option>
            {SALUTATIONS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Name *"><input required autoFocus autoComplete="off" value={value.name} onChange={(e) => onChange({ name: e.target.value })} /></Field>
      </div>
      <Choice label="Gender *" name={idPrefix + '-gender'} required value={value.gender} options={GENDERS} onChange={(gender) => onChange({ gender })} />
      <Choice label="Age group *" name={idPrefix + '-age'} required value={value.ageGroup} options={AGE_GROUPS} onChange={(ageGroup) => onChange({ ageGroup })} />
      <Field label="Phone number *"><input required {...PHONE} value={value.phone} onChange={(e) => onChange({ phone: e.target.value })} /></Field>
      <Field label="Alternative phone number *"><input required {...PHONE} value={value.altPhone} onChange={(e) => onChange({ altPhone: e.target.value })} /></Field>
      <Field label="Email (optional)"><input type="email" value={value.email} onChange={(e) => onChange({ email: e.target.value })} /></Field>
      <Field label="City (optional)"><input autoComplete="address-level2" value={value.city} onChange={(e) => onChange({ city: e.target.value })} /></Field>
    </>
  )
}

/** "Female, 31–45" style summary of the optional profile fields. */
export const profileLine = (p: Person) => [p.gender, p.ageGroup && `age ${p.ageGroup.toLowerCase()}`].filter(Boolean).join(', ')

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
  if (empty) return <p className="rx-preview-empty"><Eye_ aria-hidden="true" />No prescription recorded</p>
  const pd = pdTotal(rx.pdRight, rx.pdLeft) || rx.pd
  return (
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
  )
}
