import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Tracks an element's rendered width so SVG text stays at its true size. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.getBoundingClientRect().width)
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

/** Animates a number from its previous value to the new one. */
export function useCountUp(target: number, ms = 900) {
  const [value, setValue] = useState(reduceMotion() ? target : 0)
  const from = useRef(value)
  useEffect(() => {
    if (reduceMotion()) { setValue(target); return }
    const start = performance.now(), a = from.current
    let raf = 0
    const tick = (now: number) => {
      // rAF timestamps can predate `start` on the first frame; clamp so the easing never goes negative.
      const t = Math.min(1, Math.max(0, (now - start) / ms))
      const v = a + (target - a) * (1 - (1 - t) ** 3)
      from.current = v
      setValue(v)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return value
}

export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const v = useCountUp(value)
  return <>{format(v)}</>
}

/** Round axis maximum and step for about four gridlines. */
function niceScale(v: number, n = 4) {
  if (v <= 0) return { max: n, step: 1 }
  const raw = v / n, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag
  return { max: step * Math.ceil(v / step), step }
}

export interface Point { key: string; label: string; full: string; value: number; sub?: string }

/** Single-series area chart with a crosshair tooltip. */
/**
 * Single-series area chart with a crosshair tooltip.
 * On narrow charts (phones) the plot gets a fixed width per day and scrolls sideways, so every date label stays readable;
 * the value axis stays pinned on the left and the view opens on the most recent days.
 */
export function AreaChart({ points, format, formatTick, title, height = 250 }: {
  points: Point[]; format: (n: number) => string; formatTick: (n: number) => string; title: string; height?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const scroller = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const gid = useId().replace(/:/g, '')
  const n = points.length
  const pad = { t: 14, r: 18, b: 28, l: 50 }

  // Narrow screens: give each point room for its own label and let the plot scroll.
  const narrow = width > 0 && width < 520
  const perPoint = n > 45 ? 40 : 56
  const plotWidth = narrow ? Math.max(width, pad.l + pad.r + (n - 1) * perPoint) : width
  const scrolls = plotWidth > width

  const iw = Math.max(1, plotWidth - pad.l - pad.r), ih = height - pad.t - pad.b
  const { max, step } = niceScale(Math.max(0, ...points.map((p) => p.value)))
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step)
  const x = (i: number) => pad.l + (n < 2 ? iw / 2 : (i / (n - 1)) * iw)
  const y = (v: number) => pad.t + ih - (v / max) * ih
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('')
  const area = `${line}L${x(n - 1).toFixed(1)},${pad.t + ih}L${x(0).toFixed(1)},${pad.t + ih}Z`
  const gap = n < 2 ? iw : iw / (n - 1)
  const every = Math.max(1, Math.ceil(52 / gap))
  const peak = points.reduce((b, p, i) => (p.value > points[b].value ? i : b), 0)
  const sig = points.map((p) => p.key).join()

  // Open on the latest days whenever the range or the width changes.
  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [sig, plotWidth])

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.round(((e.clientX - r.left - pad.l) / iw) * (n - 1))
    setHover(Math.max(0, Math.min(n - 1, i)))
  }
  const h = hover !== null ? points[hover] : null
  const anchor = (i: number) => (i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle')

  return (
    <div className={'chart' + (scrolls ? ' is-scrolling' : '')} ref={ref} style={{ height }}>
      {width > 0 && (
        <div className="chart-scroll" ref={scroller} tabIndex={scrolls ? 0 : undefined}
          aria-label={scrolls ? `${title}, scroll sideways for earlier days` : undefined} role={scrolls ? 'region' : undefined}>
          <div className="chart-plot" style={{ width: plotWidth, height }}>
            <svg width={plotWidth} height={height} role="img" aria-label={title}
              onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
              <defs>
                <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="var(--chart-1)" stopOpacity=".22" />
                  <stop offset="1" stopColor="var(--chart-1)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {ticks.map((t) => <line key={t} className={t ? 'grid' : 'axis'} x1={pad.l} x2={pad.l + iw} y1={y(t)} y2={y(t)} />)}
              {!scrolls && ticks.map((t) => (
                <text key={'t' + t} className="tick" x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end">{formatTick(t)}</text>
              ))}
              {points.map((p, i) => (i % every === 0 || i === n - 1) && (n - 1 - i >= every || i === n - 1) ? (
                <text key={p.key} className="tick" x={x(i)} y={height - 8} textAnchor={anchor(i)}>{p.label}</text>
              ) : null)}
              <g key={sig}>
                <path className="area-fill" d={area} fill={`url(#${gid})`} />
                <path className="area-line draw" d={line} pathLength={1} />
              </g>
              {points[peak].value > 0 && hover === null && (
                <g className="peak">
                  <circle cx={x(peak)} cy={y(points[peak].value)} r="4.5" />
                  <text x={x(peak)} y={y(points[peak].value) - 10} textAnchor={peak > n * 0.85 ? 'end' : peak < n * 0.15 ? 'start' : 'middle'}>{format(points[peak].value)}</text>
                </g>
              )}
              {h && hover !== null && (
                <g className="crosshair">
                  <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} />
                  <circle cx={x(hover)} cy={y(h.value)} r="5" />
                </g>
              )}
              <rect x={pad.l} y={pad.t} width={iw} height={ih} fill="transparent" />
            </svg>
            {h && hover !== null && (
              <div className="tooltip" style={{
                left: Math.min(Math.max(x(hover), pad.l + 60), plotWidth - 70), top: Math.max(0, y(h.value) - 12),
              }}>
                <span>{h.full}</span><b>{format(h.value)}</b>{h.sub && <small>{h.sub}</small>}
              </div>
            )}
          </div>
        </div>
      )}
      {scrolls && (
        <svg className="chart-yaxis" width={pad.l} height={height} aria-hidden="true">
          {ticks.map((t) => <text key={t} className="tick" x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end">{formatTick(t)}</text>)}
        </svg>
      )}
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>{points.map((p) => <tr key={p.key}><th>{p.full}</th><td>{format(p.value)}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

/** Tiny trend line for stat tiles. */
export function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(1, ...values), n = values.length
  const pts = values.map((v, i) => `${((i / Math.max(1, n - 1)) * 100).toFixed(2)},${(30 - (v / max) * 26).toFixed(2)}`)
  return (
    <svg className="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <path className="spark-fill" d={`M0,32L${pts.join('L')}L100,32Z`} />
      <path className="spark-line draw" d={`M${pts.join('L')}`} pathLength={1} />
    </svg>
  )
}

export interface Segment { key: string; label: string; value: number; tone: string; icon?: LucideIcon }

/** Part-to-whole ring, with a legend that carries identity (icon + label + count). */
export function Donut({ segments, centerLabel, format = String }: {
  segments: Segment[]; centerLabel: string; format?: (n: number) => string
}) {
  const [active, setActive] = useState<string | null>(null)
  const mid = useId().replace(/:/g, '')
  const total = segments.reduce((s, x) => s + x.value, 0)
  const R = 42, C = 2 * Math.PI * R, gap = segments.filter((s) => s.value).length > 1 ? 1.6 : 0
  let acc = 0
  const a = segments.find((s) => s.key === active)

  return (
    <div className="donut">
      <div className="donut-ring">
        <svg viewBox="0 0 100 100" role="img" aria-label={`${centerLabel}: ${segments.map((s) => `${s.label} ${s.value}`).join(', ')}`}>
          <mask id={mid}><circle className="sweep" cx="50" cy="50" r={R} pathLength={1} /></mask>
          <circle className="donut-track" cx="50" cy="50" r={R} />
          <g mask={`url(#${mid})`} transform="rotate(-90 50 50)">
            {segments.map((s) => {
              const len = total ? (s.value / total) * C : 0
              const el = len > 0 && (
                <circle key={s.key} cx="50" cy="50" r={R} className={'donut-seg' + (active && active !== s.key ? ' dim' : '')}
                  style={{ stroke: s.tone }} strokeDasharray={`${Math.max(0, len - gap)} ${C}`} strokeDashoffset={-acc}
                  onPointerEnter={() => setActive(s.key)} onPointerLeave={() => setActive(null)} />
              )
              acc += len
              return el
            })}
          </g>
        </svg>
        <div className="donut-center">
          <b>{format(a ? a.value : total)}</b>
          <span>{a ? a.label : centerLabel}</span>
        </div>
      </div>
      <ul className="legend">
        {segments.map(({ key, label, value, tone, icon: Icon }) => (
          <li key={key} className={active && active !== key ? 'dim' : ''} onPointerEnter={() => setActive(key)} onPointerLeave={() => setActive(null)}>
            <span className="swatch" style={{ background: tone }} />
            {Icon && <Icon aria-hidden="true" />}
            <span>{label}</span>
            <b>{format(value)}</b>
            <small>{total ? Math.round((value / total) * 100) : 0}%</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Horizontal bars, value at the tip. */
export function BarList({ rows, format }: { rows: { key: string; label: ReactNode; value: number; sub?: string }[]; format: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="barlist">
      {rows.map((r, i) => (
        <li key={r.key} title={`${typeof r.label === 'string' ? r.label : ''} ${format(r.value)}`}>
          <div className="barlist-head"><span>{r.label}</span><b>{format(r.value)}</b></div>
          <div className="barlist-track">
            <div className="barlist-bar" style={{ width: `${(r.value / max) * 100}%`, animationDelay: `${i * 80}ms` }} />
          </div>
          {r.sub && <small>{r.sub}</small>}
        </li>
      ))}
    </ul>
  )
}
