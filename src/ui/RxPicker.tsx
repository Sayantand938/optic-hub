import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { formatPower } from '../utils'

export type RxKind = 'sph' | 'cyl' | 'add' | 'axis' | 'va' | 'nearVa'

const ITEM = 40 // px height of one wheel row (short, so a swipe moves through more values); the wheel shows five
const DISTANCE_VA = ['6/5', '6/6', '6/9', '6/12', '6/18', '6/24', '6/36', '6/60', '<6/60', 'CF', 'HM', 'PL', 'NPL']
const NEAR_VA = ['N5', 'N6', 'N8', 'N10', 'N12', 'N18', 'N24', 'N36', 'N48']
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i))

interface Column { label: string; options: string[] }

/** The wheels for a kind of value, and the wheel positions for the current value. */
function setup(kind: RxKind, value: string): { cols: Column[]; parts: number[] } {
  const v = value.trim()
  if (kind === 'axis') {
    const n = Math.round(Number(v))
    return { cols: [{ label: 'Degrees', options: range(0, 180) }], parts: [v && !isNaN(n) ? Math.min(180, Math.max(0, n)) : 90] }
  }
  if (kind === 'va' || kind === 'nearVa') {
    const list = kind === 'va' ? DISTANCE_VA : NEAR_VA
    const up = v.toUpperCase()
    const options = up && !list.includes(up) ? [up, ...list] : list
    return { cols: [{ label: 'Visual acuity', options }], parts: [options.indexOf(up || (kind === 'va' ? '6/6' : 'N6'))] }
  }
  const max = kind === 'add' ? 4 : kind === 'cyl' ? 10 : 25
  const n = v === '' || isNaN(Number(v)) ? null : Number(v)
  const q = n === null ? 0 : Math.round(Math.abs(n) * 4)
  const cols: Column[] = [
    { label: 'Dioptres', options: range(0, max) },
    { label: 'Quarter dioptres', options: ['.00', '.25', '.50', '.75'] },
  ]
  const parts = [Math.min(Math.floor(q / 4), max), q % 4]
  if (kind === 'add') return { cols, parts } // ADD is always plus
  return { cols: [{ label: 'Sign', options: ['−', '+'] }, ...cols], parts: [n !== null && n > 0 ? 1 : 0, ...parts] }
}

function valueOf(kind: RxKind, cols: Column[], parts: number[]) {
  if (kind === 'axis' || kind === 'va' || kind === 'nearVa') return cols[0].options[parts[0]]
  const [sign, whole, quarter] = kind === 'add' ? [1, ...parts] : parts
  const n = (whole + quarter / 4) * (sign === 1 ? 1 : -1)
  return formatPower(String(n))
}

function Wheel({ col, index, onChange, autoFocus, wide }: { col: Column; index: number; onChange: (i: number) => void; autoFocus?: boolean; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const last = col.options.length - 1
  const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth') as ScrollBehavior
  const go = (i: number) => ref.current?.scrollTo({ top: Math.min(last, Math.max(0, i)) * ITEM, behavior: smooth() })

  // Follow index changes that did not come from scrolling this wheel (first open).
  useLayoutEffect(() => {
    const el = ref.current
    if (el && Math.round(el.scrollTop / ITEM) !== index) el.scrollTop = index * ITEM
  }, [index])

  function onKey(e: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[e.key]
    if (step) { e.preventDefault(); go(index + step) }
    else if (e.key === 'Home') { e.preventDefault(); go(0) }
    else if (e.key === 'End') { e.preventDefault(); go(last) }
    else if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.closest('form')?.requestSubmit() }
  }

  return (
    <div className={'wheel' + (wide ? ' wide' : '')}>
      <div ref={ref} className="wheel-list" role="listbox" aria-label={col.label} tabIndex={0} autoFocus={autoFocus}
        aria-activedescendant={`wheel-${col.label}-${index}`.replace(/\s/g, '-')} onKeyDown={onKey}
        onScroll={(e) => {
          const i = Math.min(last, Math.max(0, Math.round(e.currentTarget.scrollTop / ITEM)))
          if (i !== index) onChange(i)
        }}>
        {col.options.map((o, i) => (
          <div key={o} id={`wheel-${col.label}-${i}`.replace(/\s/g, '-')} role="option" aria-selected={i === index}
            className={'wheel-item' + (i === index ? ' on' : '')} onClick={() => go(i)}>{o}</div>
        ))}
      </div>
    </div>
  )
}

/** Bottom sheet (centred dialog on wide screens) with scroll wheels for one prescription value. */
export function RxPicker({ kind, title, value, onDone, onClose }: {
  kind: RxKind; title: string; value: string; onDone: (v: string) => void; onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [{ cols, parts: start }] = useState(() => setup(kind, value))
  const [parts, setParts] = useState(start)
  const [ready, setReady] = useState(false)
  const result = valueOf(kind, cols, parts)
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

  // The wheels mount only once the dialog is open, so they can scroll to their start position.
  useLayoutEffect(() => { ref.current?.showModal(); setReady(true) }, [])

  const finish = (v: string) => { onDone(v); ref.current?.close() }
  const powerTone = (kind === 'sph' || kind === 'cyl' || kind === 'add') && result.startsWith('-') ? ' minus' : ''

  // Portalled so its form is not nested in the page's form in the DOM.
  return createPortal(
    <dialog ref={ref} className="picker" aria-label={title} onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close() }}>
      <div className="picker-body">
        <span className="picker-handle" aria-hidden="true" />
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}><X /></button>
        </header>
        <p className="picker-hint">{touch ? 'Swipe up or down, or tap a value.' : 'Scroll, use the arrow keys, or click a value.'}</p>
        <form method="dialog" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); finish(result) }}>
          <div className="wheels">
            {ready && cols.map((c, i) => (
              <Wheel key={c.label} col={c} index={parts[i]} autoFocus={i === 0} wide={cols.length === 1}
                onChange={(n) => setParts((p) => p.map((x, j) => (j === i ? n : x)))} />
            ))}
          </div>
          <output className={'picker-value' + powerTone} aria-live="polite">{result}</output>
          <div className="picker-actions">
            <button type="button" className="btn" onClick={() => finish('')}>Clear</button>
            <button className="btn primary">Done</button>
          </div>
        </form>
      </div>
    </dialog>,
    document.body,
  )
}
