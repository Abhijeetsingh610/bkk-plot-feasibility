/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Pt, Ring } from '../engine/geom'
import { PRESETS } from './presets'
import { loadSiteData, type SiteData } from './siteData'
import { segmentEntersPlot, STREET_TOL_M, streetsCrossing, type StreetSeg } from './streets'
import { studyStatus } from './studyArea'

const sq: Ring = [[0, 0], [40, 0], [40, 30], [0, 30]]
const st = (a: Pt, b: Pt, name = 'test street'): StreetSeg => ({ a, b, name })

describe('street centreline vs plot (synthetic)', () => {
  it('crossing: a street through the whole plot with both endpoints outside', () => {
    expect(segmentEntersPlot([-10, 15], [50, 15], sq)).toBe(true)
    expect(segmentEntersPlot([-10, -10], [50, 40], sq)).toBe(true) // diagonal, corner to corner
    expect(streetsCrossing(sq, [st([-10, 15], [50, 15], 'Soi A')])).toEqual(['Soi A'])
  })
  it('crossing: a street that ends inside, or lies wholly inside', () => {
    expect(segmentEntersPlot([20, -10], [20, 10], sq)).toBe(true)
    expect(segmentEntersPlot([10, 10], [30, 20], sq)).toBe(true)
  })
  it('crossing: a polyline street whose vertices are all outside (split into segments)', () => {
    expect(streetsCrossing(sq, [st([-20, 15], [-5, 15]), st([-5, 15], [45, 15]), st([45, 15], [60, 15])])).toEqual(['test street'])
  })
  it('boundary touch: running along an edge, ending on it, or touching a corner is allowed', () => {
    expect(segmentEntersPlot([-10, 0], [50, 0], sq)).toBe(false) // along the frontage edge
    expect(segmentEntersPlot([10, 0], [30, 0], sq)).toBe(false) // on part of an edge
    expect(segmentEntersPlot([20, -20], [20, 0], sq)).toBe(false) // dead-ends on the boundary
    expect(segmentEntersPlot([-10, -10], [0, 0], sq)).toBe(false) // touches a corner
    expect(segmentEntersPlot([-10, 10], [10, -10], sq)).toBe(false) // passes outside, touching only the corner
    expect(segmentEntersPlot([-10, 15], [15, -10], sq)).toBe(true) // control: cuts the corner, 2.5 m deep
  })
  it(`tolerance: a centreline up to ${STREET_TOL_M} m inside along an edge is still a touch`, () => {
    expect(segmentEntersPlot([-10, 0.8], [50, 0.8], sq)).toBe(false)
    expect(segmentEntersPlot([-10, 1.5], [50, 1.5], sq)).toBe(true)
  })
  it('concave plot: a street through the notch of an L, outside the plot, is not a crossing', () => {
    const L: Ring = [[0, 0], [40, 0], [40, 35], [20, 35], [20, 80], [0, 80]]
    expect(segmentEntersPlot([30, 45], [30, 90], L)).toBe(false) // in the notch
    expect(segmentEntersPlot([30, 45], [30, 20], L)).toBe(true) // into the lower arm
  })
})

// Runs against the bundled Overture street data, as the app does.
let data: SiteData
beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const body = readFileSync(new URL(`../../public/${url}`, import.meta.url), 'utf-8')
    return { ok: true, status: 200, json: async () => JSON.parse(body) }
  })
  data = await loadSiteData('')
  vi.unstubAllGlobals()
})

describe('street centreline vs plot (site data)', () => {
  it('default L-shape and every preset: no street crosses the plot', () => {
    expect(PRESETS[1].id).toBe('L') // the app's default plot
    for (const p of PRESETS) expect(streetsCrossing(p.plot, data.streetSegs)).toEqual([])
  })
  it('regression: the reproduced plot west of Charoen Nakhon is crossed by Krung Thon Buri Road', () => {
    const plot: Ring = [[41, -200], [41, -90], [-140, -90], [-140, -200]] // drawn top-down in the live app
    expect(studyStatus(plot, data.studyArea)).toBe('inside')
    expect(streetsCrossing(plot, data.streetSegs)).toContain('ถนนกรุงธนบุรี')
  })
  it('boundary touch: a plot whose frontage edge lies on the Charoen Nakhon centreline is allowed', () => {
    // Edge exactly on the mapped west-carriageway centreline (53.1,-80.2) → (55.3,-54.4); plot extends 25 m west.
    const plot: Ring = [[53.1, -80.2], [55.3, -54.4], [30.4, -52.3], [28.2, -78.1]]
    expect(streetsCrossing(plot, data.streetSegs)).toEqual([])
    // Control: the same plot pushed 5 m east now contains that centreline.
    expect(streetsCrossing(plot.map(([x, y]) => [x + 5, y] as Pt), data.streetSegs)).toContain('ถนนเจริญนคร')
  })
})
