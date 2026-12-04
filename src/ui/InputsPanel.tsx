import type { AppState } from '../App'
import type { Evaluation } from '../engine/types'
import type { SiteData } from '../geo/siteData'
import { PRESETS } from '../geo/presets'
import { SourceLink, StatusChip } from './common'
import { fmtM2 } from './format'

interface Props {
  s: AppState
  ev: Evaluation
  data: SiteData
  inside: boolean
  /** Results hidden (plot outside the study area or crossing a mapped street). */
  blocked: boolean
  onPatch: (p: Partial<AppState>) => void
  onPreset: (id: string) => void
}

const ROW_MARKS = [9.9, 10, 16, 20.1, 29.9, 30]

export function InputsPanel({ s, ev, data, inside, blocked, onPatch, onPreset }: Props) {
  const hs = data.heightStats
  return (
    <aside className="panel left">
      <section>
        <h2>1 · Plot</h2>
        <div className="btn-row">
          {PRESETS.map((p) => (
            <button key={p.id} className="btn" onClick={() => onPreset(p.id)} title={p.note}>{p.label}</button>
          ))}
          <button className={`btn ${s.drawing ? 'btn-on' : ''}`} onClick={() => onPatch({ drawing: !s.drawing })}>{s.drawing ? 'Cancel drawing' : 'Draw new'}</button>
        </div>
        <p className="hint">Drag a corner to move it · drag a midpoint to add a corner · right-click a corner to delete it · click an edge to make it the road frontage (orange).</p>
        <div className="kv"><span>Plot area</span><b>{fmtM2(ev.plotArea)}</b></div>
        <div className="kv"><span>Frontage (edge {s.frontIdx + 1})</span><b>{ev.frontage.toFixed(1)} m</b></div>
      </section>

      <section>
        <h2>2 · Road</h2>
        <label className="field">
          <span>Right-of-way width (เขตทาง)</span>
          <span className="row-input">
            <input type="range" min={6} max={60} step={0.1} value={s.row} onChange={(e) => onPatch({ row: Number(e.target.value) })} />
            <input type="number" min={3} max={80} step={0.1} value={s.row} onChange={(e) => onPatch({ row: Number(e.target.value) })} />
            <span>m</span>
          </span>
        </label>
        <div className="btn-row small">
          {ROW_MARKS.map((v) => <button key={v} className={`btn ${s.row === v ? 'btn-on' : ''}`} onClick={() => onPatch({ row: v })}>{v}</button>)}
        </div>
        <p className="hint">Thresholds: 10 m (setback rule, high-rise access), 12/16/30 m (office tiers), 20 m (setback rule).</p>
      </section>

      <section>
        <h2>3 · Building type</h2>
        <div className="seg">
          <button className={s.type === 'condo' ? 'on' : ''} onClick={() => onPatch({ type: 'condo' })}>Condominium</button>
          <button className={s.type === 'office' ? 'on' : ''} onClick={() => onPatch({ type: 'office' })}>Office</button>
        </div>
        {s.type === 'office' && (
          <div className="sub">
            <label className="check">
              <input type="checkbox" checked={s.stationMode === 'rely'} onChange={(e) => onPatch({ stationMode: e.target.checked ? 'rely' : 'ignore' })} />
              <span>Rely on the 500 m station exception <em>(Needs verification)</em></span>
            </label>
            <label className="field">
              <span>Operating area as share of office GFA: <b>{Math.round(s.opShare * 100)}%</b></span>
              <input type="range" min={0.6} max={1} step={0.01} value={s.opShare} onChange={(e) => onPatch({ opShare: Number(e.target.value) })} />
            </label>
            <p className="hint">GZ56 ข้อ ๔ defines operating area as all space used for the business. 100% is the conservative default; a lower share is an assumption to verify.</p>
          </div>
        )}
      </section>

      <section>
        <h2>4 · Envelope shown</h2>
        <div className="seg three">
          <button className={s.envView === 'hr' ? 'on' : ''} onClick={() => onPatch({ envView: 'hr' })}>High-rise</button>
          <button className={s.envView === 'lr' ? 'on' : ''} onClick={() => onPatch({ envView: 'lr' })}>Low-rise</button>
          <button className={s.envView === 'none' ? 'on' : ''} onClick={() => onPatch({ envView: 'none' })}>Off</button>
        </div>
        {ev.ok && !blocked && s.envView !== 'none' && (
          <p className="hint">
            {ev.envelopes[s.envView].label}: footprint {fmtM2(ev.envelopes[s.envView].area)}, front {ev.envelopes[s.envView].front.toFixed(2)} m, sides {ev.envelopes[s.envView].side} m,
            {' '}{ev.envelopes[s.envView].frontHeight.toFixed(1)} m at the front line{ev.envelopes[s.envView].cap ? `, capped below ${ev.envelopes[s.envView].cap} m` : ', rising 2 m per metre deeper'}.
          </p>
        )}
      </section>

      <section>
        <h2>Site facts</h2>
        {!inside && <p className="hint">Site facts are measured only for plots inside the Charoen Nakhon study area.</p>}
        <ul className="facts">
          {inside && ev.site.map((f) => (
            <li key={f.id}>
              <div className="fact-head"><span>{f.label}</span><StatusChip status={f.status} /></div>
              <div className="fact-val">{f.value}</div>
              {f.note && <div className="fact-note">{f.note}</div>}
              {f.source && <SourceLink source={f.source} />}
            </li>
          ))}
        </ul>
      </section>

      <section className="legend">
        <h2>Map legend</h2>
        <div><i className="sw sw-measured" /> Neighbour height from data ({(hs.height ?? 0) + (hs.floors ?? 0)} buildings)</div>
        <div><i className="sw sw-est" /> Estimated height from footprint size ({hs.estimated ?? 0} buildings)</div>
        <div><i className="sw sw-env" /> Allowed envelope · <i className="sw sw-mass" /> Concept massing</div>
        <div><i className="sw sw-row" /> Road right-of-way (assumed)</div>
        <div><i className="sw sw-study" /> Study area: plots must sit inside it</div>
        <p className="hint">Footprints: Overture Maps (Google Open Buildings, OSM, Microsoft). Only 4.5% carry a real height or floor count.</p>
      </section>
    </aside>
  )
}
