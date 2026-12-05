import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../../api'
import { Empty, Field, KebabMenu, PageHeader, Search } from '../components'
import { Select } from '../Select'
import { matches, money } from '../../utils'
import type { LensProduct } from '../../types'
import { ask, showError, toast } from '../feedback'

const PAGE = 30
type Filter = { type: string; material: string; coating: string; index: string }

/** /lenses — the shop's lens price list. The order form picks lenses from here. */
export default function LensCatalogue() {
  const { data } = useStore()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>({ type: '', material: '', coating: '', index: '' })
  const [limit, setLimit] = useState(PAGE)
  const cur = data.settings.currency
  const price = (n: number) => money(n, cur).replace(/\.00$/, '')

  const choices = useMemo(() => {
    const distinct = (k: keyof Filter) => [...new Set(data.lenses.map((l) => l[k]))]
    return { type: distinct('type'), material: distinct('material'), coating: distinct('coating'), index: distinct('index').sort() }
  }, [data.lenses])

  const q = query.trim().toLowerCase()
  const rows = data.lenses
    .filter((l) => (Object.keys(filter) as (keyof Filter)[]).every((k) => !filter[k] || l[k] === filter[k]))
    .filter((l) => !q || matches(`${l.name} ${l.features} ${l.type} ${l.material} ${l.coating} ${l.index}`, q))

  async function remove(l: LensProduct) {
    if (await ask(`Remove ${l.name} from the catalogue? Orders that already use it keep their details.`))
      api.lenses.remove(l.id).then(() => toast('Lens removed.'), showError)
  }

  const filterField = (k: keyof Filter, label: string, all: string) => (
    <Field label={label}>
      <Select<string> label={label} value={filter[k]} placeholder={all}
        options={[{ value: '', label: all }, ...choices[k].map((v) => ({ value: v, label: v }))]}
        onChange={(v) => { setFilter((f) => ({ ...f, [k]: v })); setLimit(PAGE) }} />
    </Field>
  )

  return (
    <>
      <PageHeader title="Lens catalogue" icon={Sparkles} subtitle={`${data.lenses.length} lenses with MRP and selling price`}>
        <Link className="btn primary" to="/lenses/new"><Plus aria-hidden="true" />Add lens</Link>
      </PageHeader>
      <div className="toolbar">
        <Search placeholder="Search by name, brand or feature" value={query} onChange={(v) => { setQuery(v); setLimit(PAGE) }} />
      </div>
      <div className="lens-filters">
        {filterField('type', 'Type', 'All types')}
        {filterField('material', 'Material', 'All materials')}
        {filterField('coating', 'Coating', 'All coatings')}
        {filterField('index', 'Index', 'All indexes')}
      </div>
      <p className="muted lens-count">{rows.length} {rows.length === 1 ? 'lens' : 'lenses'}</p>
      {rows.length === 0 ? <Empty icon={Sparkles} text={data.lenses.length ? 'No lenses match. Change the search or filters.' : 'The catalogue is empty. Add your first lens.'} /> : (
        <ul className="cards records lens-cards" aria-label="Lenses">
          {rows.slice(0, limit).map((l) => (
            <li key={l.id} className="panel record lens-card">
              <header className="record-head">
                <div className="record-title"><b>{l.name}</b><small>{l.type}</small></div>
                <KebabMenu label={`Actions for ${l.name}`} items={[
                  { label: 'Edit', icon: Pencil, onSelect: () => navigate(`/lenses/${l.id}/edit`) },
                  { label: 'Delete', icon: Trash2, danger: true, onSelect: () => remove(l) },
                ]} />
              </header>
              <ul className="lens-tags" aria-label="Lens properties">
                <li>{l.material}</li>{l.coating !== 'None' && <li>{l.coating}</li>}<li>{l.index.replace(/ INDEX LENS$/, ' index')}</li>
              </ul>
              {l.features && <p className="lens-features">{l.features}</p>}
              <p className="product-prices lens-price">
                <b>{price(l.price)}</b>
                {l.mrp > l.price && <s>MRP {price(l.mrp)}</s>}
              </p>
            </li>
          ))}
        </ul>
      )}
      {rows.length > limit && (
        <button className="btn show-more" onClick={() => setLimit((n) => n + PAGE)}>
          Show {Math.min(PAGE, rows.length - limit)} more <span className="muted">({rows.length - limit} left)</span>
        </button>
      )}
    </>
  )
}
