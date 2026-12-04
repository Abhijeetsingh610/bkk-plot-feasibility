/** Pure rule functions for ย.8 (Bangkok Comprehensive Plan 2556) plus the Bangkok building law.
 * Numbers are copied from the Thai text; see sources.ts for clause and link. */

export type BuildingType = 'condo' | 'office'

export const FAR_MAX = 6 // GZ56 ข้อ ๑๕ (๑)
export const OSR_MIN = 0.05 // GZ56 ข้อ ๑๕ (๒): open space ≥ 5% of total floor area
export const PERMEABLE_SHARE = 0.5 // GZ56 ข้อ ๑๕ (๒): ≥ 50% of the open space
export const HIGH_RISE_M = 23 // อาคารสูง: height ≥ 23 m
export const SPECIAL_LARGE_M2 = 10_000 // อาคารขนาดใหญ่พิเศษ: ≥ 10,000 m²
export const MR33_OFFSET_M = 6 // MR33 ข้อ ๔
export const LOWRISE_SIDE_M = 3 // MR55 ข้อ ๕๐ / BL44 ข้อ ๕๔: openings, building 9–23 m
export const MR33_MIN_FRONTAGE_M = 12 // MR33 ข้อ ๒
export const MR33_MIN_ROW_M = 10 // MR33 ข้อ ๒ (GFA ≤ 30,000 m²)
export const MR33_MIN_ROW_LARGE_M = 18 // MR33 ข้อ ๒ (GFA > 30,000 m²)
export const STATION_RADIUS_M = 500 // GZ56 ข้อ ๑๕ (๑๒), measured per ข้อ ๓๗
export const RIVER_BAND_M = 45 // BB42 ข้อ ๔

export interface TypeParams {
  label: string
  floorToFloor: number // m, assumption
  landOpenShare: number // BL44 ข้อ ๕๒ / MR33 ข้อ ๖
  plateMax: number // m², tower plate target (design assumption)
  podiumFloors: number
}

export const TYPES: Record<BuildingType, TypeParams> = {
  condo: { label: 'Condominium', floorToFloor: 3.2, landOpenShare: 0.3, plateMax: 1000, podiumFloors: 2 },
  office: { label: 'Office', floorToFloor: 4.0, landOpenShare: 0.1, plateMax: 1600, podiumFloors: 2 },
}

export interface RoadSetback { fromBoundary: number; rule: string }

/** BL44 ข้อ ๕๐ para 2 / MR55 ข้อ ๔๑ for buildings over 2 floors or 8 m (all our concepts). */
export function roadSetback(row: number): RoadSetback {
  if (row < 10) {
    const d = Math.max(0, 6 - row / 2)
    return { fromBoundary: d, rule: `ROW < 10 m → 6 m from road centreline = ${d.toFixed(2)} m from the road boundary` }
  }
  if (row <= 20) return { fromBoundary: row / 10, rule: `10 m ≤ ROW ≤ 20 m → 1/10 of ROW = ${(row / 10).toFixed(2)} m` }
  return { fromBoundary: 2, rule: 'ROW > 20 m → 2 m from the road boundary' }
}

/** Height limit from the road plane at depth t (m behind the road boundary). */
export const planeHeight = (row: number, t: number): number => 2 * (row + t)

export interface Classification { highRise: boolean; specialLarge: boolean; large: boolean; label: string }

export function classify(height: number, gfa: number): Classification {
  const highRise = height >= HIGH_RISE_M
  const specialLarge = gfa >= SPECIAL_LARGE_M2
  const large = gfa > 2000 || (height >= 15 && gfa > 1000)
  const parts = [highRise && 'High-rise (≥ 23 m)', specialLarge && 'Special large (≥ 10,000 m²)', !specialLarge && large && 'Large building']
  const label = parts.filter(Boolean).join(' + ') || 'Ordinary building'
  return { highRise, specialLarge, large, label }
}

export interface OfficeTier {
  cap: number // max operating area, m²
  label: string
  basis: 'road' | 'station' | 'base'
  needRow?: number
  needFrontage?: number
}

const ROAD_TIERS = [
  { cap: 10_000, row: 30, frontage: 30, label: '(ค) ≤ 10,000 m² — ROW ≥ 30 m, side ≥ 30 m on it' },
  { cap: 5_000, row: 16, frontage: 16, label: '(ข) ≤ 5,000 m² — ROW ≥ 16 m, side ≥ 16 m on it' },
  { cap: 2_000, row: 12, frontage: 12, label: '(ก) ≤ 2,000 m² — ROW ≥ 12 m, side ≥ 12 m on it' },
]

/** Office operating-area cap from the road alone (GZ56 ข้อ ๑๕ (๑๒) with ข้อ ๓๖ frontage). */
export function officeRoadTier(row: number, frontage: number): OfficeTier {
  for (const t of ROAD_TIERS) {
    if (row >= t.row && frontage >= t.frontage) return { cap: t.cap, label: t.label, basis: 'road', needRow: t.row, needFrontage: t.frontage }
  }
  return { cap: 1_000, label: '≤ 1,000 m² — no road condition', basis: 'base' }
}

/** The station alternative: within 500 m of a mass-transit platform → up to 10,000 m². */
export const OFFICE_STATION_TIER: OfficeTier = { cap: 10_000, label: '(ค) ≤ 10,000 m² — within 500 m of a mass-transit platform', basis: 'station' }

export const OFFICE_ABSOLUTE_MAX = 10_000 // above this, office is prohibited in ย.8 whatever the road
