import type { Frame, Poly, Ring, Shape } from './geom'
import type { BuildingType, Classification } from './rules'
import type { Source } from './sources'

export type Status = 'pass' | 'fail' | 'verify' | 'review' | 'info'

/** Site facts measured from map data, outside the pure rules. null = could not be measured. */
export interface SiteContext {
  riverDistance: number | null // plot → Chao Phraya river polygon edge (Overture water)
  goldStationDistance: number | null // plot → nearest Gold Line station POI
  btsStationDistance: number | null // plot → nearest BTS station POI
  otherRoadEdges: number[] // non-frontage plot edges that run along a mapped road
  frontageNearRoad: boolean
}

export type StationMode = 'ignore' | 'rely'

export interface Inputs {
  plot: Ring // CCW, local metres
  frontIdx: number // edge frontIdx → frontIdx+1 faces the public road
  row: number // road right-of-way width, m
  type: BuildingType
  stationMode: StationMode
  opShare: number // office operating area ÷ office GFA (1 = conservative)
  site: SiteContext
}

export interface Check {
  id: string
  label: string
  measured: string
  limit: string
  status: Status
  source: Source
  note?: string
}

export interface EnvPiece { poly: Poly; capZ: number | null } // top = capZ, else the road plane

export interface Envelope {
  mode: 'hr' | 'lr'
  label: string
  buildable: Shape
  area: number
  front: number
  side: number
  cap: number | null
  frontHeight: number // plane (or cap) height at the front setback line
  pieces: EnvPiece[]
}

export interface Mass { shape: Shape; z0: number; z1: number; floors: number; use: string }

export interface Floor { level: number; use: string; area: number; z0: number; z1: number }

export interface Concept {
  id: string
  name: string
  idea: string
  mode: 'hr' | 'lr'
  masses: Mass[]
  floors: Floor[]
  gfa: number
  height: number
  footprint: number
  openSpace: number
  far: number
  classification: Classification
  checks: Check[]
  verdict: 'fail' | 'verify' | 'pass'
}

export interface Unavailable { id: string; name: string; idea: string; reason: string }

export interface RuleRow { id: string; label: string; value: string; detail?: string; status: Status; source: Source }

export interface SiteFlag { id: string; label: string; value: string; status: Status; source?: Source; note?: string }

export interface Caps {
  farGfa: number
  gfaCap: number
  binding: string
  office?: { roadTier: string; roadCap: number; stationCap: number | null; usedCap: number; basis: string; opShare: number }
}

export interface Evaluation {
  ok: boolean
  errors: string[]
  type: BuildingType
  plotArea: number
  frontage: number
  frame: Frame
  caps: Caps
  rules: RuleRow[]
  site: SiteFlag[]
  envelopes: { hr: Envelope; lr: Envelope }
  concepts: Concept[]
  unavailable: Unavailable[]
}
