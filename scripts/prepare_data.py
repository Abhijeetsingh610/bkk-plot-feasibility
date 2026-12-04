"""Build the static site-context layers the app ships with.

Inputs are Overture Maps downloads (release current on 2026-12-04), made with:
  overturemaps download --bbox=100.500,13.716,100.517,13.731 -f geojson --type=building -o ovt_buildings.geojson
  overturemaps download --bbox=100.500,13.716,100.517,13.731 -f geojson --type=segment  -o ovt_segments.geojson
  overturemaps download --bbox=100.495,13.712,100.522,13.735 -f geojson --type=water    -o ovt_water.geojson
  overturemaps download --bbox=100.495,13.712,100.522,13.735 -f geojson --type=place    -o ovt_places.geojson

Usage: python -I scripts/prepare_data.py <download_dir> public/data
"""
import json
import os
import sys

BBOX = (100.5010, 13.7170, 100.5160, 13.7300)  # context area served to the browser

# Footprint-area height classes for buildings with no height or floor count.
# Rough Bangkok inner-Thonburi typology; every one of these is labelled "estimated" in the UI.
EST_CLASSES = [  # (max footprint m2, floors)
    (40, 1),
    (150, 3),     # shophouse / row house
    (500, 4),
    (1500, 6),
    (4000, 8),
    (1e12, 10),
]
FLOOR_H = 3.3


def ring_of(geom):
    if geom["type"] == "Polygon":
        return geom["coordinates"][0]
    if geom["type"] == "MultiPolygon":
        return max((p[0] for p in geom["coordinates"]), key=len)
    return None


def area_m2(ring):
    a = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        a += (x1 * 108_200) * (y2 * 110_600) - (x2 * 108_200) * (y1 * 110_600)
    return abs(a) / 2


def in_bbox(x, y, b=BBOX):
    return b[0] <= x <= b[2] and b[1] <= y <= b[3]


def r6(ring):
    return [[round(x, 6), round(y, 6)] for x, y in ring]


def buildings(src):
    out = []
    for f in json.load(open(src, encoding="utf-8"))["features"]:
        p = f["properties"]
        if p.get("is_underground"):
            continue
        ring = ring_of(f["geometry"])
        if not ring:
            continue
        cx = sum(q[0] for q in ring) / len(ring)
        cy = sum(q[1] for q in ring) / len(ring)
        if not in_bbox(cx, cy):
            continue
        a = area_m2(ring)
        if p.get("height"):
            h, how = float(p["height"]), "height"
        elif p.get("num_floors"):
            h, how = float(p["num_floors"]) * FLOOR_H, "floors"
        else:
            floors = next(n for lim, n in EST_CLASSES if a <= lim)
            h, how = floors * FLOOR_H, "estimated"
        srcs = sorted({s.get("dataset") for s in (p.get("sources") or []) if s.get("dataset")})
        out.append({
            "type": "Feature",
            "id": len(out),
            "properties": {"h": round(h, 1), "hs": how, "src": ",".join(srcs)},
            "geometry": {"type": "Polygon", "coordinates": [r6(ring)]},
        })
    return out


ROAD_CLASSES = {"primary", "secondary", "tertiary", "residential", "unclassified", "service", "living_street", "trunk"}


def roads(src):
    out = []
    for f in json.load(open(src, encoding="utf-8"))["features"]:
        p = f["properties"]
        if p.get("subtype") != "road" or p.get("class") not in ROAD_CLASSES:
            continue
        c = f["geometry"]["coordinates"]
        if not any(in_bbox(x, y) for x, y in c):
            continue
        out.append({
            "type": "Feature",
            "properties": {"cls": p["class"], "name": (p.get("names") or {}).get("primary") or ""},
            "geometry": {"type": "LineString", "coordinates": r6(c)},
        })
    return out


def river(src):
    for f in json.load(open(src, encoding="utf-8"))["features"]:
        p = f["properties"]
        if p.get("subtype") == "river" and f["geometry"]["type"] in ("Polygon", "MultiPolygon"):
            return [{"type": "Feature", "properties": {"name": "Chao Phraya River", "src": "Overture water"},
                     "geometry": f["geometry"]}]
    return []


# Transit stations: Overture "place" points (crowd-sourced POIs, NOT platform edges).
# Picked by name; coordinates copied from ovt_places.geojson on 2026-12-04.
STATIONS = [
    {"name": "Gold Line - Charoen Nakhon (G2)", "line": "gold", "lng": 100.50903, "lat": 13.72630},
    {"name": "Gold Line - Khlong San (G3)", "line": "gold", "lng": 100.50783, "lat": 13.73036},
    {"name": "BTS Silom / Gold Line - Krung Thon Buri", "line": "bts", "lng": 100.50265, "lat": 13.72105},
    {"name": "BTS Silom - Wongwian Yai", "line": "bts", "lng": 100.49504, "lat": 13.72107},
    {"name": "BTS Silom - Saphan Taksin", "line": "bts", "lng": 100.51437, "lat": 13.71879},
]


def main(src_dir, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    b = buildings(os.path.join(src_dir, "ovt_buildings.geojson"))
    r = roads(os.path.join(src_dir, "ovt_segments.geojson"))
    w = river(os.path.join(src_dir, "ovt_water.geojson"))
    s = [{"type": "Feature", "properties": {k: v for k, v in st.items() if k not in ("lng", "lat")},
          "geometry": {"type": "Point", "coordinates": [st["lng"], st["lat"]]}} for st in STATIONS]
    for name, feats in (("buildings", b), ("roads", r), ("river", w), ("stations", s)):
        with open(os.path.join(out_dir, f"{name}.json"), "w", encoding="utf-8") as fh:
            json.dump({"type": "FeatureCollection", "features": feats}, fh, ensure_ascii=False, separators=(",", ":"))
    hs = {}
    for f in b:
        hs[f["properties"]["hs"]] = hs.get(f["properties"]["hs"], 0) + 1
    print(f"buildings={len(b)} heightSource={hs} roads={len(r)} river={len(w)} stations={len(s)}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
