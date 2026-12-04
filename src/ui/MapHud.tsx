import type { Evaluation } from '../engine/types'
import type { EnvView } from '../map/MapView'
import { fmtM2 } from './format'

interface Props { ev: Evaluation; conceptId: string; envView: EnvView }

/** On-map summary so a screenshot of the 3D view carries its own numbers. */
export function MapHud({ ev, conceptId, envView }: Props) {
  const c = ev.concepts.find((x) => x.id === conceptId)
  const gone = ev.unavailable.find((x) => x.id === conceptId)
  const hrBlocked = ev.rules.some((r) => r.id === 'hr' && r.status === 'fail')
  const env = envView === 'none' ? null : ev.envelopes[envView]
  return (
    <div className="hud">
      {c && (
        <div className="hud-main">
          <b>{c.name}</b>
          <span>{fmtM2(c.gfa)} · {c.floors.length} floors · {c.height.toFixed(1)} m · FAR {c.far.toFixed(2)}</span>
          <span className={`hud-v v-${c.verdict}`}>{c.verdict === 'fail' ? 'Fails a rule' : c.verdict === 'verify' ? 'Passes computed rules · items need verification' : 'Passes'}</span>
        </div>
      )}
      {!c && gone && <div className="hud-main"><b>{gone.name}</b><span className="hud-v v-fail">Not available: {gone.reason}</span></div>}
      {env && (
        <div className="hud-env">
          Envelope: {env.label} · {fmtM2(env.area)} footprint
          {envView === 'hr' && hrBlocked && <b className="bad"> — not permitted here (road access)</b>}
        </div>
      )}
    </div>
  )
}
