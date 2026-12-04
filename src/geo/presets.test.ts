/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { PRESETS, SITE_FRAME } from './presets'
import { loadSiteData, siteContext, type SiteData } from './siteData'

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
