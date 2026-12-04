import { expect, it } from 'vitest'
import { evaluate } from '../engine/evaluate'
import type { Ring } from '../engine/geom'

// Every edit re-runs the whole engine; keep it well inside one animation frame budget.
const site = { riverDistance: 300, goldStationDistance: 370, btsStationDistance: 700, otherRoadEdges: [], frontageNearRoad: true }
const shapes: Record<string, Ring> = {
  rect: [[0, 0], [40, 0], [40, 80], [0, 80]],
  L: [[0, 0], [40, 0], [40, 35], [20, 35], [20, 80], [0, 80]],
  irregular: [[0, 0], [46, 0], [52, 28], [31, 40], [38, 76], [5, 70], [-3, 30]],
  big: [[0, 0], [120, 0], [125, 90], [60, 140], [-10, 110]],
}

it('evaluates any preset shape in under 40 ms', () => {
  for (const plot of Object.values(shapes)) for (const type of ['condo', 'office'] as const) {
    evaluate({ plot, frontIdx: 0, row: 30, type, stationMode: 'ignore', opShare: 1, site }) // warm-up
    const t0 = performance.now()
    for (let i = 0; i < 5; i++) evaluate({ plot, frontIdx: 0, row: 30, type, stationMode: 'ignore', opShare: 1, site })
    expect((performance.now() - t0) / 5).toBeLessThan(40)
  }
})
