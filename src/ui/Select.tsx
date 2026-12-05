import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { matches } from '../utils'
import { Check, ChevronDown, Search as SearchIcon, X, type LucideIcon } from 'lucide-react'

export interface SelectOption<T extends string> { value: T; label: string; hint?: string; icon?: LucideIcon; tone?: string }

/** A button under the list, such as "Add new customer"; it gets whatever was typed in the search box. */
export interface SelectAction { label: (query: string) => string; icon: LucideIcon; onSelect: (query: string) => void }

const SEARCH_FROM = 8 // lists this long get a search box

/**
 * Drop-down that matches the app. Opens as a list under the field on wide screens and as a bottom sheet on phones.
 * A hidden input carries `required`, so the browser still stops a form that is missing a value.
 */
export function Select<T extends string>({ label, value, options, onChange, placeholder = 'Select', required, className, searchable, action }: {
  label: string; value: T | ''; options: SelectOption<T>[]; onChange: (v: T) => void
  placeholder?: string; required?: boolean; className?: string
  /** Always show the search box (otherwise only for long lists). */
  searchable?: boolean
  action?: SelectAction
}) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const current = options.find((o) => o.value === value)
  const Icon = current?.icon

  return (
    <span className={'select ' + (className ?? '')}>
      <button ref={btn} type="button" className={'select-btn ' + (current?.tone ?? '') + (current ? '' : ' is-empty')}
        aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true) } }}>
        {Icon && <Icon className="select-icon" aria-hidden="true" />}
        <span className="select-value">{current?.label ?? placeholder}</span>
        {current?.hint && <span className="select-hint">{current.hint}</span>}
        <ChevronDown className="select-chev" aria-hidden="true" />
      </button>
      {required && (
        <input className="select-proxy" tabIndex={-1} aria-hidden="true" required value={value} onChange={() => {}}
          onFocus={() => btn.current?.focus()} />
      )}
      {open && <SelectPopup label={label} value={value} options={options} anchor={btn.current!} search={searchable} action={action}
        onPick={(v) => { onChange(v); setOpen(false) }} onClose={() => { setOpen(false); btn.current?.focus() }} />}
    </span>
  )
}

function SelectPopup<T extends string>({ label, value, options, anchor, search, action, onPick, onClose }: {
  label: string; value: T | ''; options: SelectOption<T>[]; anchor: HTMLElement; search?: boolean; action?: SelectAction
  onPick: (v: T) => void; onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const id = useId()
  const [query, setQuery] = useState('')
  const searchable = search || options.length >= SEARCH_FROM
  const q = query.trim().toLowerCase()
  const shown = q ? options.filter((o) => matches(`${o.label} ${o.hint ?? ''}`, q)) : options
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)))
  const sheet = matchMedia('(max-width: 720px)').matches

  // Desktop: sit under the field (or above it when there is no room). Phones: bottom sheet via CSS.
  const [pos, setPos] = useState<CSSProperties>({})
  useLayoutEffect(() => {
    ref.current?.showModal()
    if (sheet) return
    const r = anchor.getBoundingClientRect()
    const below = window.innerHeight - r.bottom
    const up = below < 280 && r.top > below
    setPos({ left: Math.min(r.left, window.innerWidth - Math.max(r.width, 240) - 8), width: Math.max(r.width, 240),
      ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
      maxHeight: (up ? r.top : below) - 16 })
  }, [anchor, sheet])

  useLayoutEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  function onKey(e: KeyboardEvent) {
    const last = shown.length - 1
    const move = { ArrowDown: 1, ArrowUp: -1, PageDown: 6, PageUp: -6 }[e.key]
    if (move) { e.preventDefault(); setActive((a) => Math.min(last, Math.max(0, a + move))) }
    else if (e.key === 'Home' && !searchable) { e.preventDefault(); setActive(0) }
    else if (e.key === 'End' && !searchable) { e.preventDefault(); setActive(last) }
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[active]) onPick(shown[active].value); else if (action) runAction() }
    else if (e.key === 'Tab') onClose()
  }

  const optionId = (i: number) => `${id}-o${i}`
  const runAction = () => { const q = query; onClose(); action?.onSelect(q) }
  const ActionIcon = action?.icon
  return createPortal(
    <dialog ref={ref} className={'select-pop' + (sheet ? ' sheet' : '')} style={pos} aria-label={label}
      onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }} onKeyDown={onKey}>
      <div className="select-body">
        {sheet && (
          <header>
            <span className="picker-handle" aria-hidden="true" />
            <h2>{label}</h2>
            <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X /></button>
          </header>
        )}
        {searchable && (
          <label className="select-search">
            <SearchIcon aria-hidden="true" />
            <input autoFocus type="search" placeholder={`Search ${label.replace(/\s*\*$/, '').toLowerCase()}`} value={query}
              role="combobox" aria-expanded="true" aria-controls={id} aria-activedescendant={shown[active] ? optionId(active) : undefined}
              onChange={(e) => { setQuery(e.target.value); setActive(0) }} />
          </label>
        )}
        <ul ref={list} id={id} role="listbox" aria-label={label} tabIndex={searchable ? -1 : 0} autoFocus={!searchable}
          aria-activedescendant={!searchable && shown[active] ? optionId(active) : undefined}>
          {shown.map((o, i) => {
            const OIcon = o.icon
            return (
              <li key={o.value || '_none'} id={optionId(i)} data-i={i} role="option" aria-selected={o.value === value}
                className={'select-opt ' + (o.tone ?? '') + (i === active ? ' active' : '')}
                onMouseMove={() => i !== active && setActive(i)} onClick={() => onPick(o.value)}>
                {OIcon && <OIcon className="select-icon" aria-hidden="true" />}
                <span className="select-opt-text"><span>{o.label}</span>{o.hint && <small>{o.hint}</small>}</span>
                {o.value === value && <Check className="select-check" aria-hidden="true" />}
              </li>
            )
          })}
          {shown.length === 0 && <li className="select-none" role="presentation">Nothing matches “{query}”</li>}
        </ul>
        {action && ActionIcon && (
          <button type="button" className="select-action" onClick={runAction}><ActionIcon aria-hidden="true" />{action.label(query.trim())}</button>
        )}
      </div>
    </dialog>,
    document.body,
  )
}
