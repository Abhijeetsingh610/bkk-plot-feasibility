import { ARC_TOL, boolOp, depthRange, minEdgeDistance, type Frame, type Ring, type Shape } from './geom'

/** Measurement tolerance: arc polygonisation (ARC_TOL) plus rounding; far below survey precision. */
const GEOM_TOL = ARC_TOL + 0.03
import { sideEdges } from './envelope'
import {
  type Classification, FAR_MAX, LOWRISE_SIDE_M, MR33_MIN_FRONTAGE_M, MR33_MIN_ROW_LARGE_M, MR33_MIN_ROW_M, MR33_OFFSET_M,
  HIGH_RISE_M, OFFICE_ABSOLUTE_MAX, PERMEABLE_SHARE, planeHeight, RIVER_BAND_M, roadSetback, SPECIAL_LARGE_M2, TYPES,
} from './rules'
import { src } from './sources'
import type { Caps, Check, Inputs, Mass } from './types'
import { openRequired, type GenCtx } from './concepts'

const m2 = (n: number) => `${Math.round(n).toLocaleString('en-US')} m²`
const m = (n: number, d = 1) => `${n.toFixed(d)} m`

export interface CheckCtx {
  inputs: Inputs
  plot: Ring
  frame: Frame
  plotArea: number
  frontage: number
  caps: Caps
  gen: GenCtx
}

export function buildChecks(c: CheckCtx, masses: Mass[], gfa: number, height: number, footprint: number, cls: Classification): Check[] {
  const { inputs, plotArea } = c
  const tp = TYPES[inputs.type]
  const out: Check[] = []
  const hr = cls.highRise || cls.specialLarge

  // 1. Use
  if (inputs.type === 'condo') {
    out.push({ id: 'use', label: 'Permitted use in ย.8', measured: 'Residential condominium', limit: 'Not on the ย.8 prohibited list', status: 'pass', source: src('use') })
  } else {
    const o = c.caps.office!
    const op = gfa * o.opShare
    const needsStation = op > o.roadCap + 1e-6
    const status = op > OFFICE_ABSOLUTE_MAX + 1e-6 || op > o.usedCap + 1e-6 ? 'fail' : needsStation ? 'verify' : 'pass'
    out.push({
      id: 'use', label: 'Office operating area (use tier)', measured: `${m2(op)} (${Math.round(o.opShare * 100)}% of ${m2(gfa)} GFA)`,
      limit: needsStation ? `≤ ${m2(o.usedCap)} — station exception (road alone allows ${m2(o.roadCap)})` : `≤ ${m2(o.roadCap)} — ${o.roadTier}`,
      status, source: src('office'),
      note: needsStation ? 'Relies on the station exception: whether the Gold Line counts as mass transit, and the platform distance, need verification.' : undefined,
    })
  }

  // 2. FAR
  out.push({ id: 'far', label: 'Floor area ratio', measured: `${m2(gfa)} (FAR ${(gfa / plotArea).toFixed(2)})`, limit: `≤ ${m2(FAR_MAX * plotArea)} (FAR ${FAR_MAX})`, status: gfa <= FAR_MAX * plotArea + 1e-6 ? 'pass' : 'fail', source: src('far') })

  // 3. Open space (OSR and land share, whichever is larger)
  const open = plotArea - footprint
  const req = openRequired(c.gen, gfa)
  const osrPart = 0.05 * gfa
  out.push({
    id: 'open', label: 'Unroofed open space', measured: `${m2(open)} (${((open / plotArea) * 100).toFixed(1)}% of plot)`,
    limit: `≥ ${m2(req)} = max(5% × GFA ${m2(osrPart)}, ${tp.landOpenShare * 100}% × plot ${m2(tp.landOpenShare * plotArea)})`,
    status: open >= req - 1e-6 ? 'pass' : 'fail', source: osrPart >= tp.landOpenShare * plotArea ? src('osr') : src('landopen'),
  })
  out.push({ id: 'permeable', label: 'Permeable planted area', measured: 'Depends on landscape design', limit: `≥ ${m2(PERMEABLE_SHARE * Math.max(req, open))} (50% of open space)`, status: 'verify', source: src('osr'), note: 'Space exists; surface treatment is a design decision.' })

  // 4. Classification
  out.push({ id: 'class', label: 'Building classification', measured: `${m(height)} tall, ${m2(gfa)}`, limit: 'High-rise ≥ 23 m · special large ≥ 10,000 m²', status: 'info', source: src('hr-def'), note: cls.label })

  // 5. Setbacks, measured from the geometry
  const all: Shape = masses.slice(1).reduce((acc, x) => boolOp(acc, x.shape, 'union'), masses[0].shape)
  const [tFront] = depthRange(all, c.frame)
  const rs = roadSetback(inputs.row)
  const frontReq = hr ? Math.max(MR33_OFFSET_M, rs.fromBoundary) : rs.fromBoundary
  out.push({ id: 'front', label: 'Front setback from road boundary', measured: m(tFront, 2), limit: `≥ ${m(frontReq, 2)}${hr ? ' (MR33: 6 m)' : ` (${rs.rule})`}`, status: tFront >= frontReq - GEOM_TOL ? 'pass' : 'fail', source: hr ? src('mr33-offset') : src('roadsetback') })
  const sideD = minEdgeDistance(sideEdges(c.plot, inputs.frontIdx), all)
  const sideReq = hr ? MR33_OFFSET_M : LOWRISE_SIDE_M
  out.push({ id: 'side', label: 'Distance to neighbour boundaries', measured: m(sideD, 2), limit: `≥ ${m(sideReq, 0)}`, status: sideD >= sideReq - GEOM_TOL ? 'pass' : 'fail', source: hr ? src('mr33-offset') : src('side') })

  // 6. Road plane, checked at each mass's nearest face to the road
  let worst = { margin: Infinity, z: 0, t: 0 }
  for (const mass of masses) {
    const [t] = depthRange(mass.shape, c.frame)
    const margin = planeHeight(inputs.row, t) - mass.z1
    if (margin < worst.margin) worst = { margin, z: mass.z1, t }
  }
  out.push({
    id: 'plane', label: 'Height vs road plane (2 × distance)', measured: `${m(worst.z)} at ${m(inputs.row + worst.t)} from opposite road boundary`,
    limit: `≤ ${m(planeHeight(inputs.row, worst.t))} there`, status: worst.margin >= -0.01 ? 'pass' : 'fail', source: src('plane'),
  })

  // 7. MR33 access and fire road (high-rise / special large only)
  if (hr) {
    const rowNeed = gfa > 30_000 ? MR33_MIN_ROW_LARGE_M : MR33_MIN_ROW_M
    const geomOk = c.frontage >= MR33_MIN_FRONTAGE_M && inputs.row >= rowNeed
    out.push({
      id: 'access', label: 'High-rise / special-large road access', measured: `Frontage ${m(c.frontage)} on ROW ${m(inputs.row)}`,
      limit: `Side ≥ 12 m on ROW ≥ ${rowNeed} m, connecting to another ROW ≥ ${rowNeed} m road`, status: geomOk ? 'verify' : 'fail', source: src('mr33-access'),
      note: geomOk ? 'Frontage and width pass; the onward connection to another public road ≥ 10 m needs verification.' : 'Fails on frontage or road width: this building class is not permitted here.',
    })
    out.push({ id: 'fire', label: '6 m fire-access road around building', measured: sideD >= MR33_OFFSET_M ? `${m(Math.min(sideD, tFront))} clear on all sides` : `${m(sideD)} clear`, limit: '6 m paved, drivable', status: 'verify', source: src('mr33-fire'), note: 'Clearance exists in the massing; paving and turning are design items.' })
  }

  // 8. Site-dependent rules
  const rd = inputs.site.riverDistance
  out.push(rd !== null && rd > RIVER_BAND_M + 10
    ? { id: 'river', label: 'Chao Phraya riverbank band', measured: `${m(rd, 0)} from river edge`, limit: `Applies within ${RIVER_BAND_M} m`, status: 'pass', source: src('river'), note: 'Not applicable at this distance (river edge from Overture water polygon).' }
    : { id: 'river', label: 'Chao Phraya riverbank band', measured: rd === null ? 'Unknown' : `${m(rd, 0)} from river edge`, limit: '0–3 m none · 3–15 m ≤ 8 m · 15–45 m ≤ 16 m', status: 'verify', source: src('river'), note: 'Within or near the 45 m band: applicability depends on the by-law annex map. Caps not applied.' })
  out.push({ id: 'overlay', label: 'ล.2 / ล.3 open-space overlays', measured: 'Not checked (BMA map unreachable)', limit: 'Planted setback 2–6 m if mapped', status: 'verify', source: src('overlay') })
  out.push({ id: 'subzone', label: 'Zone ย.8 applies to this parcel', measured: 'ย.8-18 (secondary source)', limit: 'Read from BMA land-use map', status: 'verify', source: src('subzone') })

  // 9. Flagged for review, not computed
  out.push({ id: 'heritage', label: 'Heritage controls (BB63)', measured: 'Parcel sub-district not confirmed', limit: 'แขวงสมเด็จเจ้าพระยา zones: ≤ 16 m, no condo/office', status: 'review', source: src('heritage') })
  out.push(eiaCheck(inputs.type, gfa, height))
  const river = eiaRiverCheck(gfa, height, rd)
  if (river) out.push(river)
  out.push({ id: 'parking', label: 'Parking minimum', measured: 'Not computed', limit: inputs.type === 'condo' ? '1 per unit ≥ 60 m²' : '1 per 60 m²', status: 'review', source: src('parking'), note: 'Parking floors may count toward FAR — unverified.' })
  out.push({ id: 'bonus', label: 'FAR bonus', measured: 'Not applied', limit: 'Up to +20% (ข้อ ๕๒–๕๗)', status: 'review', source: src('bonus') })
  return out
}

/** Item 27 size test: height ≥ 23 m or total floor area ≥ 10,000 m² in one building. */
function item27Hits(gfa: number, height: number): string[] {
  return [height >= HIGH_RISE_M - 1e-9 ? `${m(height)} ≥ 23 m` : '', gfa >= SPECIAL_LARGE_M2 - 1e-6 ? `${m2(gfa)} ≥ 10,000 m²` : ''].filter(Boolean)
}

/**
 * EIA screening, MONRE notice dated 20 Dec 2566 (annex 4). The app models gross floor area (GFA) and height,
 * not usable area or units.
 * - Office, item 27.3: high-rise or special-large private office, i.e. height ≥ 23 m OR total floor area
 *   ≥ 10,000 m² in one building. Both are measured from the concept → decided here.
 * - Condo, item 31: ≥ 80 units OR ≥ 4,000 m² usable area. Usable area and unit count are not modelled →
 *   always Needs verification; the GFA comparison is shown as context only.
 */
export function eiaCheck(type: Inputs['type'], gfa: number, height: number): Check {
  if (type === 'office') {
    const label = 'EIA · Item 27.3 (private office)'
    const limit = 'EIA if height ≥ 23 m or total floor area ≥ 10,000 m²'
    const hits = item27Hits(gfa, height)
    return hits.length
      ? { id: 'eia', label, measured: `EIA required: ${hits.join(' and ')}`, limit, status: 'review', source: src('eia-office'), note: 'Item 27.3 applies: an EIA report is needed at the building-permit stage.' }
      : { id: 'eia', label, measured: `Below Item 27.3 thresholds: ${m(height)} < 23 m and ${m2(gfa)} < 10,000 m²`, limit, status: 'pass', source: src('eia-office') }
  }
  const label = 'EIA · Item 31 (residential building)'
  const limit = 'EIA if ≥ 80 units or ≥ 4,000 m² usable area'
  const context = gfa >= 4000
    ? `Modelled GFA ${m2(gfa)} ≥ 4,000 m²; usable area not modelled; unit count unknown`
    : `Modelled GFA ${m2(gfa)} < 4,000 m²; usable area and unit count unknown`
  const note = gfa >= 4000
    ? 'Item 31 counts usable area (พื้นที่ใช้สอย), not GFA, and also triggers at 80 units. Likely applies; confirm usable area and unit mix.'
    : 'Area alone does not rule out Item 31: 80 or more units triggers it. Confirm usable area and unit mix.'
  return { id: 'eia', label, measured: context, limit, status: 'verify', source: src('eia-condo'), note }
}

/**
 * Item 27.1, any use: an item-27-size building adjacent to an annex-2 river (the Chao Phraya is listed).
 * Shown only where it could apply and adjacency is unresolved: the concept reaches the item-27 size and
 * the plot is within the riverbank check distance (or the distance is unknown). Returns null otherwise.
 */
export function eiaRiverCheck(gfa: number, height: number, riverDistance: number | null): Check | null {
  const hits = item27Hits(gfa, height)
  const resolved = riverDistance !== null && riverDistance > RIVER_BAND_M + 10
  if (!hits.length || resolved) return null
  return {
    id: 'eia-river', label: 'EIA · Item 27.1 (river-adjacent building)',
    measured: `${hits.join(' and ')}; ${riverDistance === null ? 'river distance unknown' : `${m(riverDistance, 0)} from river edge`}`,
    limit: 'EIA if an item-27-size building adjoins the Chao Phraya', status: 'review', source: src('eia-river'),
    note: 'Site-dependent: whether the parcel adjoins the river depends on the title deed and survey, not modelled here.',
  }
}
