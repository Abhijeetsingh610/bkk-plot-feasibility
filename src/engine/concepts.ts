import { boolOp, depthRange, edgeIndex, type Frame, frameRect, offsetShape, type Ring, ringInsideShape, pointInShape, shapeArea, type Shape, toFrame, shapeVertices } from './geom'
import { OSR_MIN, planeHeight, SPECIAL_LARGE_M2, type TypeParams } from './rules'
import type { Envelope, Floor, Mass, Unavailable } from './types'

export const MIN_PLATE_M2 = 150
const TOWER_MIN_SIDE = 16
const TOWER_MIN_FLOORS = 3

export interface GenCtx {
  plotArea: number
  frame: Frame
  row: number
  tp: TypeParams
  gfaCap: number
  useLabel: string
}

export interface Generated { masses: Mass[] }
export type GenResult = { ok: true; value: Generated } | { ok: false; reason: string }

export const openRequired = (ctx: GenCtx, gfa: number): number => Math.max(OSR_MIN * gfa, ctx.tp.landOpenShare * ctx.plotArea)

/** Most whole floors whose roof stays under the road plane at the shape's nearest face (and under the cap). */
export function floorsUnder(ctx: GenCtx, shape: Shape, cap: number | null, base = 0): number {
  const [tMin] = depthRange(shape, ctx.frame)
  let limit = planeHeight(ctx.row, tMin)
  if (cap !== null) limit = Math.min(limit, cap - 0.01) // "< 23 m"
  return Math.max(0, Math.floor((limit - base + 1e-6) / ctx.tp.floorToFloor))
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

/** One volume on the buildable area, shrunk until the open-space rule holds. */
export function blockConcept(ctx: GenCtx, env: Envelope, strategy: 'maxFootprint' | 'maxFloors', gfaCapIn: number): GenResult {
  const gfaCap = env.mode === 'lr' ? Math.min(gfaCapIn, SPECIAL_LARGE_M2 - 1) : gfaCapIn
  if (env.area < MIN_PLATE_M2) {
    return { ok: false, reason: `Buildable area after ${env.side} m side and ${env.front.toFixed(1)} m front setbacks is ${fmt(env.area)} m² (< ${MIN_PLATE_M2} m² minimum floor plate).` }
  }
  let lastWhy = ''
  const found = smallestInset(env.buildable, (F, a) => {
    const nH = floorsUnder(ctx, F, env.cap)
    if (nH < 1) { lastWhy = 'the road plane allows less than one floor at the front face'; return null }
    const n = strategy === 'maxFloors' ? nH : Math.min(nH, Math.floor(gfaCap / a))
    if (n < 1 || n * a > gfaCap + 1e-6) { lastWhy = `the GFA cap of ${fmt(gfaCap)} m² is smaller than one ${fmt(a)} m² floor`; return null }
    if (ctx.plotArea - a < openRequired(ctx, n * a) - 1e-6) { lastWhy = `open space ${fmt(ctx.plotArea - a)} m² < required ${fmt(openRequired(ctx, n * a))} m²`; return null }
    return n
  })
  if (found) {
    const { shape: F, value: n } = found
    return { ok: true, value: { masses: [{ shape: F, z0: 0, z1: n * ctx.tp.floorToFloor, floors: n, use: ctx.useLabel }] } }
  }
  if (strategy === 'maxFloors') return blockConcept(ctx, env, 'maxFootprint', gfaCapIn)
  return { ok: false, reason: `No footprint fits: ${lastWhy || 'buildable area too small'}.` }
}

/**
 * Smallest inward offset d (0.25 m resolution, up to 40 m) of `base` that passes `test`.
 * Every test here gets easier as the footprint shrinks (more open space, deeper front face,
 * less floor area per storey), so a binary search replaces a linear scan of Clipper offsets.
 */
export function smallestInset<T>(base: Shape, test: (F: Shape, area: number) => T | null): { shape: Shape; value: T } | null {
  const at = (d: number) => (d === 0 ? base : offsetShape(base, -d))
  const try0 = test(base, shapeArea(base))
  if (try0 !== null) return { shape: base, value: try0 }
  // largest inset that still leaves a usable plate
  let lo = 0
  let hi = 40
  if (shapeArea(at(hi)) >= MIN_PLATE_M2) lo = hi
  else while (hi - lo > 0.25) { const mid = (lo + hi) / 2; if (shapeArea(at(mid)) >= MIN_PLATE_M2) lo = mid; else hi = mid }
  const dMax = lo
  if (dMax === 0) return null
  const Fmax = at(dMax)
  if (test(Fmax, shapeArea(Fmax)) === null) return null
  lo = 0
  hi = dMax
  while (hi - lo > 0.25) { const mid = (lo + hi) / 2; const F = at(mid); if (test(F, shapeArea(F)) !== null) hi = mid; else lo = mid }
  const F = at(hi)
  const v = test(F, shapeArea(F))
  return v === null ? null : { shape: F, value: v }
}

/**
 * Largest frontage-aligned rectangle (≤ plateMax) inside the shape, pushed as deep into the plot as possible.
 * The shape is rasterised on a 1 m grid in frame coordinates; a summed-area table makes each candidate
 * position O(1). Cells count as inside only if all four corners are inside and no shape vertex falls in them
 * (conservative), and the winning rectangle is re-checked exactly.
 */
export function findTowerRect(shape: Shape, f: Frame, plateMax: number): Ring | null {
  const local: Shape = shape.map((p) => ({ outer: p.outer.map((v) => toFrame(f, v)), holes: p.holes.map((h) => h.map((v) => toFrame(f, v))) }))
  const pts = shapeVertices(local)
  const s0 = Math.floor(Math.min(...pts.map((p) => p[0])))
  const t0 = Math.floor(Math.min(...pts.map((p) => p[1])))
  const nx = Math.ceil(Math.max(...pts.map((p) => p[0]))) - s0
  const ny = Math.ceil(Math.max(...pts.map((p) => p[1]))) - t0
  if (nx <= 0 || ny <= 0) return null
  const corner: boolean[] = new Array((nx + 1) * (ny + 1))
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) corner[j * (nx + 1) + i] = pointInShape([s0 + i, t0 + j], local)
  const hasVertex = new Uint8Array(nx * ny)
  for (const [x, y] of pts) {
    const i = Math.floor(x - s0)
    const j = Math.floor(y - t0)
    if (i >= 0 && i < nx && j >= 0 && j < ny && x > s0 + i && y > t0 + j) hasVertex[j * nx + i] = 1
  }
  // summed-area table of inside cells
  const sat = new Int32Array((nx + 1) * (ny + 1))
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const c = (k: number, l: number) => corner[l * (nx + 1) + k]
      const inside = c(i, j) && c(i + 1, j) && c(i, j + 1) && c(i + 1, j + 1) && !hasVertex[j * nx + i] ? 1 : 0
      sat[(j + 1) * (nx + 1) + i + 1] = inside + sat[j * (nx + 1) + i + 1] + sat[(j + 1) * (nx + 1) + i] - sat[j * (nx + 1) + i]
    }
  }
  const full = (i: number, j: number, w: number, d: number) =>
    sat[(j + d) * (nx + 1) + i + w] - sat[j * (nx + 1) + i + w] - sat[(j + d) * (nx + 1) + i] + sat[j * (nx + 1) + i] === w * d

  const dims = [48, 44, 40, 36, 33, 30, 28, 26, 24, 22, 20, 18, 16]
  const sizes: [number, number][] = []
  for (const w of dims) for (const d of dims) {
    if (w * d <= plateMax && Math.max(w, d) / Math.min(w, d) <= 2.5 && w <= nx && d <= ny) sizes.push([w, d])
  }
  sizes.sort((a, b) => b[0] * b[1] - a[0] * a[1] || Math.abs(a[0] - a[1]) - Math.abs(b[0] - b[1]))
  const idx = edgeIndex(shape)
  for (const [w, d] of sizes) {
    const iMid = (nx - w) / 2
    const iCands = Array.from({ length: nx - w + 1 }, (_, k) => k).sort((a, b) => Math.abs(a - iMid) - Math.abs(b - iMid))
    for (let j = ny - d; j >= 0; j--) {
      for (const i of iCands) {
        if (!full(i, j, w, d)) continue
        const r = frameRect(f, s0 + i, s0 + i + w, t0 + j, t0 + j + d)
        if (ringInsideShape(r, shape, idx)) return r
      }
    }
  }
  return null
}

/** Podium on the buildable area plus a tower at the back of the plot, where the road plane is highest. */
export function towerConcept(ctx: GenCtx, env: Envelope): GenResult {
  if (env.area < MIN_PLATE_M2) return { ok: false, reason: `Buildable area after 6 m setbacks is ${fmt(env.area)} m².` }
  const P = ctx.tp.podiumFloors
  const ftf = ctx.tp.floorToFloor
  const podium = smallestInset(env.buildable, (_F, a) => (ctx.plotArea - a >= openRequired(ctx, ctx.gfaCap) - 1e-6 ? true : null))?.shape ?? null
  if (!podium) return { ok: false, reason: 'No podium footprint leaves enough open space at the GFA cap.' }
  const podiumGfa = P * shapeArea(podium)
  const remaining = ctx.gfaCap - podiumGfa
  if (remaining <= 0) return { ok: false, reason: `A ${P}-floor podium (${fmt(podiumGfa)} m²) already uses the whole GFA cap of ${fmt(ctx.gfaCap)} m² — no floor area left for a tower.` }
  const rect = findTowerRect(podium, ctx.frame, ctx.tp.plateMax)
  if (!rect) return { ok: false, reason: `No ${TOWER_MIN_SIDE} × ${TOWER_MIN_SIDE} m tower plate fits inside the podium after setbacks.` }
  const towerShape: Shape = [{ outer: rect, holes: [] }]
  const plate = shapeArea(towerShape)
  const byCap = Math.floor((remaining + 1e-6) / plate)
  const byPlane = floorsUnder(ctx, towerShape, null, P * ftf)
  const m = Math.min(byCap, byPlane)
  if (m < TOWER_MIN_FLOORS) {
    const why = byCap <= byPlane ? `the GFA cap leaves ${fmt(remaining)} m² after the podium` : 'the road plane stops it'
    return { ok: false, reason: `Only ${m} tower floor(s) of ${fmt(plate)} m² fit — ${why}. Not a meaningful tower.` }
  }
  return {
    ok: true,
    value: {
      masses: [
        { shape: podium, z0: 0, z1: P * ftf, floors: P, use: `Podium (${ctx.useLabel.toLowerCase()})` },
        { shape: towerShape, z0: P * ftf, z1: (P + m) * ftf, floors: m, use: `Tower (${ctx.useLabel.toLowerCase()})` },
      ],
    },
  }
}

export function floorSchedule(masses: Mass[]): Floor[] {
  const rows: Floor[] = []
  for (const m of masses) {
    const area = shapeArea(m.shape)
    const h = (m.z1 - m.z0) / m.floors
    for (let k = 0; k < m.floors; k++) {
      const z0 = m.z0 + k * h
      rows.push({ level: 0, use: m.use, area, z0, z1: z0 + h })
    }
  }
  rows.sort((a, b) => a.z0 - b.z0)
  return rows.map((r, i) => ({ ...r, level: i + 1 }))
}

export function groundFootprint(masses: Mass[]): number {
  const ground = masses.filter((m) => m.z0 === 0)
  if (ground.length === 0) return 0
  return shapeArea(ground.slice(1).reduce((acc, m) => boolOp(acc, m.shape, 'union'), ground[0].shape))
}

export const unavailable = (id: string, name: string, idea: string, reason: string): Unavailable => ({ id, name, idea, reason })
