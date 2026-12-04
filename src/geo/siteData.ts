import { ensureCCW, pointInRing, type Pt, type Ring, ringEdges, segDist, type Shape } from '../engine/geom'
import type { SiteContext } from '../engine/types'
import { toLocal } from './local'
import { buildStudyArea } from './studyArea'
import type { StreetSeg } from './streets'

interface Feature<G> { id?: number; properties: Record<string, string | number>; geometry: G }
interface FC<G> { type: 'FeatureCollection'; features: Feature<G>[] }
type LineG = { type: 'LineString'; coordinates: [number, number][] }
type PolyG = { type: 'Polygon'; coordinates: [number, number][][] } | { type: 'MultiPolygon'; coordinates: [number, number][][][] }
type PointG = { type: 'Point'; coordinates: [number, number] }

export interface Station { name: string; line: 'gold' | 'bts'; p: Pt; lngLat: [number, number] }

export interface SiteData {
  buildingsUrl: string
  buildingCentroids: { id: number; p: Pt }[]
  heightStats: Record<string, number>
  roadSegs: [Pt, Pt][]
  /** Same centrelines as roadSegs, with street names: for the crossing check (geo/streets). */
  streetSegs: StreetSeg[]
  riverEdges: [Pt, Pt][]
  riverRings: Ring[]
  stations: Station[]
  /** Supported study area (local metres): see buildStudyArea. */
  studyArea: Shape
}

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Failed to load ${url}: ${r.status}`)
  return (await r.json()) as T
}

export async function loadSiteData(base: string): Promise<SiteData> {
  const [b, roads, river, stations] = await Promise.all([
    getJson<FC<{ type: 'Polygon'; coordinates: [number, number][][] }>>(`${base}data/buildings.json`),
    getJson<FC<LineG>>(`${base}data/roads.json`),
    getJson<FC<PolyG>>(`${base}data/river.json`),
    getJson<FC<PointG>>(`${base}data/stations.json`),
  ])
  const heightStats: Record<string, number> = {}
  const ext = [Infinity, Infinity, -Infinity, -Infinity]
  const buildingCentroids = b.features.map((f, i) => {
    const ring = f.geometry.coordinates[0]
    for (const [lng, lat] of ring) { ext[0] = Math.min(ext[0], lng); ext[1] = Math.min(ext[1], lat); ext[2] = Math.max(ext[2], lng); ext[3] = Math.max(ext[3], lat) }
    const n = ring.length - 1 || 1
    let x = 0
    let y = 0
    for (let k = 0; k < n; k++) { x += ring[k][0]; y += ring[k][1] }
    const hs = String(f.properties.hs)
    heightStats[hs] = (heightStats[hs] ?? 0) + 1
    return { id: f.id ?? i, p: toLocal([x / n, y / n]) }
  })
  const roadSegs: [Pt, Pt][] = []
  const streetSegs: StreetSeg[] = []
  for (const f of roads.features) {
    if (f.properties.cls === 'service') continue // private driveways: not public-road frontage evidence
    const pts = f.geometry.coordinates.map(toLocal)
    const name = String(f.properties.name || `Unnamed ${f.properties.cls} street`)
    for (let i = 0; i < pts.length - 1; i++) {
      roadSegs.push([pts[i], pts[i + 1]])
      streetSegs.push({ a: pts[i], b: pts[i + 1], name })
    }
  }
  const riverRings: Ring[] = []
  for (const f of river.features) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    for (const poly of polys) riverRings.push(poly[0].map(toLocal))
  }
  const extent: [Pt, Pt] = [toLocal([ext[0], ext[1]]), toLocal([ext[2], ext[3]])]
  return {
    studyArea: buildStudyArea(extent, riverRings, [0, 0]), // seed: site origin on Charoen Nakhon, Khlong San bank
    buildingsUrl: `${base}data/buildings.json`,
    buildingCentroids,
    heightStats,
    roadSegs,
    streetSegs,
    riverEdges: riverRings.flatMap(ringEdges),
    riverRings,
    stations: stations.features.map((f) => ({ name: String(f.properties.name), line: f.properties.line as 'gold' | 'bts', p: toLocal(f.geometry.coordinates), lngLat: f.geometry.coordinates })),
  }
}

function distToPlot(p: Pt, plot: Ring): number {
  if (pointInRing(p, plot)) return 0
  return Math.min(...ringEdges(plot).map(([a, b]) => segDist(p, a, b)))
}

/** Is the segment a–b running along a mapped road? Samples at 25/50/75% must each lie within tol of a road. */
function alongRoad(a: Pt, b: Pt, segs: [Pt, Pt][], tol: number): boolean {
  const samples: Pt[] = [0.25, 0.5, 0.75].map((k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k])
  return samples.filter((s) => segs.some(([p, q]) => segDist(s, p, q) <= tol)).length >= 2
}

export function siteContext(data: SiteData, plotIn: Ring, frontIdx: number, row: number): SiteContext {
  const plot = ensureCCW(plotIn)
  const edges = ringEdges(plot)
  let riverDistance = Infinity
  for (const v of plot) {
    if (data.riverRings.some((r) => pointInRing(v, r))) riverDistance = 0
    for (const [a, b] of data.riverEdges) riverDistance = Math.min(riverDistance, segDist(v, a, b))
  }
  const nearest = (line: 'gold' | 'bts') => {
    const d = data.stations.filter((s) => s.line === line).map((s) => distToPlot(s.p, plot))
    return d.length ? Math.min(...d) : null
  }
  const otherRoadEdges = edges.map((e, i) => (i !== frontIdx && alongRoad(e[0], e[1], data.roadSegs, 10) ? i : -1)).filter((i) => i >= 0)
  const front = edges[frontIdx]
  return {
    riverDistance: Number.isFinite(riverDistance) ? riverDistance : null,
    goldStationDistance: nearest('gold'),
    btsStationDistance: nearest('bts'),
    otherRoadEdges,
    frontageNearRoad: front ? alongRoad(front[0], front[1], data.roadSegs, row / 2 + 12) : false,
  }
}

export function buildingsInside(data: SiteData, plot: Ring): number[] {
  return data.buildingCentroids.filter((b) => pointInRing(b.p, plot)).map((b) => b.id)
}
