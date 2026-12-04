import { useEffect, useMemo, useState } from 'react'
import { evaluate, normalizePlot } from './engine/evaluate'
import type { Ring } from './engine/geom'
import type { BuildingType } from './engine/rules'
import type { StationMode } from './engine/types'
import { loadSiteData, siteContext, type SiteData } from './geo/siteData'
import { PRESETS } from './geo/presets'
import { type EnvView, MapView } from './map/MapView'
import { InputsPanel } from './ui/InputsPanel'
import { ResultsPanel } from './ui/ResultsPanel'
import { MapHud } from './ui/MapHud'
import { StudyAreaPanel } from './ui/StudyAreaPanel'
import { studyMessage, studyStatus } from './geo/studyArea'
import { STREET_MESSAGE, streetsCrossing } from './geo/streets'
import { StreetCrossingPanel } from './ui/StreetCrossingPanel'

export interface AppState {
  plot: Ring
  frontIdx: number
  row: number
  type: BuildingType
  stationMode: StationMode
  opShare: number
  envView: EnvView
  conceptId: string
  drawing: boolean
}

const initial: AppState = {
  plot: PRESETS[1].plot,
  frontIdx: PRESETS[1].frontIdx,
  row: 30,
  type: 'condo',
  stationMode: 'ignore',
  opShare: 1,
  envView: 'hr',
  conceptId: 'block',
  drawing: false,
}

export default function App() {
  const [data, setData] = useState<SiteData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [s, setS] = useState<AppState>(initial)
  const [focusKey, setFocusKey] = useState(0)
  const patch = (p: Partial<AppState>) => setS((prev) => ({ ...prev, ...p }))

  useEffect(() => {
    loadSiteData(import.meta.env.BASE_URL).then(setData).catch((e: unknown) => setLoadError(e instanceof Error ? e.message : 'Failed to load site data'))
  }, [])

  const site = useMemo(() => (data ? siteContext(data, s.plot, s.frontIdx, s.row) : null), [data, s.plot, s.frontIdx, s.row])
  const ev = useMemo(
    () => evaluate({ plot: s.plot, frontIdx: s.frontIdx, row: s.row, type: s.type, stationMode: s.stationMode, opShare: s.opShare, site: site ?? { riverDistance: null, goldStationDistance: null, btsStationDistance: null, otherRoadEdges: [], frontageNearRoad: true } }),
    [s.plot, s.frontIdx, s.row, s.type, s.stationMode, s.opShare, site],
  )
  const concept = ev.concepts.find((c) => c.id === s.conceptId) ?? null
  // Results are shown only for plots wholly inside the supported study area.
  const study = useMemo(() => (data ? studyStatus(s.plot, data.studyArea) : 'inside'), [data, s.plot])
  const inside = study === 'inside'
  // ...and only when no mapped street centreline runs through the plot interior.
  const streets = useMemo(() => (data && inside ? streetsCrossing(s.plot, data.streetSegs) : []), [data, inside, s.plot])
  const blocked = !inside || streets.length > 0

  const setPlot = (plot: Ring, frontIdx: number) => {
    const n = normalizePlot(plot, frontIdx)
    patch({ plot: n.plot, frontIdx: n.frontIdx })
  }
  const onDrawDone = (plot: Ring) => {
    const n = normalizePlot(plot, 0)
    // frontage: the edge that runs along a mapped road, if any
    let front = n.frontIdx
    if (data) {
      for (let i = 0; i < n.plot.length; i++) {
        if (siteContext(data, n.plot, i, s.row).frontageNearRoad) { front = i; break }
      }
    }
    patch({ plot: n.plot, frontIdx: front, drawing: false })
  }

  if (loadError) return <div className="loading">Could not load site data: {loadError}</div>
  if (!data) return <div className="loading">Loading Charoen Nakhon site data…</div>

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Plot feasibility · Bangkok ย.8</h1>
          <p>High-density residential zone · Charoen Nakhon Rd, Khlong San · rules in force: Bangkok Comprehensive Plan 2556</p>
        </div>
        <div className="top-note">Concept tool for pre-architect feasibility. Not a permit check — every “Needs verification” item must be confirmed.</div>
      </header>
      <InputsPanel
        s={s}
        ev={ev}
        data={data}
        inside={inside}
        blocked={blocked}
        onPatch={patch}
        onPreset={(id) => {
          const p = PRESETS.find((x) => x.id === id)!
          patch({ plot: p.plot, frontIdx: p.frontIdx, drawing: false })
          setFocusKey((k) => k + 1)
        }}
      />
      <main className="center">
        <MapView
          data={data}
          plot={s.plot}
          frontIdx={s.frontIdx}
          row={s.row}
          ev={ev}
          envView={s.envView}
          concept={concept}
          drawing={s.drawing}
          suppressed={blocked}
          focusKey={focusKey}
          onPlotChange={setPlot}
          onFrontChange={(i) => patch({ frontIdx: i })}
          onDrawDone={onDrawDone}
        />
        {!s.drawing && study !== 'inside' && <div className="map-banner error">{studyMessage(study)}</div>}
        {!s.drawing && inside && streets.length > 0 && <div className="map-banner error">{STREET_MESSAGE}</div>}
        {!ev.ok && !s.drawing && !blocked && <div className="map-banner error">{ev.errors.join(' ')}</div>}
        {s.drawing && <div className="map-banner">Click to place corners. Click the first corner or double-click to finish.</div>}
        {ev.ok && !blocked && !s.drawing && <MapHud ev={ev} conceptId={s.conceptId} envView={s.envView} />}
      </main>
      {study !== 'inside'
        ? <StudyAreaPanel status={study} />
        : streets.length > 0
          ? <StreetCrossingPanel streets={streets} />
          : <ResultsPanel ev={ev} conceptId={s.conceptId} onSelect={(id) => patch({ conceptId: id })} />}
    </div>
  )
}
