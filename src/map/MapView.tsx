import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Map as MlMap, NavigationControl, Popup, ScaleControl, setWorkerUrl, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Feature, FeatureCollection } from 'geojson'
import { frameFromEdge, fromFrame, type Pt, type Ring, ensureCCW } from '../engine/geom'
import type { Concept, Envelope, Evaluation } from '../engine/types'
import { closed, ringToLngLat, toLngLat, toLocal } from '../geo/local'
import { buildingsInside, type SiteData } from '../geo/siteData'
import { MassingLayer } from './threeLayer'

export type EnvView = 'hr' | 'lr' | 'none'

export interface MapViewProps {
  data: SiteData
  plot: Ring
  frontIdx: number
  row: number
  ev: Evaluation
  envView: EnvView
  concept: Concept | null
  drawing: boolean
  /** Plot is not wholly inside the study area: hide envelope, concepts and road strip, keep the sketch editable. */
  suppressed: boolean
  focusKey: number
  onPlotChange: (plot: Ring, frontIdx: number) => void
  onFrontChange: (idx: number) => void
  onDrawDone: (plot: Ring) => void
}

// Vite bundles the module worker (and its shared chunk) and hands back its URL.
setWorkerUrl(workerUrl)

type GJ = FeatureCollection
const fc = (features: Feature[]): GJ => ({ type: 'FeatureCollection', features })
const STYLE = 'https://tiles.openfreemap.org/styles/positron'

function circle(c: Pt, r: number, n = 72): [number, number][] {
  return closed(Array.from({ length: n }, (_, i) => toLngLat([c[0] + r * Math.cos((2 * Math.PI * i) / n), c[1] + r * Math.sin((2 * Math.PI * i) / n)])))
}

function plotFeatures(plot: Ring, frontIdx: number, row: number) {
  const ll = ringToLngLat(plot)
  const edges = plot.map((p, i) => ({
    type: 'Feature' as const,
    properties: { idx: i, front: i === frontIdx ? 1 : 0 },
    geometry: { type: 'LineString' as const, coordinates: [toLngLat(p), toLngLat(plot[(i + 1) % plot.length])] },
  }))
  const verts = plot.map((p, i) => ({ type: 'Feature' as const, properties: { idx: i }, geometry: { type: 'Point' as const, coordinates: toLngLat(p) } }))
  const mids = plot.map((p, i) => {
    const q = plot[(i + 1) % plot.length]
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    return { type: 'Feature' as const, properties: { idx: i, len: `${len.toFixed(1)} m` }, geometry: { type: 'Point' as const, coordinates: toLngLat([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]) } }
  })
  let strip: Feature[] = []
  let far: Feature[] = []
  if (plot.length >= 3 && frontIdx < plot.length) {
    const ccw = ensureCCW(plot)
    const sameDir = ccw === plot
    const f = frameFromEdge(plot, sameDir ? frontIdx : (plot.length - 2 - frontIdx + 2 * plot.length) % plot.length)
    const a = fromFrame(f, 0, 0)
    const b = fromFrame(f, f.len, 0)
    const c = fromFrame(f, f.len, -row)
    const d = fromFrame(f, 0, -row)
    strip = [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [closed([a, b, c, d].map(toLngLat))] } }]
    far = [{ type: 'Feature', properties: { label: `Opposite road boundary · ROW ${row} m` }, geometry: { type: 'LineString', coordinates: [toLngLat(d), toLngLat(c)] } }]
  }
  return {
    plot: fc(plot.length >= 3 ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [closed(ll)] } }] : []),
    edges: fc(edges),
    verts: fc(verts),
    mids: fc(mids),
    strip: fc(strip),
    far: fc(far),
  }
}

function buildableFeatures(env: Envelope | null): GJ {
  if (!env) return fc([])
  return fc(env.buildable.map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [closed(ringToLngLat(p.outer)), ...p.holes.map((h) => closed(ringToLngLat(h)))] } })))
}

export function MapView(props: MapViewProps) {
  const el = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const layerRef = useRef<MassingLayer | null>(null)
  const readyRef = useRef(false)
  const live = useRef(props)
  useLayoutEffect(() => { live.current = props })
  const draft = useRef<Ring>([])
  const [loaded, setLoaded] = useState(false)

  // create map once
  useEffect(() => {
    if (!el.current) return
    const map = new MlMap({
      container: el.current,
      style: STYLE,
      center: toLngLat(centroid(props.plot)),
      zoom: 17.2,
      pitch: 58,
      bearing: -28,
      maxPitch: 80,
      attributionControl: { compact: true, customAttribution: 'Context: © Overture Maps Foundation' },
    })
    mapRef.current = map
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right')
    map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-right')

    map.on('load', () => {
      for (const l of map.getStyle().layers ?? []) {
        if (l.id.includes('building')) map.setLayoutProperty(l.id, 'visibility', 'none')
      }
      const add = (id: string, data: GJ | string) => map.addSource(id, { type: 'geojson', data })
      add('ctx', live.current.data.buildingsUrl)
      add('row-strip', fc([]))
      add('row-far', fc([]))
      add('plot', fc([]))
      add('edges', fc([]))
      add('verts', fc([]))
      add('mids', fc([]))
      add('buildable', fc([]))
      add('draft', fc([]))
      const study = live.current.data.studyArea.map((p) => [closed(p.outer).map(toLngLat), ...p.holes.map((h) => closed(h).map(toLngLat))])
      add('study', fc(study.map((rings) => ({ type: 'Feature', properties: { label: 'Study area · Charoen Nakhon, Khlong San' }, geometry: { type: 'Polygon', coordinates: rings } }))))
      const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]
      add('study-mask', fc([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, ...study.map((rings) => [...rings[0]].reverse())] } }]))
      add('stations', fc(live.current.data.stations.map((s) => ({ type: 'Feature', properties: { name: s.name, line: s.line }, geometry: { type: 'Point', coordinates: s.lngLat } }))))
      add('station-rings', fc(live.current.data.stations.filter((s) => s.name.includes('Charoen Nakhon') || s.name.includes('Krung Thon Buri')).map((s) => ({ type: 'Feature', properties: { line: s.line }, geometry: { type: 'LineString', coordinates: circle(s.p, 500) } }))))

      map.addLayer({ id: 'row-strip', type: 'fill', source: 'row-strip', paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.18 } })
      map.addLayer({ id: 'row-far', type: 'line', source: 'row-far', paint: { 'line-color': '#b45309', 'line-width': 2, 'line-dasharray': [2, 2] } })
      map.addLayer({ id: 'row-far-label', type: 'symbol', source: 'row-far', layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'label'], 'text-size': 12, 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#92400e', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } })
      map.addLayer({ id: 'station-rings', type: 'line', source: 'station-rings', paint: { 'line-color': ['match', ['get', 'line'], 'gold', '#ca8a04', '#16a34a'], 'line-width': 1.5, 'line-dasharray': [3, 3], 'line-opacity': 0.8 } })
      map.addLayer({ id: 'stations', type: 'circle', source: 'stations', paint: { 'circle-radius': 6, 'circle-color': ['match', ['get', 'line'], 'gold', '#eab308', '#22c55e'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } })
      map.addLayer({ id: 'stations-label', type: 'symbol', source: 'stations', layout: { 'text-field': ['get', 'name'], 'text-size': 11, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#374151', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } })
      map.addLayer({ id: 'study-mask', type: 'fill', source: 'study-mask', paint: { 'fill-color': '#1f2937', 'fill-opacity': 0.16 } })
      map.addLayer({ id: 'study-line', type: 'line', source: 'study', paint: { 'line-color': '#047857', 'line-width': 2.5, 'line-dasharray': [4, 2] } })
      map.addLayer({ id: 'study-label', type: 'symbol', source: 'study', layout: { 'symbol-placement': 'line', 'symbol-spacing': 350, 'text-field': ['get', 'label'], 'text-size': 12, 'text-font': ['Noto Sans Regular'], 'text-offset': [0, 0.9] }, paint: { 'text-color': '#065f46', 'text-halo-color': '#fff', 'text-halo-width': 1.8 } })
      map.addLayer({ id: 'plot-fill', type: 'fill', source: 'plot', paint: { 'fill-color': '#ef4444', 'fill-opacity': 0.08 } })
      map.addLayer({ id: 'buildable', type: 'line', source: 'buildable', paint: { 'line-color': '#2563eb', 'line-width': 1.5, 'line-dasharray': [3, 2] } })
      map.addLayer({
        id: 'ctx-3d', type: 'fill-extrusion', source: 'ctx',
        paint: {
          'fill-extrusion-color': ['match', ['get', 'hs'], 'estimated', '#d7dbe2', '#9aa7b8'],
          'fill-extrusion-height': ['get', 'h'],
          'fill-extrusion-opacity': 0.9,
        },
      })
      const layer = new MassingLayer()
      layerRef.current = layer
      map.addLayer(layer)
      map.addLayer({ id: 'edges-line', type: 'line', source: 'edges', paint: { 'line-color': ['case', ['==', ['get', 'front'], 1], '#f97316', '#dc2626'], 'line-width': ['case', ['==', ['get', 'front'], 1], 5, 2.5] } })
      map.addLayer({ id: 'edges-hit', type: 'line', source: 'edges', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 16 } })
      map.addLayer({ id: 'mids', type: 'circle', source: 'mids', paint: { 'circle-radius': 4, 'circle-color': '#fff', 'circle-stroke-color': '#dc2626', 'circle-stroke-width': 1.5, 'circle-opacity': 0.9 } })
      map.addLayer({ id: 'mid-labels', type: 'symbol', source: 'mids', layout: { 'text-field': ['get', 'len'], 'text-size': 11, 'text-offset': [0, -1.1], 'text-font': ['Noto Sans Regular'], 'text-allow-overlap': true }, paint: { 'text-color': '#7f1d1d', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } })
      map.addLayer({ id: 'verts', type: 'circle', source: 'verts', paint: { 'circle-radius': 6.5, 'circle-color': '#dc2626', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } })
      map.addLayer({ id: 'draft', type: 'line', source: 'draft', paint: { 'line-color': '#7c3aed', 'line-width': 2.5, 'line-dasharray': [2, 1] } })
      readyRef.current = true
      sync()
      map.once('idle', () => setLoaded(true))
    })

    // ---- editing ----
    let drag: { idx: number } | null = null
    let raf = 0
    const stopDrag = () => {
      if (!drag) return
      drag = null
      map.dragPan.enable()
      map.getCanvas().style.cursor = ''
    }
    const startDrag = (idx: number) => {
      drag = { idx }
      map.dragPan.disable()
      map.getCanvas().style.cursor = 'grabbing'
    }
    map.on('mousedown', 'verts', (e) => {
      if (live.current.drawing) return
      e.preventDefault()
      startDrag(Number(e.features![0].properties.idx))
    })
    map.on('mousedown', 'mids', (e) => {
      if (live.current.drawing) return
      e.preventDefault()
      const i = Number(e.features![0].properties.idx)
      const { plot, frontIdx } = live.current
      const next = [...plot.slice(0, i + 1), toLocal([e.lngLat.lng, e.lngLat.lat]), ...plot.slice(i + 1)]
      live.current.onPlotChange(next, frontIdx > i ? frontIdx + 1 : frontIdx)
      startDrag(i + 1)
    })
    map.on('mousemove', (e: MapMouseEvent) => {
      if (live.current.drawing) {
        const pts = [...draft.current, toLocal([e.lngLat.lng, e.lngLat.lat])]
        ;(map.getSource('draft') as GeoJSONSource | undefined)?.setData(fc(pts.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts.map(toLngLat) } }] : []))
        return
      }
      if (!drag) return
      const p = toLocal([e.lngLat.lng, e.lngLat.lat])
      const idx = drag.idx
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const { plot, frontIdx } = live.current
        if (idx >= plot.length) return
        live.current.onPlotChange(plot.map((q, k) => (k === idx ? p : q)), frontIdx)
      })
    })
    map.on('mouseup', stopDrag)
    map.getCanvas().addEventListener('mouseleave', stopDrag)
    map.on('contextmenu', 'verts', (e) => {
      const i = Number(e.features![0].properties.idx)
      const { plot, frontIdx } = live.current
      if (plot.length <= 3) return
      const n = plot.length
      const next = plot.filter((_, k) => k !== i)
      // deleting vertex i merges edges i−1 and i into edge i−1
      let f = frontIdx
      if (frontIdx === i || frontIdx === (i - 1 + n) % n) f = (i - 1 + n) % n
      else if (frontIdx > i) f = frontIdx - 1
      live.current.onPlotChange(next, Math.min(f, next.length - 1))
    })
    map.on('click', 'ctx-3d', (e) => {
      if (live.current.drawing || drag || map.queryRenderedFeatures(e.point, { layers: ['verts', 'mids', 'edges-hit'] }).length) return
      const p = e.features?.[0]?.properties
      if (!p) return
      const how = p.hs === 'estimated' ? 'estimated from footprint size (no height in data)' : p.hs === 'floors' ? 'from mapped floor count × 3.3 m' : 'from mapped height'
      new Popup({ closeButton: true, maxWidth: '260px' })
        .setLngLat(e.lngLat)
        .setHTML(`<b>${Number(p.h).toFixed(1)} m</b> — ${how}<br/><small>Footprint source: ${String(p.src).replace(/</g, '')}</small>`)
        .addTo(map)
    })
    map.on('click', 'edges-hit', (e) => {
      if (live.current.drawing || drag) return
      const hitVert = map.queryRenderedFeatures(e.point, { layers: ['verts', 'mids'] })
      if (hitVert.length) return
      live.current.onFrontChange(Number(e.features![0].properties.idx))
    })
    for (const l of ['verts', 'mids', 'edges-hit']) {
      map.on('mouseenter', l, () => { if (!drag && !live.current.drawing) map.getCanvas().style.cursor = l === 'edges-hit' ? 'pointer' : 'grab' })
      map.on('mouseleave', l, () => { if (!drag && !live.current.drawing) map.getCanvas().style.cursor = '' })
    }
    const finishDraft = () => {
      const pts = draft.current
      draft.current = []
      ;(map.getSource('draft') as GeoJSONSource | undefined)?.setData(fc([]))
      if (pts.length >= 3) live.current.onDrawDone(pts)
    }
    map.on('click', (e) => {
      if (!live.current.drawing) return
      const p = toLocal([e.lngLat.lng, e.lngLat.lat])
      const first = draft.current[0]
      if (first && draft.current.length >= 3) {
        const fp = map.project(toLngLat(first))
        if (Math.hypot(fp.x - e.point.x, fp.y - e.point.y) < 12) { finishDraft(); return }
      }
      draft.current = [...draft.current, p]
    })
    map.on('dblclick', (e) => {
      if (!live.current.drawing) return
      e.preventDefault()
      // the dblclick's own two clicks added the same point twice
      draft.current = draft.current.slice(0, -1)
      finishDraft()
    })
    return () => { map.remove(); mapRef.current = null; readyRef.current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function sync() {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    const { plot, frontIdx, row, envView, concept, data, drawing, suppressed } = live.current
    const ev = suppressed ? { ...live.current.ev, ok: false as const } : live.current.ev
    const f = plotFeatures(drawing ? [] : plot, frontIdx, row)
    const set = (id: string, d: GJ) => (map.getSource(id) as GeoJSONSource).setData(d)
    set('plot', f.plot)
    set('edges', f.edges)
    set('verts', f.verts)
    set('mids', f.mids)
    set('row-strip', ev.ok ? f.strip : fc([]))
    set('row-far', ev.ok ? f.far : fc([]))
    const env = ev.ok && envView !== 'none' ? ev.envelopes[envView] : null
    set('buildable', buildableFeatures(env))
    const hidden = drawing ? [] : buildingsInside(data, plot)
    map.setFilter('ctx-3d', hidden.length ? ['!', ['in', ['id'], ['literal', hidden]]] : null)
    map.doubleClickZoom[drawing ? 'disable' : 'enable']()
    map.getCanvas().style.cursor = drawing ? 'crosshair' : ''
    const blocked = envView === 'hr' && ev.rules.some((r) => r.id === 'hr' && r.status === 'fail')
    layerRef.current?.update({ envelope: env, frame: ev.ok ? ev.frame : null, row, concept: ev.ok ? concept : null, blocked })
  }

  useEffect(sync, [props.plot, props.frontIdx, props.row, props.ev, props.envView, props.concept, props.drawing, props.suppressed])

  useEffect(() => {
    const map = mapRef.current
    if (map && props.focusKey > 0) map.easeTo({ center: toLngLat(centroid(props.plot)), zoom: 17.2, duration: 700 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.focusKey])

  return (
    <>
      <div ref={el} className="map" />
      {!loaded && <div className="map-loading">Loading the Charoen Nakhon site in 3D…</div>}
    </>
  )
}

function centroid(r: Ring): Pt {
  if (!r.length) return [0, 0]
  return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]
}
