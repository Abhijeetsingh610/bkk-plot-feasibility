# Plot feasibility · Bangkok ย.8

A browser tool that shows a Bangkok developer what they may build on a plot before hiring an architect:
the rules that apply, the allowed building envelope, and concept designs that fit, each with a
source-linked pass/fail checklist, in 3D on the real Charoen Nakhon (Khlong San) neighbourhood.

**Live:** https://plot3d.netlify.app

**Scope:** zone ย.8 (high-density residential) of the Bangkok Comprehensive Plan B.E. 2556, condominium and office,
any valid parcel outline (concave included) with one public-road frontage, inside the **Charoen Nakhon study area**
(green dashed line on the map): the Khlong San bank covered by the bundled site data, 60 m inside its edge.
A plot wholly or partly outside it gets a message instead of results, and stays editable.
The same applies to a plot that a mapped street centreline runs through (touching or running along the boundary is
allowed; legal right-of-way widths are not verified).

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # rules engine + performance guard (vitest)
npm run build    # static site in dist/
```

Deployment: Netlify builds `main` on every push (`npm run build`, publish directory `dist`, base path `/`).

## How it works

- `src/engine/` — pure TypeScript rules engine (no map code). `evaluate(inputs)` returns rules, envelopes,
  concepts, checklists and site flags. Geometry is computed in local metres; setbacks use Clipper polygon
  offsets (round joins = exact "distance from boundary" sets).
  - **Envelope:** plot minus round-capped buffers of the neighbour edges, clipped behind the road setback;
    top surface is the road plane `H ≤ 2 × (ROW + depth)` (BL44 ข้อ ๔๙ / MR55 ข้อ ๔๔). Two classes:
    high-rise/special-large (MR33: 6 m on all sides) and low-rise (< 23 m, < 10,000 m²).
  - **Concepts:** A mid-rise block, B podium + tower, C low-rise. Each is generated, then checked against
    measurements taken from its own geometry. A concept that cannot fit is shown with the reason.
  - **Checklist rows** carry measured value, limit, source clause/link and status: Pass · Fail ·
    Needs verification · Flag for review.
- `src/map/` — MapLibre GL basemap, Overture building footprints extruded as context, a three.js custom
  layer for the envelope and massing, and a vertex editor for the parcel.
- `src/geo/` — local projection, site measurements (river distance, station distance, roads along edges),
  provisional parcel presets.
- `scripts/prepare_data.py` — builds `public/data/*.json` from Overture Maps downloads.

## Sources

Every limit links to its clause. Primary texts (ASA copies of Royal Gazette / BMA by-law PDFs):
Bangkok Comprehensive Plan MR 2556, BMA Building Control By-law 2544, Ministerial Regulations 33 and 55,
BMA Chao Phraya riverbank by-law 2542, Thonburi-opposite-Rattanakosin by-law (No. 2, 2563). See
`src/engine/sources.ts` and `CLAUDE.md` for the evidence table and corrections log.

Site context: © Overture Maps Foundation (Google Open Buildings, OpenStreetMap, Microsoft footprints).
Only ~4.5% of context buildings carry a height or floor count; the rest are **estimated** from footprint
size and drawn in a lighter grey. Basemap: OpenFreeMap / OpenMapTiles / OpenStreetMap.

## Not verified (shown in the app)

Parcel boundary (provisional), subzone, legal right-of-way, onward road connection, station platform distance
and Gold Line status, ล.2/ล.3 overlays, heritage zones, parking, EIA, FAR bonuses. This is a feasibility
aid, not a permit check.
