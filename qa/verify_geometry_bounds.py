"""Independent planar geometry check. Requires Python and Shapely 2.x."""
import json
import math
from pathlib import Path

from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / "qa/evidence/final/geometry-replay.json").read_text(encoding="utf-8-sig"))


def road_setback(road, height, floors):
    if floors <= 2 and height <= 8:
        return max(0, 3 - road / 2) if road < 6 else 0
    if road < 10:
        return max(0, 6 - road / 2)
    return road * 0.1 if road <= 20 else 2


def frontage_supported(ring, edge):
    a, b = ring[edge], ring[(edge + 1) % len(ring)]
    dx, dy = b[0] - a[0], b[1] - a[1]
    sign = 1 if Polygon(ring).exterior.is_ccw else -1
    return all(sign * (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / math.hypot(dx, dy) >= -0.05 for p in ring)


def plate(record, floors, extra, elevation):
    ring, edge, road, height = record["ring"], record["frontage"], record["road"], record["height"]
    if not frontage_supported(ring, edge):
        return 0
    setbacks = [3 if floors >= 3 or floors * height > 9 else 2] * len(ring)
    setbacks[edge] = road_setback(road, floors * height, floors)
    strips = [LineString([p, ring[(i + 1) % len(ring)]]).buffer(setbacks[i] + extra, quad_segs=6)
              for i, p in enumerate(ring) if setbacks[i] + extra > 0]
    shape = Polygon(ring).difference(unary_union(strips)) if strips else Polygon(ring)
    cut = elevation / 2 - road
    if cut > 0:
        a, b = ring[edge], ring[(edge + 1) % len(ring)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy)
        tx, ty = dx / length, dy / length
        sign = 1 if Polygon(ring).exterior.is_ccw else -1
        nx, ny = -ty * sign, tx * sign
        def at(t, n):
            return (a[0] + tx * t + nx * n, a[1] + ty * t + ny * n)
        shape = shape.intersection(Polygon([at(-10000, cut), at(10000, cut), at(10000, 10000), at(-10000, 10000)]))
    return shape.area


records = data["records"]
unsupported = [r for r in records if r["reason"] == "unsupported-frontage"]
assert all(not frontage_supported(r["ring"], r["frontage"]) for r in unsupported)
results = []
for r in records:
    if r["reason"] == "unsupported-frontage":
        continue
    floors = [n for n in range(1, 8) if n * r["height"] <= 22]
    first = max(plate(r, n, 0, r["height"]) for n in floors)
    second = max(plate(r, n, 0.6, 2 * r["height"]) for n in floors if n >= 2)
    if r["reason"] == "first-plate-below-30m2":
        assert first < 30, (r["index"], first)
    elif r["reason"] == "stepped-plate-below-30m2":
        assert second < 30, (r["index"], second)
    else:
        raise AssertionError((r["index"], r["reason"]))
    results.append({"index": r["index"], "maxFirstM2": round(first, 2), "maxSecondM2": round(second, 2)})
report = {"method": "Independent Shapely/GEOS planar differences and half-plane intersections; 6 segments per quadrant.",
          "unsupportedFrontagesConfirmed": len(unsupported), "plateBounds": results}
output = ROOT / "qa/evidence/release-smoke/independent-bounds.json"
output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
print(json.dumps(report, indent=2))
