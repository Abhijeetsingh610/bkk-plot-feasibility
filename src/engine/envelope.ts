import { boolOp, bufferSegments, clipDepth, ensureCCW, type Frame, ringEdges, type Ring, shapeArea, type Shape } from './geom'
import { HIGH_RISE_M, LOWRISE_SIDE_M, MR33_OFFSET_M, planeHeight, roadSetback } from './rules'
import type { Envelope, EnvPiece } from './types'

/** Plot edges other than the frontage: the neighbours' boundaries. */
export function sideEdges(plot: Ring, frontIdx: number): ReturnType<typeof ringEdges> {
  return ringEdges(ensureCCW(plot)).filter((_, i) => i !== frontIdx)
}

/** Area inside the plot at least `side` from every neighbour boundary and `front` behind the road boundary. */
export function buildableArea(plot: Ring, frame: Frame, frontIdx: number, side: number, front: number): Shape {
  const plotShape: Shape = [{ outer: ensureCCW(plot), holes: [] }]
  const cut = boolOp(plotShape, bufferSegments(sideEdges(plot, frontIdx), side), 'difference')
  return clipDepth(cut, frame, front)
}

/**
 * Allowed building volume.
 * hr: high-rise / special large (MR33 ข้อ ๔: 6 m from neighbours and road; no height cap besides the road plane).
 * lr: stays below 23 m and 10,000 m² (road setback by ROW, 3 m sides, height < 23 m).
 */
export function computeEnvelope(plot: Ring, frame: Frame, frontIdx: number, row: number, mode: 'hr' | 'lr'): Envelope {
  const rs = roadSetback(row).fromBoundary
  const front = mode === 'hr' ? Math.max(MR33_OFFSET_M, rs) : rs
  const side = mode === 'hr' ? MR33_OFFSET_M : LOWRISE_SIDE_M
  const buildable = buildableArea(plot, frame, frontIdx, side, front)
  const cap = mode === 'lr' ? HIGH_RISE_M : null

  let pieces: EnvPiece[]
  if (cap === null) {
    pieces = buildable.map((poly) => ({ poly, capZ: null }))
  } else {
    const tCap = cap / 2 - row // depth where the road plane reaches the cap
    const below = clipDepth(buildable, frame, -1e5, tCap)
    const above = clipDepth(buildable, frame, tCap)
    pieces = [...below.map((poly) => ({ poly, capZ: null })), ...above.map((poly) => ({ poly, capZ: cap }))]
  }
  const planeAtFront = planeHeight(row, front)
  return {
    mode,
    label: mode === 'hr' ? 'High-rise / special-large envelope' : 'Low-rise envelope (< 23 m, < 10,000 m²)',
    buildable,
    area: shapeArea(buildable),
    front,
    side,
    cap,
    frontHeight: cap === null ? planeAtFront : Math.min(cap, planeAtFront),
    pieces,
  }
}
