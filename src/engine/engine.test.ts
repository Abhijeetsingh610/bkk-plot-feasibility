import { describe, expect, it } from 'vitest'
import { evaluate, normalizePlot } from './evaluate'
import { officeRoadTier, roadSetback } from './rules'
import { eiaCheck, eiaRiverCheck } from './checks'
import { src } from './sources'
import { shapeArea, type Ring } from './geom'
import type { Inputs, SiteContext } from './types'

const SITE: SiteContext = { riverDistance: 300, goldStationDistance: 370, btsStationDistance: 700, otherRoadEdges: [], frontageNearRoad: true }
const RECT: Ring = [[0, 0], [40, 0], [40, 80], [0, 80]] // frontage = edge 0 along y = 0
const L: Ring = [[0, 0], [40, 0], [40, 35], [20, 35], [20, 80], [0, 80]] // concave L, 2,300 m²

const base = (over: Partial<Inputs> = {}): Inputs => ({ plot: RECT, frontIdx: 0, row: 30, type: 'condo', stationMode: 'ignore', opShare: 1, site: SITE, ...over })
const near = (a: number, b: number, tol = 1) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol)

describe('rules', () => {
  it('road setback switches at 10 m and 20 m', () => {
    expect(roadSetback(8).fromBoundary).toBeCloseTo(2) // 6 m from centreline − 4 m half-width
    expect(roadSetback(10).fromBoundary).toBeCloseTo(1)
    expect(roadSetback(20).fromBoundary).toBeCloseTo(2)
    expect(roadSetback(20.1).fromBoundary).toBeCloseTo(2)
    expect(roadSetback(16).fromBoundary).toBeCloseTo(1.6)
  })
  it('office tiers need both road width and frontage (ข้อ ๑๕ (๑๒) + ข้อ ๓๖)', () => {
    expect(officeRoadTier(30, 40).cap).toBe(10_000)
    expect(officeRoadTier(29.9, 40).cap).toBe(5_000)
    expect(officeRoadTier(30, 25).cap).toBe(5_000) // 30 m road but side < 30 m
    expect(officeRoadTier(15.9, 40).cap).toBe(2_000)
    expect(officeRoadTier(11.9, 40).cap).toBe(1_000)
  })
})

describe('hand-worked example: 40 × 80 m, ROW 30 m, condo', () => {
  const ev = evaluate(base())
  it('FAR ceiling and envelope', () => {
    expect(ev.ok).toBe(true)
    expect(ev.plotArea).toBe(3200)
    expect(ev.caps.farGfa).toBe(19_200)
    near(ev.envelopes.hr.area, 28 * 68, 0.5)
    expect(ev.envelopes.hr.frontHeight).toBe(72) // local road-plane limit at the 6 m line
    near(ev.envelopes.lr.area, 34 * 75, 0.5) // 2 m front (ROW > 20), 3 m sides
  })
  it('concept A fills the 6 m footprint: 10 floors, FAR binds', () => {
    const a = ev.concepts.find((c) => c.id === 'block')!
    near(a.footprint, 1904, 0.5)
    expect(a.floors.length).toBe(10)
    near(a.gfa, 19_040, 5)
    expect(a.height).toBeCloseTo(32)
    expect(a.checks.find((c) => c.id === 'far')!.status).toBe('pass')
    expect(a.checks.find((c) => c.id === 'open')!.status).toBe('pass')
  })
  it('concept B: 2-floor podium + 22 × 44 m tower at the back', () => {
    const b = ev.concepts.find((c) => c.id === 'tower')!
    expect(b.masses).toHaveLength(2)
    near(shapeArea(b.masses[1].shape), 968, 0.5)
    expect(b.masses[1].floors).toBe(15)
    near(b.gfa, 3808 + 15 * 968, 5)
    expect(b.checks.find((c) => c.id === 'plane')!.status).toBe('pass')
  })
  it('concept C stays under 23 m and 10,000 m²', () => {
    const c = ev.concepts.find((x) => x.id === 'low')!
    expect(c.height).toBeLessThan(23)
    expect(c.gfa).toBeLessThan(10_000)
    expect(c.floors.length).toBe(7)
    expect(c.classification.highRise || c.classification.specialLarge).toBe(false)
  })
  it('every concept: floor schedule = masses = GFA', () => {
    for (const c of ev.concepts) {
      const fromFloors = c.floors.reduce((s, f) => s + f.area, 0)
      const fromMasses = c.masses.reduce((s, m) => s + m.floors * shapeArea(m.shape), 0)
      near(fromFloors, c.gfa, 0.01)
      near(fromMasses, c.gfa, 0.01)
      expect(c.gfa).toBeLessThanOrEqual(ev.caps.farGfa + 0.01)
    }
  })
})

describe('office: 29.9 m vs 30 m and the station exception', () => {
  it('30 m road → 10,000 m² cap binds', () => {
    const ev = evaluate(base({ type: 'office' }))
    expect(ev.caps.gfaCap).toBe(10_000)
    expect(ev.caps.binding).toMatch(/office use cap/)
  })
  it('29.9 m road → 5,000 m²; relying on the station restores 10,000 m² as Needs verification', () => {
    const ev = evaluate(base({ type: 'office', row: 29.9 }))
    expect(ev.caps.gfaCap).toBe(5_000)
    const rely = evaluate(base({ type: 'office', row: 29.9, stationMode: 'rely' }))
    expect(rely.caps.gfaCap).toBe(10_000)
    for (const c of rely.concepts) {
      expect(c.checks.find((x) => x.id === 'use')!.status).toBe(c.gfa > 5_000 ? 'verify' : 'pass')
    }
    expect(rely.concepts.some((c) => c.gfa > 5_000)).toBe(true)
  })
  it('operating area kept separate from GFA', () => {
    const ev = evaluate(base({ type: 'office', opShare: 0.8 }))
    expect(ev.caps.gfaCap).toBe(10_000 / 0.8)
  })
  it('tower disappears with a reason when the podium uses up a 5,000 m² cap', () => {
    const ev = evaluate(base({ type: 'office', row: 29.9 }))
    expect(ev.concepts.find((c) => c.id === 'tower')).toBeUndefined()
    expect(ev.unavailable.find((u) => u.id === 'tower')!.reason).toMatch(/podium/)
  })
})

describe('L-shaped plot', () => {
  const ev = evaluate(base({ plot: L }))
  it('envelope follows the concave outline', () => {
    expect(ev.plotArea).toBe(2300)
    // 6 m from neighbours: lower arm [6,34]×[6,29] ∪ upper arm [6,14]×[29,74], plus the square
    // [14,20]×[29,35] minus a quarter circle of r = 6 around the reflex corner (20,35)
    near(ev.envelopes.hr.area, 28 * 23 + 8 * 45 + (36 - Math.PI * 9), 0.5)
  })
  it('rounded reflex-corner setbacks do not trip the neighbour-distance check', () => {
    expect(ev.concepts.length).toBe(3)
    for (const c of ev.concepts) {
      expect(c.checks.find((x) => x.id === 'side')!.status).toBe('pass')
      expect(c.verdict).not.toBe('fail')
    }
  })
  it('high-rise concepts fail when ROW drops below 10 m', () => {
    const narrow = evaluate(base({ plot: L, row: 9.9 }))
    for (const c of narrow.concepts.filter((x) => x.classification.highRise || x.classification.specialLarge)) {
      expect(c.checks.find((x) => x.id === 'access')!.status).toBe('fail')
      expect(c.verdict).toBe('fail')
    }
  })
  it('a 25 m frontage loses the 10,000 m² office tier on a 30 m road', () => {
    const narrowFront: Ring = [[0, 0], [25, 0], [25, 40], [45, 40], [45, 80], [0, 80]]
    expect(evaluate(base({ plot: narrowFront, type: 'office' })).caps.office!.roadCap).toBe(5_000)
  })
})

describe('validation', () => {
  it('rejects a self-crossing outline', () => {
    const bow: Ring = [[0, 0], [40, 80], [40, 0], [0, 80]]
    expect(evaluate(base({ plot: bow })).ok).toBe(false)
  })
  it('clockwise input keeps the same physical frontage', () => {
    const cw = [...RECT].reverse() // edges: (0,80)-(40,80) is idx 0 … (40,0)-(0,0) is idx 2
    const n = normalizePlot(cw, 2)
    expect(n.plot[n.frontIdx]).toEqual([0, 0])
    expect(evaluate(base({ plot: cw, frontIdx: 2 })).envelopes.hr.frontHeight).toBe(72)
  })
})

describe('EIA row', () => {
  it('regression: a 36 m office under 10,000 m² is screened in by height (item 27.3), never "Below threshold"', () => {
    const r = eiaCheck('office', 9106, 36)
    expect(r.status).toBe('review')
    expect(r.measured).toContain('EIA required')
    expect(r.measured).toContain('36.0 m ≥ 23 m')
    expect(r.measured).not.toMatch(/Below threshold|Not triggered/)
  })
  it('office: area alone triggers at 10,000 m²; neither → "Below Item 27.3 thresholds"', () => {
    expect(eiaCheck('office', 10000, 20)).toMatchObject({ status: 'review', measured: expect.stringContaining('10,000 m² ≥ 10,000 m²') })
    expect(eiaCheck('office', 8260, 20)).toMatchObject({ status: 'pass', measured: 'Below Item 27.3 thresholds: 20.0 m < 23 m and 8,260 m² < 10,000 m²' })
    expect(eiaCheck('office', 9000, 23)).toMatchObject({ status: 'review' }) // 23 m is "or more"
  })
  it('condo: usable area and units are not modelled → always Needs verification, GFA shown as context', () => {
    const small = eiaCheck('condo', 3894, 16)
    expect(small.status).toBe('verify')
    expect(small.measured).toContain('usable area and unit count unknown')
    const big = eiaCheck('condo', 19040, 32)
    expect(big.status).toBe('verify')
    expect(big.measured).toContain('usable area not modelled')
    for (const r of [small, big]) expect(r.measured).not.toMatch(/Below threshold|Not triggered/)
  })
  it('default L-shape, office, ROW 30 m: concept A (36 m, 9,106 m²) checklist says EIA required', () => {
    const L: Ring = [[0, 0], [40, 0], [40, 35], [20, 35], [20, 80], [0, 80]]
    const ev = evaluate({ plot: L, frontIdx: 0, row: 30, type: 'office', stationMode: 'ignore', opShare: 1, site: SITE })
    const a = ev.concepts.find((c) => c.id === 'block')!
    expect(a.height).toBeGreaterThanOrEqual(23)
    expect(a.gfa).toBeLessThan(10000)
    const row = a.checks.find((k) => k.id === 'eia')!
    expect(row.status).toBe('review')
    expect(row.measured).toMatch(/^EIA required/)
    for (const c of ev.concepts) expect(c.checks.find((k) => k.id === 'eia')!.measured).not.toMatch(/Below threshold/)
  })
  it('every small-condo concept shows Needs verification on the EIA row', () => {
    const ev = evaluate({ plot: [[0, 0], [20, 0], [20, 30], [0, 30]], frontIdx: 0, row: 30, type: 'condo', stationMode: 'ignore', opShare: 1, site: SITE })
    expect(ev.concepts.length).toBeGreaterThan(0)
    for (const c of ev.concepts) expect(c.checks.find((k) => k.id === 'eia')?.status).toBe('verify')
  })
  it('rows cite the original MONRE notice (20 Dec 2566): item 27.3 for offices, item 31 for condos', () => {
    const notice = 'https://www.onep.go.th/wp-content/uploads/2024/01/2567-01-05-p240-mnre-announcement.pdf'
    const office = eiaCheck('office', 8260, 20)
    const condo = eiaCheck('condo', 3894, 16)
    expect(office.label).toContain('Item 27.3')
    expect(office.source).toMatchObject({ cite: expect.stringContaining('๒๗.๓'), url: `${notice}#page=23` })
    expect(condo.label).toContain('Item 31')
    expect(condo.source).toMatchObject({ cite: expect.stringContaining('๓๑'), url: `${notice}#page=24` })
    expect(src('eia-river').url).toBe(`${notice}#page=23`)
  })
  it('item 27.1 is a separate review row only where an item-27-size building may adjoin the river', () => {
    expect(eiaRiverCheck(9106, 36, 20)).toMatchObject({ id: 'eia-river', status: 'review', label: expect.stringContaining('Item 27.1') })
    expect(eiaRiverCheck(12000, 20, null)).toMatchObject({ status: 'review', measured: expect.stringContaining('river distance unknown') })
    expect(eiaRiverCheck(9106, 36, 250)).toBeNull() // adjacency resolved: far from the river
    expect(eiaRiverCheck(8260, 20, 20)).toBeNull() // below item-27 size: 27.1 cannot apply
  })
})
