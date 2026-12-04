import type { Frame, Ring } from '../engine/geom'
import { fromFrame } from '../engine/geom'
import { toLocal } from './local'

/**
 * Provisional parcel scenario on the inland (west) side of Charoen Nakhon Rd, ~13.7222 N.
 * The frontage line is placed 15 m west of the mapped road centre (half of the assumed 30 m ROW).
 * Not a surveyed parcel: today the strip holds ~14 small buildings (largest 213 m², Overture footprints).
 */
const centreS = toLocal([100.50887, 13.72206]) // west carriageway, south point (Overture segment)
const centreN = toLocal([100.50892, 13.72268]) // west carriageway, north point
const dx = centreN[0] - centreS[0]
const dy = centreN[1] - centreS[1]
const len = Math.hypot(dx, dy)
const u: [number, number] = [dx / len, dy / len] // along the road, northward
const n: [number, number] = [-u[1], u[0]] // west, into the plot
const anchor = toLocal([100.50898, 13.7228]) // reference point on the road centre
/**
 * Plots start 66 m south of the reference point, between Soi Charoen Nakhon 14 (~81 m south) and
 * Soi Suttharam 3 (~14 m south) in Overture's road data, so every preset has a single public-road frontage.
 * (At the reference point itself the 40 m-wide presets sat on top of Soi Charoen Nakhon 12.)
 */
const ALONG_OFFSET_M = -66
const A: [number, number] = [anchor[0] + n[0] * 15 + u[0] * ALONG_OFFSET_M, anchor[1] + n[1] * 15 + u[1] * ALONG_OFFSET_M]

export const SITE_FRAME: Frame = { A, u, n, len: 1 }

const at = (pts: [number, number][]): Ring => pts.map(([s, t]) => fromFrame(SITE_FRAME, s, t))

export interface Preset { id: string; label: string; plot: Ring; frontIdx: number; note: string }

export const PRESETS: Preset[] = [
  { id: 'rect', label: 'Rectangle 40 × 80 m', plot: at([[0, 0], [40, 0], [40, 80], [0, 80]]), frontIdx: 0, note: '3,200 m² (2 rai) — the hand-worked example.' },
  { id: 'L', label: 'L-shape', plot: at([[0, 0], [40, 0], [40, 35], [20, 35], [20, 80], [0, 80]]), frontIdx: 0, note: '2,300 m², concave: 40 m frontage, 20 m rear arm.' },
  { id: 'irregular', label: 'Irregular', plot: at([[0, 0], [40, 0], [44, 28], [27, 40], [33, 76], [5, 70], [-3, 30]]), frontIdx: 0, note: 'Seven-sided, one reflex corner.' },
]
