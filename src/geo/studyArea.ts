import { boolOp, edgeIndex, type Pt, type Ring, ringEdges, segmentsCross, type Shape, shapeFromRing, pointInShape, pointInRing } from '../engine/geom'

export type StudyStatus = 'inside' | 'partial' | 'outside'

/** Margin kept inside the edge of the site data, so every plot has surrounding buildings and roads in 3D. */
export const STUDY_INSET_M = 60

/**
 * The supported study area: the extent of the bundled Overture site data, inset by STUDY_INSET_M,
 * minus the Chao Phraya water polygon, keeping the Khlong San (west) bank that contains `seed`.
 * Only here do the site measurements (roads, river, stations, neighbours) and the ย.8 rule set apply.
 */
export function buildStudyArea(extent: [Pt, Pt], riverRings: Ring[], seed: Pt): Shape {
  const [lo, hi] = extent
  const d = STUDY_INSET_M
  const box: Ring = [[lo[0] + d, lo[1] + d], [hi[0] - d, lo[1] + d], [hi[0] - d, hi[1] - d], [lo[0] + d, hi[1] - d]]
  const water: Shape = riverRings.map((r) => shapeFromRing(r)[0])
  const land = water.length ? boolOp(shapeFromRing(box), water, 'difference') : shapeFromRing(box)
  const keep = land.find((p) => pointInShape(seed, [p]))
  return keep ? [keep] : []
}

/** Is the plot wholly inside, partly inside, or wholly outside the study area? */
export function studyStatus(plot: Ring, area: Shape): StudyStatus {
  if (!area.length || plot.length < 3) return 'outside'
  const idx = edgeIndex(area)
  const crosses = ringEdges(plot).some(([a, b]) => idx.edges.some(([p, q]) => segmentsCross(a, b, p, q)))
  const anyIn = plot.some((p) => pointInShape(p, area))
  if (!crosses && plot.every((p) => pointInShape(p, area))) return 'inside'
  if (crosses || anyIn) return 'partial'
  // plot drawn around the whole study area
  return area.some((poly) => poly.outer.some((v) => pointInRing(v, plot))) ? 'partial' : 'outside'
}

/** One-line map message for a plot that is not wholly inside the study area. */
export function studyMessage(status: StudyStatus): string {
  const where = status === 'outside' ? 'This plot is outside' : 'Part of this plot is outside'
  return `${where} the Charoen Nakhon study area (green dashed line). Results and 3D concepts are hidden until the whole plot is back inside — drag its corners in, or pick a preset or Draw new.`
}
