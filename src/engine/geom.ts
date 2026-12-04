import ClipperLib from 'clipper-lib'

/** Local planar coordinates in metres: x east, y north. */
export type Pt = [number, number]
export type Ring = Pt[] // open ring (first vertex not repeated)
export interface Poly { outer: Ring; holes: Ring[] }
export type Shape = Poly[]

const SCALE = 1000 // clipper works on integers: millimetre precision
/** Max deviation of a polygonised arc from the true circle (m). Rounded setback corners can sit this much inside the legal distance. */
export const ARC_TOL = 0.02

export function ringArea(r: Ring): number {
  let a = 0
  for (let i = 0; i < r.length; i++) {
    const [x1, y1] = r[i]
    const [x2, y2] = r[(i + 1) % r.length]
    a += x1 * y2 - x2 * y1
  }
  return a / 2
}

export function shapeArea(s: Shape): number {
  return s.reduce((sum, p) => sum + Math.abs(ringArea(p.outer)) - p.holes.reduce((h, r) => h + Math.abs(ringArea(r)), 0), 0)
}

export function ensureCCW(r: Ring): Ring {
  return ringArea(r) < 0 ? [...r].reverse() : r
}

export const shapeFromRing = (r: Ring): Shape => [{ outer: ensureCCW(r), holes: [] }]

function toPath(r: Ring): { X: number; Y: number }[] {
  return r.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }))
}
function fromPath(p: { X: number; Y: number }[]): Ring {
  return p.map(({ X, Y }) => [X / SCALE, Y / SCALE] as Pt)
}
function shapePaths(s: Shape): { X: number; Y: number }[][] {
  return s.flatMap((p) => [toPath(p.outer), ...p.holes.map(toPath)])
}

function treeToShape(tree: InstanceType<typeof ClipperLib.PolyTree>): Shape {
  const out: Shape = []
  const walk = (node: InstanceType<typeof ClipperLib.PolyTree>) => {
    for (const child of node.Childs()) {
      if (child.IsHole()) continue
      const outer = ensureCCW(fromPath(child.Contour()))
      const holes: Ring[] = []
      for (const h of child.Childs()) {
        holes.push(fromPath(h.Contour()))
        walk(h) // islands inside holes
      }
      if (outer.length >= 3 && Math.abs(ringArea(outer)) > 0.01) out.push({ outer, holes })
    }
  }
  walk(tree)
  return out
}

type Op = 'intersection' | 'union' | 'difference'
export function boolOp(a: Shape, b: Shape, op: Op): Shape {
  const c = new ClipperLib.Clipper()
  c.AddPaths(shapePaths(a), ClipperLib.PolyType.ptSubject, true)
  c.AddPaths(shapePaths(b), ClipperLib.PolyType.ptClip, true)
  const ct = op === 'intersection' ? ClipperLib.ClipType.ctIntersection : op === 'union' ? ClipperLib.ClipType.ctUnion : ClipperLib.ClipType.ctDifference
  const tree = new ClipperLib.PolyTree()
  c.Execute(ct, tree, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero)
  return treeToShape(tree)
}

/** Positive delta grows, negative shrinks. Round joins give the exact "distance ≥ d from boundary" set. */
export function offsetShape(s: Shape, delta: number, join: 'round' | 'miter' = 'miter'): Shape {
  if (delta === 0) return s
  const co = new ClipperLib.ClipperOffset(4, ARC_TOL * SCALE)
  co.AddPaths(shapePaths(s), join === 'round' ? ClipperLib.JoinType.jtRound : ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon)
  const tree = new ClipperLib.PolyTree()
  co.Execute(tree, delta * SCALE)
  return treeToShape(tree)
}

/** Union of round-capped buffers around segments (points within r of any segment). */
export function bufferSegments(segs: [Pt, Pt][], r: number): Shape {
  if (segs.length === 0 || r <= 0) return []
  const co = new ClipperLib.ClipperOffset(4, ARC_TOL * SCALE)
  co.AddPaths(segs.map(([a, b]) => toPath([a, b])), ClipperLib.JoinType.jtRound, ClipperLib.EndType.etOpenRound)
  const tree = new ClipperLib.PolyTree()
  co.Execute(tree, r * SCALE)
  return treeToShape(tree)
}

/** Coordinate frame aligned to the frontage edge A→B. s runs along the road, t is depth into the plot. */
export interface Frame { A: Pt; u: Pt; n: Pt; len: number }

export function frameFromEdge(ring: Ring, idx: number): Frame {
  const r = ensureCCW(ring)
  const A = r[idx]
  const B = r[(idx + 1) % r.length]
  const dx = B[0] - A[0]
  const dy = B[1] - A[1]
  const len = Math.hypot(dx, dy)
  const u: Pt = [dx / len, dy / len]
  return { A, u, n: [-u[1], u[0]], len } // CCW ring: interior is on the left
}

export const toFrame = (f: Frame, p: Pt): Pt => {
  const dx = p[0] - f.A[0]
  const dy = p[1] - f.A[1]
  return [dx * f.u[0] + dy * f.u[1], dx * f.n[0] + dy * f.n[1]]
}
export const fromFrame = (f: Frame, s: number, t: number): Pt => [f.A[0] + s * f.u[0] + t * f.n[0], f.A[1] + s * f.u[1] + t * f.n[1]]

/** Rectangle in frame coordinates (s0..s1 along road, t0..t1 depth), returned in world coordinates, CCW. */
export function frameRect(f: Frame, s0: number, s1: number, t0: number, t1: number): Ring {
  return [fromFrame(f, s0, t0), fromFrame(f, s1, t0), fromFrame(f, s1, t1), fromFrame(f, s0, t1)]
}

/** Keep only the part of the shape with tMin ≤ t ≤ tMax. */
export function clipDepth(s: Shape, f: Frame, tMin: number, tMax = 1e5): Shape {
  if (tMax <= tMin) return []
  return boolOp(s, [{ outer: frameRect(f, -1e5, 1e5, tMin, tMax), holes: [] }], 'intersection')
}

export function shapeVertices(s: Shape): Pt[] {
  return s.flatMap((p) => [...p.outer, ...p.holes.flat()])
}

export function depthRange(s: Shape, f: Frame): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const v of shapeVertices(s)) {
    const t = toFrame(f, v)[1]
    lo = Math.min(lo, t)
    hi = Math.max(hi, t)
  }
  return [lo, hi]
}

export function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l2 = dx * dx + dy * dy
  const k = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
  return Math.hypot(p[0] - (a[0] + k * dx), p[1] - (a[1] + k * dy))
}

export function ringEdges(r: Ring): [Pt, Pt][] {
  return r.map((p, i) => [p, r[(i + 1) % r.length]] as [Pt, Pt])
}

export function shapeEdges(s: Shape): [Pt, Pt][] {
  return s.flatMap((p) => [...ringEdges(p.outer), ...p.holes.flatMap(ringEdges)])
}

/** Minimum distance between a set of edges and a shape boundary (attained at a vertex of one side). */
export function minEdgeDistance(edges: [Pt, Pt][], s: Shape): number {
  let d = Infinity
  const sEdges = shapeEdges(s)
  for (const v of shapeVertices(s)) for (const [a, b] of edges) d = Math.min(d, segDist(v, a, b))
  for (const [a] of edges) for (const [p, q] of sEdges) d = Math.min(d, segDist(a, p, q))
  for (const [, b] of edges) for (const [p, q] of sEdges) d = Math.min(d, segDist(b, p, q))
  return d
}

function cross(o: Pt, a: Pt, b: Pt): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
}

/** Proper crossing of two segments (touching at endpoints is not a crossing). */
export function segmentsCross(p1: Pt, p2: Pt, q1: Pt, q2: Pt): boolean {
  const d1 = cross(q1, q2, p1)
  const d2 = cross(q1, q2, p2)
  const d3 = cross(p1, p2, q1)
  const d4 = cross(p1, p2, q2)
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9))
}

export function ringSelfIntersects(r: Ring): boolean {
  const e = ringEdges(r)
  for (let i = 0; i < e.length; i++) {
    for (let j = i + 1; j < e.length; j++) {
      if (j === i + 1 || (i === 0 && j === e.length - 1)) continue // neighbours share a vertex
      if (segmentsCross(e[i][0], e[i][1], e[j][0], e[j][1])) return true
    }
  }
  return false
}

export function pointInRing(p: Pt, r: Ring): boolean {
  let inside = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i]
    const [xj, yj] = r[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export function pointInShape(p: Pt, s: Shape): boolean {
  return s.some((poly) => pointInRing(p, poly.outer) && !poly.holes.some((h) => pointInRing(p, h)))
}

/** Edge list with bounding boxes, built once and reused across many containment tests. */
export interface EdgeIndex { edges: [Pt, Pt][]; box: [number, number, number, number][] }
export function edgeIndex(s: Shape): EdgeIndex {
  const edges = shapeEdges(s)
  return { edges, box: edges.map(([a, b]) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]) }
}

/** True when the (convex) ring lies fully inside the shape. */
export function ringInsideShape(r: Ring, s: Shape, idx: EdgeIndex = edgeIndex(s)): boolean {
  if (!r.every((p) => pointInShape(p, s))) return false
  for (const [a, b] of ringEdges(r)) {
    const x0 = Math.min(a[0], b[0]); const y0 = Math.min(a[1], b[1]); const x1 = Math.max(a[0], b[0]); const y1 = Math.max(a[1], b[1])
    for (let i = 0; i < idx.edges.length; i++) {
      const bx = idx.box[i]
      if (bx[0] > x1 || bx[2] < x0 || bx[1] > y1 || bx[3] < y0) continue
      if (segmentsCross(a, b, idx.edges[i][0], idx.edges[i][1])) return false
    }
  }
  return true
}
