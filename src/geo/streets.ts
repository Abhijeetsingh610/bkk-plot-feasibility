import { pointInRing, type Pt, type Ring, ringEdges, segDist } from '../engine/geom'

/** One segment of a mapped street centreline (Overture transportation, non-service classes), in local metres. */
export interface StreetSeg {
  a: Pt
  b: Pt
  name: string
}

/**
 * How far inside the plot boundary a centreline must reach before it counts as entering the plot.
 * Absorbs vertex snapping and digitising noise, so a centreline drawn on, or touching, the boundary is allowed.
 */
export const STREET_TOL_M = 1

/** Message shown on the map while a mapped street crosses the plot. */
export const STREET_MESSAGE = 'This plot crosses a mapped street. Adjust the boundary to continue.'

/** Parameters t ∈ (0, 1) along a→b where it meets the segment p→q (collinear overlaps give both overlap ends). */
function hits(a: Pt, b: Pt, p: Pt, q: Pt): number[] {
  const r: Pt = [b[0] - a[0], b[1] - a[1]]
  const s: Pt = [q[0] - p[0], q[1] - p[1]]
  const den = r[0] * s[1] - r[1] * s[0]
  const ap: Pt = [p[0] - a[0], p[1] - a[1]]
  const rr = r[0] * r[0] + r[1] * r[1]
  if (rr < 1e-12) return []
  if (Math.abs(den) < 1e-9 * Math.sqrt(rr * (s[0] * s[0] + s[1] * s[1]))) {
    if (Math.abs(ap[0] * r[1] - ap[1] * r[0]) > 1e-6 * Math.sqrt(rr)) return [] // parallel, apart
    return [p, q].map((v) => ((v[0] - a[0]) * r[0] + (v[1] - a[1]) * r[1]) / rr) // collinear
  }
  const t = (ap[0] * s[1] - ap[1] * s[0]) / den
  const u = (ap[0] * r[1] - ap[1] * r[0]) / den
  return u >= -1e-9 && u <= 1 + 1e-9 ? [t] : []
}

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/**
 * Does the centreline segment a→b reach more than STREET_TOL_M into the plot interior?
 * The segment is split wherever it meets the boundary; each piece lies wholly inside or outside the plot,
 * so a piece is tested once for inside and sampled for depth. This catches a street that crosses the whole
 * plot with both ends outside, one that ends inside, and one lying wholly inside; it ignores a street that
 * only touches the boundary or runs along it.
 */
export function segmentEntersPlot(a: Pt, b: Pt, plot: Ring): boolean {
  const edges = ringEdges(plot)
  const ts = [0, 1, ...edges.flatMap(([p, q]) => hits(a, b, p, q))].filter((t) => t > 0 && t < 1).concat([0, 1]).sort((x, y) => x - y)
  const depth = (v: Pt) => Math.min(...edges.map(([p, q]) => segDist(v, p, q)))
  for (let i = 0; i < ts.length - 1; i++) {
    const t0 = ts[i]
    const t1 = ts[i + 1]
    if (t1 - t0 < 1e-9) continue
    if (!pointInRing(lerp(a, b, (t0 + t1) / 2), plot)) continue
    for (let k = 1; k < 8; k++) if (depth(lerp(a, b, t0 + ((t1 - t0) * k) / 8)) > STREET_TOL_M) return true
  }
  return false
}

/** Names of mapped streets whose centreline enters the plot interior (empty when none does). */
export function streetsCrossing(plot: Ring, streets: StreetSeg[]): string[] {
  if (plot.length < 3) return []
  const xs = plot.map((p) => p[0])
  const ys = plot.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const names = new Set<string>()
  for (const s of streets) {
    if (Math.max(s.a[0], s.b[0]) < x0 || Math.min(s.a[0], s.b[0]) > x1 || Math.max(s.a[1], s.b[1]) < y0 || Math.min(s.a[1], s.b[1]) > y1) continue
    if (segmentEntersPlot(s.a, s.b, plot)) names.add(s.name)
  }
  return [...names]
}
