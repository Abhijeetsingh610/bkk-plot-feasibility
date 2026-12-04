import { MercatorCoordinate } from 'maplibre-gl'
import type { Pt, Ring } from '../engine/geom'

/** Site origin: Charoen Nakhon Rd, Khlong San. Local metres are measured in Web-Mercator units scaled at this point,
 * so the 3D layer and the rules engine use exactly the same geometry. Scale error over 1 km is < 0.01%. */
export const ORIGIN: [number, number] = [100.5084, 13.723]
const o = MercatorCoordinate.fromLngLat(ORIGIN, 0)
export const ORIGIN_MERC = o
export const MERC_PER_M = o.meterInMercatorCoordinateUnits()

export function toLocal(lngLat: [number, number]): Pt {
  const m = MercatorCoordinate.fromLngLat(lngLat, 0)
  return [(m.x - o.x) / MERC_PER_M, -(m.y - o.y) / MERC_PER_M]
}

export function toLngLat(p: Pt): [number, number] {
  const ll = new MercatorCoordinate(o.x + p[0] * MERC_PER_M, o.y - p[1] * MERC_PER_M, 0).toLngLat()
  return [ll.lng, ll.lat]
}

export const ringToLngLat = (r: Ring): [number, number][] => r.map(toLngLat)

export function closed<T>(r: T[]): T[] {
  return r.length ? [...r, r[0]] : r
}
