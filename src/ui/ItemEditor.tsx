import { useState } from 'react'
import { ArrowLeft, Check, Glasses, Save, Sparkles } from 'lucide-react'
import { FramePicker, LensPicker, Summary } from './ProductPickers'
import { money, uid } from '../utils'
import type { LensProduct, OrderItem } from '../types'

const EYEWEAR_STEPS = ['Frame', 'Lens', 'Check'] as const

/**
 * The order wizard's item page. An eyewear goes Frame → Lens → Check and is saved as a pair;
 * a frame or lens on its own is a single form. Nothing reaches the order until it is saved here.
 */
export function ItemEditor({ mode, title, frame: frame0, lens: lens0, item, catalogue, cur, step: asked, onStep, onBack, onSave, onCancel }: {
  mode: 'eyewear' | 'frame' | 'lens'; title: string
  /** An eyewear being changed: its current frame and lens. */
  frame?: OrderItem; lens?: OrderItem
  /** A frame or lens on its own being changed. */
  item?: OrderItem
  catalogue: LensProduct[]; cur: string
  /** The eyewear step, kept by the order page in the address so the phone's back gesture steps back. */
  step: number; onStep: (n: number) => void; onBack: () => void
  onSave: (items: OrderItem[]) => void; onCancel: () => void
}) {
  const [frame, setFrame] = useState(frame0)
  const [lens, setLens] = useState(lens0)
  // One set id for the pair, kept for the life of the page.
  const [set] = useState(() => frame0?.set ?? lens0?.set ?? uid())
  // Steps already reached can be revisited from the step list; a step can't be shown before the ones it needs.
  const reached = frame && lens ? 2 : frame ? 1 : 0
  const step = Math.min(asked, reached)
  const setStep = onStep

  if (mode !== 'eyewear') {
    const props = { key: mode, startOpen: true, item, cur, onSave: (it: OrderItem) => onSave([it]), onRemove: onCancel, onCancel,
      confirmLabel: item ? `Save ${mode}` : `Add ${mode}` }
    return (
      <section className="item-editor" aria-label={title}>
        <EditorHead title={title} onBack={onCancel} />
        {mode === 'frame' ? <FramePicker {...props} /> : <LensPicker {...props} catalogue={catalogue} />}
      </section>
    )
  }

  const total = (frame?.price ?? 0) + (lens?.price ?? 0)
  return (
    <section className="item-editor" aria-label={title}>
      <EditorHead title={title} onBack={step ? onBack : onCancel} backLabel={step ? `Back to ${EYEWEAR_STEPS[step - 1].toLowerCase()}` : 'Back to items'} />
      <ol className="mini-steps" aria-label="Eyewear steps">
        {EYEWEAR_STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" disabled={i > reached} aria-current={i === step ? 'step' : undefined}
              className={i < step ? 'done' : ''} onClick={() => setStep(i)}>
              <span aria-hidden="true">{i < step ? <Check /> : i + 1}</span>{s}
            </button>
          </li>
        ))}
      </ol>
      {step === 0 && (
        <FramePicker key="frame" startOpen inSet item={frame} cur={cur} confirmLabel="Next: lens"
          onSave={(f) => { setFrame({ ...f, set, qty: 1 }); setStep(1) }} onRemove={onCancel} onCancel={onCancel} />
      )}
      {step === 1 && (
        <LensPicker key="lens" startOpen inSet item={lens} catalogue={catalogue} cur={cur} confirmLabel="Next: check"
          onSave={(l) => { setLens({ ...l, set, qty: 1 }); setStep(2) }} onRemove={onCancel} onCancel={onCancel} />
      )}
      {step === 2 && frame && lens && (
        <div className="eyewear-check">
          <Summary item={frame} tag="Frame" icon={Glasses} cur={cur} onEdit={() => setStep(0)} />
          <Summary item={lens} tag="Lens" icon={Sparkles} cur={cur} onEdit={() => setStep(1)} />
          <p className="eyewear-check-total"><span>{title}</span><b>{money(total, cur)}</b></p>
          <div className="product-buttons">
            <button type="button" className="btn" onClick={onCancel}>Cancel</button>
            <button type="button" className="btn" onClick={onBack}>Back</button>
            <button type="button" className="btn primary" onClick={() => onSave([frame, lens])}><Save aria-hidden="true" />Save eyewear</button>
          </div>
        </div>
      )}
    </section>
  )
}

function EditorHead({ title, onBack, backLabel = 'Back to items' }: { title: string; onBack: () => void; backLabel?: string }) {
  return (
    <header className="item-editor-head">
      <button type="button" className="icon-btn" aria-label={backLabel} title={backLabel} onClick={onBack}><ArrowLeft aria-hidden="true" /></button>
      <h2>{title}</h2>
    </header>
  )
}
