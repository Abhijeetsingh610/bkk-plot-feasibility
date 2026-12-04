import { useState } from 'react'
import { shapeArea } from '../engine/geom'
import type { Concept, Evaluation } from '../engine/types'
import { SourceLink, StatusChip } from './common'
import { fmtM2 } from './format'

interface Props {
  ev: Evaluation
  conceptId: string
  onSelect: (id: string) => void
}

export function ResultsPanel({ ev, conceptId, onSelect }: Props) {
  const tabs = [...ev.concepts.map((c) => ({ id: c.id, name: c.name, ok: true as const, c })), ...ev.unavailable.map((u) => ({ id: u.id, name: u.name, ok: false as const, u }))].sort((a, b) => a.name.localeCompare(b.name))
  const selected = ev.concepts.find((c) => c.id === conceptId)
  const missing = ev.unavailable.find((u) => u.id === conceptId)
  return (
    <aside className="panel right">
      {!ev.ok ? <section><h2>Results</h2><p className="hint">{ev.errors.join(' ')}</p></section> : (
        <>
          <section>
            <h2>What's allowed</h2>
            <div className="big-row">
              <div className="big"><span>FAR ceiling</span><b>{fmtM2(ev.caps.farGfa)}</b></div>
              <div className="big"><span>Binding limit</span><b>{fmtM2(ev.caps.gfaCap)}</b><em>{ev.caps.binding}</em></div>
            </div>
            <ul className="rules">
              {ev.rules.map((r) => (
                <li key={r.id}>
                  <div className="rule-head"><span>{r.label}</span><b>{r.value}</b></div>
                  {r.detail && <div className="rule-detail">{r.detail}</div>}
                  <div className="rule-foot"><SourceLink source={r.source} />{r.status !== 'info' && <StatusChip status={r.status} />}</div>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2>Concept designs</h2>
            <div className="tabs">
              {tabs.map((t) => (
                <button key={t.id} className={`tab ${t.id === conceptId ? 'on' : ''} ${t.ok ? `v-${t.c.verdict}` : 'gone'}`} onClick={() => onSelect(t.id)}>
                  <span>{t.name}</span>
                  <small>{t.ok ? `${fmtM2(t.c.gfa)} · ${t.c.height.toFixed(1)} m` : 'Does not fit'}</small>
                </button>
              ))}
            </div>
            {selected && <ConceptCard c={selected} plotArea={ev.plotArea} />}
            {!selected && missing && (
              <div className="gone-card">
                <h3>{missing.name} — not available</h3>
                <p>{missing.idea}</p>
                <p className="why"><b>Why:</b> {missing.reason}</p>
              </div>
            )}
          </section>
        </>
      )}
    </aside>
  )
}

function ConceptCard({ c, plotArea }: { c: Concept; plotArea: number }) {
  const [showFloors, setShowFloors] = useState(false)
  const scheduleTotal = c.floors.reduce((s, f) => s + f.area, 0)
  const geometryTotal = c.masses.reduce((s, m) => s + m.floors * shapeArea(m.shape), 0)
  const fails = c.checks.filter((x) => x.status === 'fail')
  const verify = c.checks.filter((x) => x.status === 'verify').length
  return (
    <div className="concept">
      <p className="idea">{c.idea}</p>
      <div className={`verdict v-${c.verdict}`}>
        {c.verdict === 'fail' ? `Fails: ${fails.map((f) => f.label).join(', ')}` : `Passes every computed rule · ${verify} item${verify === 1 ? '' : 's'} need verification`}
      </div>
      <div className="stats">
        <div><span>GFA</span><b>{fmtM2(c.gfa)}</b></div>
        <div><span>FAR</span><b>{c.far.toFixed(2)}</b></div>
        <div><span>Height</span><b>{c.height.toFixed(1)} m</b></div>
        <div><span>Floors</span><b>{c.floors.length}</b></div>
        <div><span>Footprint</span><b>{fmtM2(c.footprint)}</b></div>
        <div><span>Open space</span><b>{fmtM2(c.openSpace)}</b></div>
      </div>
      <div className="class-line">{c.classification.label}</div>

      <table className="checks">
        <thead><tr><th>Check</th><th>Measured</th><th>Limit</th><th>Status</th></tr></thead>
        <tbody>
          {c.checks.map((k) => (
            <tr key={k.id} className={`r-${k.status}`}>
              <td>{k.label}<div><SourceLink source={k.source} /></div></td>
              <td>{k.measured}</td>
              <td>{k.limit}{k.note && <div className="note">{k.note}</div>}</td>
              <td><StatusChip status={k.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>

      <button className="btn link" onClick={() => setShowFloors((v) => !v)}>{showFloors ? 'Hide' : 'Show'} floor schedule ({c.floors.length} floors)</button>
      {showFloors && (
        <table className="floors">
          <thead><tr><th>Level</th><th>Use</th><th>Slab z (m)</th><th>Plate</th><th>Cumulative</th></tr></thead>
          <tbody>
            {[...c.floors].reverse().map((f) => {
              const cum = c.floors.filter((g) => g.level <= f.level).reduce((s, g) => s + g.area, 0)
              return <tr key={f.level}><td>{f.level}</td><td>{f.use}</td><td>{f.z0.toFixed(1)}</td><td>{fmtM2(f.area)}</td><td>{fmtM2(cum)}</td></tr>
            })}
          </tbody>
        </table>
      )}
      <div className="recon">
        Reconciliation: floor schedule {fmtM2(scheduleTotal)} = geometry Σ(plate × floors) {fmtM2(geometryTotal)} = checklist GFA {fmtM2(c.gfa)} · FAR {(c.gfa / plotArea).toFixed(3)}
        {Math.abs(scheduleTotal - geometryTotal) > 0.5 || Math.abs(geometryTotal - c.gfa) > 0.5 ? <b className="bad"> — MISMATCH</b> : <b className="good"> ✓</b>}
      </div>
    </div>
  )
}
