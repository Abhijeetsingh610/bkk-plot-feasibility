/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { PRESETS, SITE_FRAME } from './presets'
import { loadSiteData, siteContext, type SiteData } from './siteData'
import { studyStatus } from './studyArea'
import { shapeArea, type Ring } from '../engine/geom'
import { toLocal } from './local'

// Runs the app's own road-frontage detection against the bundled Overture road data.
let data: SiteData
beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const body = readFileSync(new URL(`../../public/${url}`, import.meta.url), 'utf-8')
    return { ok: true, status: 200, json: async () => JSON.parse(body) }
  })
  data = await loadSiteData('')
  vi.unstubAllGlobals()
})

describe('provisional parcel presets', () => {
  for (const p of PRESETS) {
    it(`${p.id}: frontage on Charoen Nakhon, no second road frontage`, () => {
      const ctx = siteContext(data, p.plot, p.frontIdx, 30)
      expect(ctx.frontageNearRoad).toBe(true)
      expect(ctx.otherRoadEdges).toEqual([])
    })
  }

  it('still flags a second frontage: L-shape moved 66 m north onto Soi Charoen Nakhon 12', () => {
    const L = PRESETS.find((p) => p.id === 'L')!
    const moved = L.plot.map(([x, y]) => [x + SITE_FRAME.u[0] * 66, y + SITE_FRAME.u[1] * 66] as [number, number])
    const ctx = siteContext(data, moved, L.frontIdx, 30)
    expect(ctx.otherRoadEdges).toEqual([1]) // the 35 m side edge runs along the soi
  })

  it('default plot keeps the site facts the rules depend on', () => {
    const L = PRESETS.find((p) => p.id === 'L')!
    const c = siteContext(data, L.plot, L.frontIdx, 30)
    expect(c.riverDistance).toBeGreaterThan(55) // outside the BB42 riverbank band
    expect(c.goldStationDistance).toBeLessThan(500) // station exception can be relied on (Needs verification)
  })
})

describe('study area guard', () => {
  const shift = (r: Ring, dx: number, dy: number): Ring => r.map(([x, y]) => [x + dx, y + dy])
  const L = () => PRESETS.find((p) => p.id === 'L')!.plot

  it('is one polygon on the Khlong San bank, a sensible size', () => {
    expect(data.studyArea).toHaveLength(1)
    const km2 = shapeArea(data.studyArea) / 1e6
    expect(km2).toBeGreaterThan(0.5)
    expect(km2).toBeLessThan(2.5)
  })
  it('every preset is inside', () => {
    for (const p of PRESETS) expect(studyStatus(p.plot, data.studyArea)).toBe('inside')
  })
  it('a plot 3 km away is outside', () => {
    expect(studyStatus(shift(L(), 3000, 0), data.studyArea)).toBe('outside')
  })
  it('a plot straddling the west boundary is partial', () => {
    const minX = Math.min(...data.studyArea[0].outer.map((p) => p[0]))
    const plot = L()
    const px = Math.min(...plot.map((p) => p[0]))
    expect(studyStatus(shift(plot, minX - px - 15, 0), data.studyArea)).toBe('partial')
  })
  it('a plot on the east bank (across the river, Bang Rak) is outside', () => {
    const east = toLocal([100.5150, 13.7240])
    const sq: Ring = [[0, 0], [30, 0], [30, 30], [0, 30]].map(([x, y]) => [east[0] + x, east[1] + y])
    expect(studyStatus(sq, data.studyArea)).toBe('outside')
  })
  it('a plot drawn around the whole study area is partial, not inside', () => {
    const big: Ring = [[-5000, -5000], [5000, -5000], [5000, 5000], [-5000, 5000]]
    expect(studyStatus(big, data.studyArea)).toBe('partial')
  })
})

