import { computeEnvelope } from './envelope'
import { blockConcept, floorSchedule, type GenCtx, type GenResult, groundFootprint, towerConcept } from './concepts'
import { buildChecks } from './checks'
import { ensureCCW, frameFromEdge, ringArea, ringSelfIntersects, type Ring, toFrame } from './geom'
import {
  classify, FAR_MAX, HIGH_RISE_M, LOWRISE_SIDE_M, MR33_OFFSET_M, OFFICE_STATION_TIER, officeRoadTier, OSR_MIN, PERMEABLE_SHARE,
  planeHeight, RIVER_BAND_M, roadSetback, SPECIAL_LARGE_M2, STATION_RADIUS_M, TYPES,
} from './rules'
import { src } from './sources'
import type { Caps, Concept, Evaluation, Inputs, RuleRow, SiteFlag, Unavailable } from './types'

const m2 = (n: number) => `${Math.round(n).toLocaleString('en-US')} m²`

/** Make the ring counter-clockwise and keep the frontage pointing at the same physical edge. */
export function normalizePlot(ring: Ring, frontIdx: number): { plot: Ring; frontIdx: number } {
  if (ringArea(ring) >= 0) return { plot: ring, frontIdx }
  const n = ring.length
  return { plot: [...ring].reverse(), frontIdx: (n - 2 - frontIdx + 2 * n) % n }
}

export function validate(inp: Inputs): string[] {
  const errs: string[] = []
  const r = inp.plot
  if (r.length < 3) errs.push('The plot needs at least 3 corners.')
  else if (ringSelfIntersects(r)) errs.push('The plot outline crosses itself. Drag a corner to untangle it.')
  else if (Math.abs(ringArea(r)) < 100) errs.push('The plot is smaller than 100 m².')
  if (inp.frontIdx < 0 || inp.frontIdx >= r.length) errs.push('Pick the edge that faces the public road.')
  if (!(inp.row >= 3 && inp.row <= 80)) errs.push('Road right-of-way must be between 3 m and 80 m.')
  if (errs.length === 0) {
    const f = frameFromEdge(r, inp.frontIdx)
    const behind = ensureCCW(r).every((p) => toFrame(f, p)[1] >= -0.05)
    if (!behind) errs.push('Part of the plot lies on the road side of the frontage line. Pick an outer edge as the frontage (one public-road frontage is supported).')
  }
  return errs
}

function computeCaps(inp: Inputs, plotArea: number, frontage: number): Caps {
  const farGfa = FAR_MAX * plotArea
  if (inp.type === 'condo') return { farGfa, gfaCap: farGfa, binding: 'FAR 6 : 1' }
  const road = officeRoadTier(inp.row, frontage)
  const near = [inp.site.goldStationDistance, inp.site.btsStationDistance].some((d) => d !== null && d <= STATION_RADIUS_M)
  const stationCap = near ? OFFICE_STATION_TIER.cap : null
  const useStation = inp.stationMode === 'rely' && stationCap !== null && stationCap > road.cap
  const usedCap = useStation ? stationCap! : road.cap
  const opCapAsGfa = usedCap / inp.opShare
  const gfaCap = Math.min(farGfa, opCapAsGfa)
  return {
    farGfa,
    gfaCap,
    binding: opCapAsGfa < farGfa ? `office use cap (${useStation ? 'station' : 'road'} tier)` : 'FAR 6 : 1',
    office: { roadTier: road.label, roadCap: road.cap, stationCap, usedCap, basis: useStation ? 'station exception' : road.label, opShare: inp.opShare },
  }
}

const IDEAS = {
  block: { name: 'A · Mid-rise block', idea: 'Fill the 6 m-setback footprint; fewest floors.' },
  tower: { name: 'B · Podium + tower', idea: 'Two-floor podium, tower pushed to the back where the road plane is highest.' },
  low: { name: 'C · Low-rise (< 23 m)', idea: 'Stay under the high-rise and special-large thresholds: lighter setbacks, no MR33.' },
}

export function evaluate(raw: Inputs): Evaluation {
  const { plot, frontIdx } = normalizePlot(raw.plot, raw.frontIdx)
  const inp: Inputs = { ...raw, plot, frontIdx }
  const errors = validate(inp)
  const frame = frameFromEdge(plot.length >= 2 ? plot : [[0, 0], [1, 0]], Math.min(frontIdx, Math.max(0, plot.length - 1)))
  const plotArea = Math.abs(ringArea(plot))
  const frontage = frame.len
  const caps = computeCaps(inp, plotArea, frontage)
  const empty = { ok: false, errors, type: inp.type, plotArea, frontage, frame, caps, rules: [], site: [], concepts: [], unavailable: [] }
  if (errors.length) {
    const blank = computeEnvelope([[0, 0], [1, 0], [0, 1]], frameFromEdge([[0, 0], [1, 0], [0, 1]], 0), 0, inp.row, 'lr')
    return { ...empty, envelopes: { hr: blank, lr: blank } }
  }

  const tp = TYPES[inp.type]
  const hrEnv = computeEnvelope(plot, frame, frontIdx, inp.row, 'hr')
  const lrEnv = computeEnvelope(plot, frame, frontIdx, inp.row, 'lr')
  const gen: GenCtx = { plotArea, frame, row: inp.row, tp, gfaCap: caps.gfaCap, useLabel: inp.type === 'condo' ? 'Residential' : 'Office' }

  const concepts: Concept[] = []
  const unavailable: Unavailable[] = []
  const add = (key: keyof typeof IDEAS, mode: 'hr' | 'lr', r: GenResult) => {
    const meta = IDEAS[key]
    if (!r.ok) { unavailable.push({ id: key, ...meta, reason: r.reason }); return }
    const masses = r.value.masses
    const floors = floorSchedule(masses)
    const gfa = floors.reduce((s, f) => s + f.area, 0)
    const height = Math.max(...masses.map((x) => x.z1))
    const footprint = groundFootprint(masses)
    const cls = classify(height, gfa)
    const checks = buildChecks({ inputs: inp, plot, frame, plotArea, frontage, caps, gen }, masses, gfa, height, footprint, cls)
    const verdict = checks.some((c) => c.status === 'fail') ? 'fail' : checks.some((c) => c.status === 'verify') ? 'verify' : 'pass'
    concepts.push({ id: key, ...meta, mode, masses, floors, gfa, height, footprint, openSpace: plotArea - footprint, far: gfa / plotArea, classification: cls, checks, verdict })
  }
  add('block', 'hr', blockConcept(gen, hrEnv, 'maxFootprint', caps.gfaCap))
  add('tower', 'hr', towerConcept(gen, hrEnv))
  add('low', 'lr', blockConcept(gen, lrEnv, 'maxFloors', caps.gfaCap))

  return {
    ok: true, errors, type: inp.type, plotArea, frontage, frame, caps,
    rules: ruleRows(inp, plotArea, frontage, caps, hrEnv.front, lrEnv.front),
    site: siteFlags(inp),
    envelopes: { hr: hrEnv, lr: lrEnv },
    concepts, unavailable,
  }
}

function ruleRows(inp: Inputs, A: number, frontage: number, caps: Caps, hrFront: number, lrFront: number): RuleRow[] {
  const tp = TYPES[inp.type]
  const rs = roadSetback(inp.row)
  const rows: RuleRow[] = [
    { id: 'far', label: 'FAR ceiling', value: m2(caps.farGfa), detail: `${FAR_MAX} × plot ${m2(A)}. A ceiling on FAR-counted floor area, not a promised yield.`, status: 'info', source: src('far') },
  ]
  if (caps.office) {
    const o = caps.office
    rows.push({
      id: 'office', label: 'Office use cap (operating area)', value: m2(o.usedCap),
      detail: `Road tier: ${o.roadTier} → ${m2(o.roadCap)}. Station exception: ${o.stationCap ? `available (${m2(o.stationCap)}), ${inp.stationMode === 'rely' ? 'relied on — needs verification' : 'not relied on'}` : 'no station within 500 m'}. Operating area is ${Math.round(o.opShare * 100)}% of office GFA (assumption) → GFA cap ${m2(caps.gfaCap)}.`,
      status: o.basis === 'station exception' ? 'verify' : 'info', source: src('office'),
    })
  }
  rows.push(
    { id: 'binding', label: 'Binding floor-area limit', value: m2(caps.gfaCap), detail: caps.binding, status: 'info', source: caps.office && caps.binding.startsWith('office') ? src('office') : src('far') },
    { id: 'open', label: 'Open space', value: `≥ max(${OSR_MIN * 100}% GFA, ${tp.landOpenShare * 100}% plot)`, detail: `${tp.landOpenShare * 100}% of plot = ${m2(tp.landOpenShare * A)}; ${PERMEABLE_SHARE * 100}% of open space permeable and planted.`, status: 'info', source: src('osr') },
    { id: 'road', label: 'Road setback', value: `${rs.fromBoundary.toFixed(2)} m`, detail: rs.rule, status: 'info', source: src('roadsetback') },
    { id: 'plane', label: 'Road plane', value: `${planeHeight(inp.row, hrFront).toFixed(0)} m at the 6 m line`, detail: `H ≤ 2 × (ROW ${inp.row} m + depth). Rises 2 m per metre into the plot — a local limit at each face, not a building-wide cap. At the low-rise front line (${lrFront.toFixed(1)} m) it is ${planeHeight(inp.row, lrFront).toFixed(0)} m.`, status: 'info', source: src('plane') },
    { id: 'hr', label: 'High-rise / special large', value: `≥ ${HIGH_RISE_M} m or ≥ ${m2(SPECIAL_LARGE_M2)}`, detail: `Triggers ${MR33_OFFSET_M} m offsets on all sides, 6 m fire road, and road access: side ≥ 12 m on ROW ≥ 10 m. This plot: frontage ${frontage.toFixed(1)} m, ROW ${inp.row} m.`, status: frontage >= 12 && inp.row >= 10 ? 'verify' : 'fail', source: src('mr33-access') },
    { id: 'lowrise', label: 'Low-rise alternative', value: `< ${HIGH_RISE_M} m and < ${m2(SPECIAL_LARGE_M2)}`, detail: `Road setback ${rs.fromBoundary.toFixed(2)} m, ${LOWRISE_SIDE_M} m to neighbours (walls with openings).`, status: 'info', source: src('side') },
  )
  return rows
}

function siteFlags(inp: Inputs): SiteFlag[] {
  const s = inp.site
  const flags: SiteFlag[] = [
    { id: 'parcel', label: 'Parcel boundary', value: 'Provisional — drawn on the map, not a title-deed survey', status: 'verify' },
    { id: 'zone', label: 'Zone / subzone', value: 'ย.8 (ย.8-18 along Charoen Nakhon)', status: 'verify', source: src('subzone'), note: 'Secondary source; BMA land-use map was unreachable.' },
    { id: 'row', label: 'Road right-of-way', value: `${inp.row} m (user input)`, status: 'verify', source: src('row-src'), note: 'Legal ROW (เขตทาง) needs BMA records or survey. 30 m default is a design/paved width.' },
    {
      id: 'station', label: 'Mass-transit station within 500 m',
      value: `Gold Line ${s.goldStationDistance === null ? '?' : `${Math.round(s.goldStationDistance)} m`} · BTS ${s.btsStationDistance === null ? '?' : `${Math.round(s.btsStationDistance)} m`}`,
      status: 'verify', source: src('station37'), note: 'Measured to station POIs, not platform edges. Whether the Gold Line monorail counts as "รถไฟฟ้าขนส่งมวลชน" is unconfirmed.',
    },
    { id: 'river', label: 'Distance to Chao Phraya', value: s.riverDistance === null ? 'Unknown' : `${Math.round(s.riverDistance)} m`, status: s.riverDistance !== null && s.riverDistance > RIVER_BAND_M + 10 ? 'pass' : 'verify', source: src('river'), note: 'River edge from Overture water polygon.' },
    { id: 'overlay', label: 'Overlays (ล.2/ล.3, heritage)', value: 'Not checked', status: 'verify', source: src('overlay') },
  ]
  if (s.otherRoadEdges.length > 0) flags.push({ id: 'corner', label: 'Corner / second frontage', value: `${s.otherRoadEdges.length} other edge(s) run along a mapped road`, status: 'review', note: 'Only one frontage is modelled. Corner plots and plots between two roads use different height rules (MR55 ข้อ ๔๕–๔๖) — review.' })
  if (!s.frontageNearRoad) flags.push({ id: 'front-road', label: 'Frontage edge', value: 'No mapped road along the chosen edge', status: 'review', note: 'Check that this edge really faces a public road.' })
  return flags
}
