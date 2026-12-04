# Bangkok Plot Feasibility Tool — General Machines assignment

Source of truth: the assignment brief returned by the `generalmachines` MCP server (`get_assignment`). Anything not in the brief is marked **[PROVISIONAL]**.

## Timebox
- Started 2026-12-04 06:30:43 UTC. **Deadline 2026-12-06 06:30:43 UTC** (12:00 IST). Server rejects later submissions.
- Check `time_left` before submitting. Target: submit by 2026-12-06 05:30 UTC.
- No questions answered by the client: make a call and write it down (Decision log below).
- Never commit or paste the access key (`access key.txt` stays out of git).

## The developer's problem
A real estate developer in Bangkok owns a plot. Before paying an architect, they want to know what they can build: how big, how tall, what it might look like. Rules vary by zone and are spread across separate documents, often only in Thai.

## What to build (from the brief)
A browser tool. Given a plot and a building type, it shows what's allowed and concept designs that fit, in 3D.
- **Inputs:** plot (drawn on a map, any shape), its location/zone, the road it faces, building type (e.g. condo).
- **Outputs:** applicable rules (FAR, open space, setbacks, height, …); the allowed building envelope; **≥2 concept designs**, each with a pass/fail checklist.
- **Scope:** one Bangkok zone, done properly.
- **Quality bar:** any plot shape · accurate (envelope follows the real outline, each rule visibly changes it, floor areas add up) · real site (actual surrounding buildings and roads in 3D) · live (no reload on any change) · finished (smooth on a normal laptop, client-presentable). "We will try to break it."

## Submission (one public doc, 7 parts in this order)
1. Live link (public) 2. Repo 3. One-pager — *written by the user*, headings: What you understood / What you did, and why / Technical decisions, and why / What's still wrong, and what you'd do next 4. Transcripts — 2–3 raw research/planning sessions starting with the MCP session, plus a note on what the AI missed and how it was caught 5. Setup — six answers 6. Best project + which parts were yours 7. About you + links.
Submit via `submit_application` (email + access key + doc link + live link + repo link + résumé link). All links must open without sign-in. Keep the receipt ID.

Judged on: thinking (research depth, calls under ambiguity) · working with AI · execution · decisions and writing.

## Acceptance tests (how we prove it works)
1. **L-shaped plot:** draw/redraw an L-shaped plot; envelope follows the outline, areas recompute live.
2. **Road threshold:** change road width across a rule threshold; the affected limit (height/classification/use) changes visibly and the checklist flips. Concrete cases: office ROW 30 → 29.9 m (cap 10,000 → 5,000 m²); any type ROW 10 → 9.9 m (setback rule switches, MR33 access fails → no high-rise/special-large); ROW 20 ↔ 20.1 m (setback ROW/10 → 2 m).
3. **Building type switch:** condo ↔ office; rules that differ change in the panel and in 3D.
4. **Area reconciliation:** for every concept, Σ(floor plate area × floors) shown = GFA in the checklist = geometry on screen; GFA ≤ FAR × plot area; open space ≥ OSR × total floor area (definition to be verified).
5. **Checklist row format:** measured value · limit · source clause/link · pass/fail. Missing evidence → **"Needs verification"**, never a silent pass.
6. **No reload:** every input change updates rules, envelope, concepts, checklist in place.

## Stack candidates [PROVISIONAL — not decided]
Vite + React + TypeScript · MapLibre GL + terra-draw (plot drawing) · turf.js + clipper-lib (area, setback offsets) · Three.js or deck.gl (3D) · OSM via Overpass for context buildings/roads · static deploy (Vercel / Cloudflare Pages).

## Assumptions [PROVISIONAL — to verify in research]
- Zone: ย.8 (Y.8, brown, high-density residential) in Bangkok Comprehensive Plan B.E. 2556; candidate site in Khlong San.
- Rules sources: Bangkok Comprehensive Plan B.E. 2556 (+ amendments), Building Control Act B.E. 2522, Ministerial Regulations (incl. No. 55 B.E. 2543), Bangkok building by-laws. Draft 4th-revision city plan is **not** in force unless verified.
- Building types to support: condo (residential) and office, chosen so the type selector shows a real rule difference.

## Research findings (2026-12-04)
Status: **V** = read in primary Thai text and re-checked in main session · **V\*** = agent read primary text, not re-checked · **S** = secondary only · **U** = unverified → UI shows "Needs verification".

Sources (ASA copies of Gazette/by-law texts): GZ56 = Bangkok Comprehensive Plan MR 2556, https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf · BL44 = BMA building by-law 2544, http://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf · MR55 = Ministerial Reg. 55 (2543, upd. MR68/2563), http://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68(bm).pdf · MR33 = Ministerial Reg. 33 (2535, amended), http://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf · BB42 = BMA Chao Phraya riverbank by-law 2542, http://download.asa.or.th/03media/04law/cba/bb/bb42-03.pdf · BB63 = Thonburi-opposite-Rattanakosin by-law (No.2, 2563), https://download.asa.or.th/03media/04law/cba/bb/bb63(02).pdf

**Legal status.** GZ56 is the operative plan (V\*: BMA ordinance 13 Mar 2569 amends it, factory clauses only; ย.8 bulk/use untouched). Extension instrument after 2561: U (continuing force via Town Planning Act 2562 ม.111: S). 4th-revision draft: **not in force** — 90-day posting ended 9 Nov 2569, enactment expected 2027 (S). Do not use draft numbers.

| Rule | Clause | Inputs | Calculation / decision | Status |
|---|---|---|---|---|
| Condo permitted in ย.8 | GZ56 ข้อ ๑๕ (prohibition list; residential not listed) | use | Permitted, no plan-level area/road cap | V |
| Office tiers | GZ56 ข้อ ๑๕ (๑๒)(ก)–(ค) | office operating area, public-road ROW, station ≤500 m | ≤1,000 m² ok · ≤2,000 needs ROW ≥12 m · ≤5,000 needs ≥16 m · ≤10,000 needs ≥30 m (each: or ≤500 m from station) · >10,000 prohibited | V |
| Operating area definition | GZ56 ข้อ ๔ "พื้นที่ประกอบการ" = all area used for the business incl. continuous-use areas, in or out of building | office GFA | Treat as office GFA (conservative); net-area reading → Needs verification | V (text); U (practice) |
| Frontage geometry for tiers | GZ56 ข้อ ๓๖ (corrected 9 Oct 2556) | frontage, connected road widths | Frontage ≥12/12/16/30 m on that road, connecting through | V\*; measurement U |
| Station distance | GZ56 ข้อ ๓๗, 500 m from platform | station location | Gold Line counts as "รถไฟฟ้าขนส่งมวลชน"? | rule V\*; Gold Line U |
| FAR | GZ56 ข้อ ๑๕ วรรคท้าย (๑) "ไม่เกิน ๖ : ๑"; def. ข้อ ๔ all floors of all buildings | plot area | GFA ≤ 6.0 × A | V |
| FAR bonus | GZ56 ข้อ ๕๒, ๕๕, ๕๖, cap ข้อ ๕๗ (+20%); ข้อ ๕๓/๕๔ public buildings only | toggles | Out of scope v1 (show as note) | V\* |
| Basement/parking in FAR | none found in plan | — | Count all floors; flag | U |
| OSR + permeable | GZ56 ข้อ ๑๕ (๒) ≥5% of GFA, ≥ building-law minimum; ≥50% of open space permeable/planted | GFA | Open ≥ max(0.05·GFA, land rule) ; permeable ≥ 0.5·Open | V |
| Open space % of land | BL44 ข้อ ๕๒ (1) 30% residential, (2) 10% non-res (30% if any residential); MR33 ข้อ ๖ same for high-rise/special-large | A, use | 0.30·A condo, 0.10·A office | V |
| Road setback | BL44 ข้อ ๕๐ = MR55 ข้อ ๔๑ (bldg >2 floors/>8 m) | ROW | <10 m: 6 m from centreline · 10–20 m: ROW/10 from boundary · >20 m: 2 m | V |
| High-rise/special-large offset | MR33 ข้อ ๔ (≥6.00 m from neighbours and public road) ; ข้อ ๓ 6 m fire road | class | Inset 6 m all sides | V |
| Side/rear (low-rise) | MR55 ข้อ ๕๐ / BL44 ข้อ ๕๔–๕๕ | height | 2 m (≤9 m) / 3 m (<23 m) for openings | V\* |
| Height vs road | BL44 ข้อ ๔๙ = MR55 ข้อ ๔๔ | ROW, distance | H(x) ≤ 2 × distance to **opposite** road boundary | V |
| Multiple roads | MR55 ข้อ ๔๕–๔๖ | widths, geometry | Wider road only if conditions hold | V\* |
| Riverbank band | BB42 ข้อ ๔ (names Khlong San sub-districts; per annex map); ข้อ ๖ prior permits survive | distance to bank | 0–3 m: no buildings · 3–15 m: ≤8 m, 2 m from boundary · 15–45 m: ≤16 m | V (text); map U |
| Heritage overlay | BB63, แขวงสมเด็จเจ้าพระยา zones 1–2 | sub-district, zone map | ≤16 m, no condo/office | V\* text; extent U |
| ล.2/ล.3 open-space overlays | GZ56 ข้อ ๔๐ | map | Planted setback 3/6 m (waterway), 2 m (road) | V\*; applicability U |
| Classification | BL44 ข้อ ๕, MR33 ข้อ ๑ | H, GFA | High-rise H ≥23 m · Large >2,000 m² or (≥15 m & >1,000 m²) · Special-large ≥10,000 m² | V\* |
| High-rise/special-large access | MR33 ข้อ ๒ | frontage, ROW | ≥12 m frontage on ROW ≥10 m connecting to ROW ≥10 m (≤30,000 m²); ≥18 m roads if >30,000 m²; else not permitted | V |
| National FAR cap | MR33 ข้อ ๕ ≤10:1 | — | Not binding in ย.8 | V |
| EIA | MONRE notice dated 20 Dec 2566 (RG vol. 141 special 4 ง, 5 Jan 2567), annex 4 item 27 / 27.1 / 27.3; item 31 | H, GFA, river adjacency; units, usable area | Office 27.3: H ≥ 23 m **or** ≥ 10,000 m² floor area in one building → EIA. 27.1 (any use, item-27 size, adjoining an annex-2 river — Chao Phraya is no. 10) → review row only when within 55 m of the river or distance unknown. Condo 31: ≥ 80 units or ≥ 4,000 m² *usable* area → not modelled, always Needs verification | V — read in the original Gazette copy, https://www.onep.go.th/wp-content/uploads/2024/01/2567-01-05-p240-mnre-announcement.pdf (PDF p. 13 annex 2, p. 23 item 27, p. 24 item 31). Note: the June 2566 notice (No. 7) only amends item 25 |
| Parking | BL44 ข้อ ๘๓–๘๔ | units, area | Condo 1/unit (units ≥60 m²?); office 1/60 m² | V\*; small-unit rule U |

**Site check — Charoen Nakhon Rd, Khlong San (~13.7235 N, 100.5085 E, illustrative, not a real parcel).**
- Subzone: ย.8-18 (S, BMA district sheet snippet; BMA map servers 403/reset). Sub-district and overlays: U.
- Road: ROW **not verifiable** from open data (0/125 OSM ways tagged width; Wikipedia "30 m" is not legal เขตทาง). Default 30 m, marked Needs verification.
- 3D context (Overpass, 300 m): 236 buildings, **28 (11.9%)** with height/levels; 125 roads, 0 widths. OSM alone is not credible → need fallback heights (Overture / defaults) with an "estimated" flag.
- River: point ~320 m from bank (crude) → outside BB42 band. The River tower (265 m) sits near the bank; likely >45 m back or permitted pre-2542 — U.

**Hand-worked example (corrected)** (assume A = 3,200 m², 40 × 80 m, one road ROW 30 m, >45 m from river, no overlays):
- **FAR ceiling** 6 × 3,200 = 19,200 m² of FAR-counted floor area. It is a ceiling, not a promised yield.
- **Road plane** H(x) ≤ 2·d(x), d = distance to the *opposite* road boundary. At the 6 m front setback line d = 36 m → **72 m is the local limit at the front face only**; it rises 2 m per metre deeper (rear of plot, d = 30 + 74 = 104 m → 208 m). It is not a building-wide height cap.
- Condo: open ≥ max(5% × 19,200, 30% × 3,200) = 960 m² (permeable ≥ 480) · special-large → MR33: frontage 40 ≥ 12 ✓, 6 m inset → footprint ≤ 28 × 68 = 1,904 m² ≤ 3,200 − 960 ✓ · **binding: FAR** (e.g. 10 full floors × 1,904 = 19,040 m², 32 m, under the plane everywhere).
- Office: **use cap binds.** Office *operating area* (GZ56 ข้อ ๔, business-use area) is a separate quantity from FAR-counted GFA; tool defaults operating area = office GFA (conservative, Needs verification). ROW ≥ 30 m → operating area ≤ 10,000 m².
- **29.9 m vs 30 m (office):** at 29.9 m the cap is 5,000 m² — *unless* the plot is within 500 m of a mass-transit platform (ข้อ ๑๕ (๑๒)(ค) "หรือ…๕๐๐ เมตร"), in which case 10,000 m². Whether the Gold Line counts → Needs verification, so the tool shows both outcomes.
- Other sensitivity: ROW 15.9 m → 2,000 (unless station) · ROW 11.9 m → 1,000 (unless station) · ROW < 10 m → MR33 access fails: must stay < 23 m and < 10,000 m² · within 45 m of river → 16/8 m caps · in BB63 zone → no condo/office.

**Corrections made during review** (main session vs agent report): (1) agent assumed office operating area = 70% of GFA → GZ56 ข้อ ๔ defines it broadly; use GFA (office cap 10,000 not ~14,300 m²). (2) "~1,100 m² plate → ~17 floors" → 19,200/1,100 = 18 floors. (3) "~380 parking spaces at 1/unit" contradicts the ≥60 m² unit trigger it cited → U. (4) Agent's own corrections kept: MR55 ข้อ ๓๓ open space is per floor (Bangkok uses BL44 land-based 30/10%); transit FAR bonus is public-buildings-only in force; riverbank and heritage by-laws apply in Khlong San.

**Needs verification by surveyor/BMA:** title-deed area · legal ROW and public status · frontage · subzone + ล./heritage overlays (map) · distance to riverbank (annex map) · airport height control · basement/parking in FAR · Gold Line as mass transit · EIA notification text.

## Build status (2026-12-04 09:15 UTC)
- **Live:** https://plot3d.netlify.app (user moved hosting to Netlify; GitHub Pages removed) · **Repo:** https://github.com/Abhijeetsingh610/bkk-plot-feasibility (private, by user)
- Milestone 1 verified in browser: L-plot corner drag, ROW 30 → 9.9 (HR access Fail, A/B fail, C survives), condo → office (10,000 m² cap), office 29.9 m (cap 5,000, tower disappears with reason) → station relied (10,000, use row Needs verification). Concept B floor schedule hand-checked = 18,328 m².
- Tests: 18 (vitest) incl. hand-worked example, thresholds, reconciliation, L-shape envelope area, perf guard (< 40 ms; measured 2–10 ms).
- Fixed during build: clipper arc chords dipped inside 6 m (false side-setback fails) → ARC_TOL 2 cm + 5 cm check tolerance; tower search 44 ms → 4 ms (grid + summed-area table).
- Known gaps: mouse-only editing (no touch); corner/multi-frontage only flagged; station distance to POI not platform; parking floors not modelled; 95% of neighbour heights estimated; one unexplained plot change seen once during dev hot-reload (not reproduced since).

## Decision log
| # | Decision | Why | Date |
|---|---|---|---|
| 1 | Research before building; pause for user review of evidence and scope | User instruction | 2026-12-04 |
| 2 | Rules from GZ56 (2013 plan) only, not the 4th-revision draft | Draft not enacted (posting ended 9 Nov 2026) | 2026-12-04 |
| 3 | Office operating area = office GFA (conservative) | ข้อ ๔ definition covers all business-use area | 2026-12-04 |
| 4 | Site facts we can't verify (ROW, subzone, overlays, river distance) are user inputs with defaults + "Needs verification" | BMA map/GIS unreachable; OSM lacks widths | 2026-12-04 |
| 5 | Condo vs office as the two types | Office tiers by ROW give a real, testable rule difference | 2026-12-04 |
| 6 | **Scope v1:** ย.8 only; condo + office; any valid parcel outline incl. concave; exactly one public-road frontage. Corner / multi-frontage → flagged "Review", not computed | User decision | 2026-12-04 |
| 7 | **Site:** Charoen Nakhon real 3D neighbourhood + provisional parcel scenario. Label source + verification status for parcel boundary, subzone, ROW, station distance, overlays. Estimated building heights labelled | User decision | 2026-12-04 |
| 8 | Unknown overlay or road-access condition → "Needs verification", never Pass | User decision | 2026-12-04 |
| 9 | Riverbank (BB42) rules applied only where applicability can be established (distance to bank measured); otherwise flagged | User decision | 2026-12-04 |
| 10 | Heritage (BB63), parking, FAR bonuses, EIA → "Flag for review" rows, not computed limits | User decision | 2026-12-04 |
| 12 | Context = Overture Maps buildings/roads/water, baked to static JSON (`scripts/prepare_data.py`). Heights: 11 measured + 149 from floors of 3,525 (4.5%); rest estimated from footprint area, drawn lighter, click shows source | Overture test 2026-12-04: 6.5% height coverage in bbox; OSM Overpass was overloaded | 2026-12-04 |
| 13 | Provisional parcel at 13.7228 N, west side of Charoen Nakhon, frontage 15 m from mapped centreline (half of assumed 30 m ROW) | Strip holds ~14 small buildings; >200 m from river; ~370 m to Gold Line G2 POI | 2026-12-04 |
| 14 | Office tiers need frontage ≥ tier road width on that road (ข้อ ๓๖ re-read in main session: 12/16/30 m) | Agent's 12/12/16/30 mapping was ambiguous | 2026-12-04 |
| 15 | Deploy via `npm run deploy` → gh-pages branch (GitHub Pages "deploy from branch") | gh token lacks `workflow` scope; Actions file dropped | 2026-12-04 |
| 16 | Provisional parcel moved 66 m south (between Soi Charoen Nakhon 14 and Soi Suttharam 3); irregular preset narrowed to 47 m. L-shape stays default | QA: the "second frontage" flag on the L-plot was genuine — presets' side edge sat ~1 m from Soi Charoen Nakhon 12's centreline (parcel overlapped the soi). Now single frontage; test asserts it and that the old position still flags | 2026-12-04 |
| 17 | Condo EIA row: < 4,000 m² → "Needs verification" (unit count unknown), not "Below threshold" | 80-unit trigger can't be ruled out from area | 2026-12-04 |
| 18 | Hosting: Netlify (https://plot3d.netlify.app), base path `/`; repo private | User decision | 2026-12-04 |
| 19 | Study area guard: Overture data extent inset 60 m, minus the Chao Phraya polygon, Khlong San bank only (1.47 km², 100.5013–100.5118 E, 13.7175–13.7297 N). Plot wholly/partly outside → message, results + 3D hidden, sketch editable | Outside it zone, road and neighbours are unmodelled; results would be wrong. User decision | 2026-12-04 |
| 20 | EIA row: office screened by item 27.3 (≥ 23 m OR ≥ 10,000 m²); condo item 31 always Needs verification (usable area, units not modelled; GFA shown as context) | QA: 36 m / 9,106 m² office showed "Below threshold" (area-only rule was wrong). Item 27 text read in ONEP hearing doc quoting the in-force 2566 notice; the doc itself is a draft amendment, not in force | 2026-12-04 |
| 21 | EIA rows link to the original notice (PDF page anchors); office pass reads "Below Item 27.3 thresholds"; Item 27.1 shown as a separate Flag-for-review row where river adjacency is unresolved | User QA: cite the notice itself, not the ONEP hearing document; make the finding rule-specific | 2026-12-04 |
| 22 | Street-crossing guard: a mapped street centreline (Overture, non-service) reaching > 1 m inside the plot → message "This plot crosses a mapped street. Adjust the boundary to continue.", envelope/concepts/totals hidden, sketch editable. Touching or running along the boundary is allowed. Centrelines only; legal ROW widths stay unverified | User QA: a freehand plot across Krung Thon Buri Rd got a 110,897 m² concept marked "Passes computed rules" (reproduced top-down on live da4cf09). Old check only tested edges running along roads | 2026-12-04 |
| 11 | Milestone 1: one full flow on the real map (L-plot edit, ROW change, condo↔office; envelope, ≥2 concepts, area totals, source-linked checks update together; one floor schedule hand-checked; concept fail/disappear reasons shown). Then polish + deploy | User decision | 2026-12-04 |
