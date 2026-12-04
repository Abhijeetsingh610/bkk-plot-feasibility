/** Every limit in the tool points at one of these. Status: V = read in primary Thai text and
 * re-checked; V* = read in primary text by the research pass only; S = secondary source only. */
export type SourceStatus = 'V' | 'V*' | 'S' | 'U'

export interface Source {
  id: string
  cite: string
  title: string
  url: string
  status: SourceStatus
}

const GZ56 = 'https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf'
const BL44 = 'http://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf'
const MR55 = 'http://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68(bm).pdf'
const MR33 = 'http://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf'
const BB42 = 'http://download.asa.or.th/03media/04law/cba/bb/bb42-03.pdf'
const BB63 = 'https://download.asa.or.th/03media/04law/cba/bb/bb63(02).pdf'
/** MONRE EIA notice dated 20 Dec 2566, Royal Gazette copy hosted by ONEP (the original notice in force). */
const EIA66 = 'https://www.onep.go.th/wp-content/uploads/2024/01/2567-01-05-p240-mnre-announcement.pdf'

const list: Source[] = [
  { id: 'far', cite: 'GZ56 ข้อ ๑๕ (๑)', title: 'ย.8 floor area ratio ≤ 6 : 1 (Bangkok Comprehensive Plan 2556)', url: GZ56, status: 'V' },
  { id: 'osr', cite: 'GZ56 ข้อ ๑๕ (๒)', title: 'ย.8 open space ≥ 5% of total floor area; ≥ 50% of it permeable and planted', url: GZ56, status: 'V' },
  { id: 'defs', cite: 'GZ56 ข้อ ๔', title: 'Definitions: FAR, OSR, operating area (พื้นที่ประกอบการ)', url: GZ56, status: 'V' },
  { id: 'use', cite: 'GZ56 ข้อ ๑๕', title: 'ย.8 prohibited uses; residential buildings are not on the list', url: GZ56, status: 'V' },
  { id: 'office', cite: 'GZ56 ข้อ ๑๕ (๑๒)', title: 'Office operating area tiers by road right-of-way or station distance', url: GZ56, status: 'V' },
  { id: 'frontage36', cite: 'GZ56 ข้อ ๓๖', title: 'Road-width exemptions need a plot side ≥ 12/16/30 m on that road, connecting through', url: GZ56, status: 'V' },
  { id: 'station37', cite: 'GZ56 ข้อ ๓๗', title: '500 m measured from the station platform boundary', url: GZ56, status: 'V' },
  { id: 'landopen', cite: 'BL44 ข้อ ๕๒', title: 'Open land ≥ 30% (residential) / 10% (other) of the plot — BMA building by-law 2544', url: BL44, status: 'V' },
  { id: 'roadsetback', cite: 'BL44 ข้อ ๕๐ / MR55 ข้อ ๔๑', title: 'Setback from public road by road width', url: BL44, status: 'V' },
  { id: 'plane', cite: 'BL44 ข้อ ๔๙ / MR55 ข้อ ๔๔', title: 'Height at any point ≤ 2 × horizontal distance to the opposite road boundary', url: MR55, status: 'V' },
  { id: 'side', cite: 'MR55 ข้อ ๕๐ / BL44 ข้อ ๕๔', title: 'Walls with openings ≥ 3 m from boundary (buildings 9–23 m)', url: BL44, status: 'V*' },
  { id: 'hr-def', cite: 'MR33 ข้อ ๑ / BL44 ข้อ ๕', title: 'High-rise ≥ 23 m; special large building ≥ 10,000 m²', url: MR33, status: 'V*' },
  { id: 'mr33-access', cite: 'MR33 ข้อ ๒', title: 'High-rise / special large: side ≥ 12 m on public road ROW ≥ 10 m, connecting to another ≥ 10 m road', url: MR33, status: 'V' },
  { id: 'mr33-fire', cite: 'MR33 ข้อ ๓', title: '6 m fire-access road around the building', url: MR33, status: 'V' },
  { id: 'mr33-offset', cite: 'MR33 ข้อ ๔', title: 'High-rise / special large ≥ 6.00 m from neighbours and public road', url: MR33, status: 'V' },
  { id: 'mr33-open', cite: 'MR33 ข้อ ๖', title: 'High-rise / special large open land 30% residential / 10% other', url: MR33, status: 'V' },
  { id: 'river', cite: 'BB42 ข้อ ๔', title: 'Chao Phraya riverbank band: 0–3 m no building, 3–15 m ≤ 8 m, 15–45 m ≤ 16 m (per annex map)', url: BB42, status: 'V' },
  { id: 'heritage', cite: 'BB63', title: 'Thonburi-opposite-Rattanakosin controls (แขวงสมเด็จเจ้าพระยา): ≤ 16 m, no condo/office', url: BB63, status: 'V*' },
  { id: 'subzone', cite: 'BMA district sheet 2556 (secondary)', title: 'Charoen Nakhon frontage mapped as ย.8-18 — from a search snippet, map not opened', url: 'https://webportal.bangkok.go.th/public/user_files_editor/354/DISTRICT_CPD/2556/1031.pdf', status: 'S' },
  { id: 'eia-office', cite: 'ประกาศ ทส. 20 ธ.ค. 2566, ลำดับที่ ๒๗.๓', title: 'MONRE EIA notice B.E. 2566 (Royal Gazette vol. 141, special 4 ง, 5 Jan 2567), annex 4 item 27: high-rise or special-large building ≥ 23 m tall, or ≥ 10,000 m² floor area on all floors combined or any one floor, in one building; sub-item 27.3 private office. PDF p. 23', url: `${EIA66}#page=23`, status: 'V' },
  { id: 'eia-river', cite: 'ประกาศ ทส. 20 ธ.ค. 2566, ลำดับที่ ๒๗.๑', title: 'MONRE EIA notice B.E. 2566, annex 4 item 27.1: a building of item-27 size located adjacent to a river listed in annex 2 (the Chao Phraya is no. 10, PDF p. 13), the sea, Songkhla Lake, a beach, or a national or historical park. Any use. PDF p. 23', url: `${EIA66}#page=23`, status: 'V' },
  { id: 'eia-condo', cite: 'ประกาศ ทส. 20 ธ.ค. 2566, ลำดับที่ ๓๑', title: 'MONRE EIA notice B.E. 2566, annex 4 item 31: residential building (อาคารอยู่อาศัยรวม) under the Building Control Act with ≥ 80 units or rooms, or ≥ 4,000 m² usable area (พื้นที่ใช้สอย). PDF p. 24', url: `${EIA66}#page=24`, status: 'V' },
  { id: 'parking', cite: 'BL44 ข้อ ๘๓–๘๔', title: 'Parking minimums (condo 1/unit ≥ 60 m²; office 1/60 m²) — not computed', url: BL44, status: 'V*' },
  { id: 'bonus', cite: 'GZ56 ข้อ ๕๒–๕๗', title: 'FAR bonuses up to +20% (affordable housing, rainwater, energy) — not applied', url: GZ56, status: 'V*' },
  { id: 'overlay', cite: 'GZ56 ข้อ ๔๐', title: 'ล.2 / ล.3 open-space overlays (planted setbacks) — map not checked', url: GZ56, status: 'V*' },
  { id: 'row-src', cite: 'Wikipedia ถนนเจริญนคร', title: '"30 m" road width — design/paved figure, not the legal right-of-way', url: 'https://th.wikipedia.org/wiki/ถนนเจริญนคร', status: 'S' },
]

export const SOURCES: Record<string, Source> = Object.fromEntries(list.map((s) => [s.id, s]))
export const src = (id: string): Source => {
  const s = SOURCES[id]
  if (!s) throw new Error(`unknown source ${id}`)
  return s
}
