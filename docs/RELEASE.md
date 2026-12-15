# Release verification

## Local production checks

The release was checked with the production preview and a fresh browser context.

| Check | Result |
|---|---|
| Vitest | 48 passed across 7 files, including the extended suite and deterministic replay |
| Oxlint | Passed |
| TypeScript build check | Passed |
| Vite production build | Passed, with chunk-size warnings for the map and worker |
| Chromium, Firefox and WebKit | 21 checks passed per engine |
| Additional Chromium workflow smoke | 6 checks passed, no unexpected browser errors |

The browser checks cover drawing, invalid boundaries, editing, road and type changes, concepts, envelope, comparison, attribution, and responsive layouts. The additional smoke includes cache-disabled reload and the first two drawing points. See the [browser and performance evidence](../qa/evidence/release-smoke/) and [visual evidence](../qa/evidence/final/).

## Geometry replay

The original seed generated 500 inputs. One hundred self-crossing inputs were rejected. Of 400 valid inputs, 340 returned two concepts, six returned Garden only and 54 returned none. Of the latter, 53 selected unsupported re-entrant frontage. The remaining narrow parcel had a maximum first plate of 19.40 m². The six Garden-only cases had maximum second stepped plates below 30 m². This threshold is an engineering heuristic.

An independent Shapely/GEOS calculation confirmed the frontage decisions and plate bounds. See [the replay explanation](GEOMETRY_REPLAY.md), [independent results](../qa/evidence/release-smoke/independent-bounds.json) and [verification script](../qa/verify_geometry_bounds.py). Run the script with Python and Shapely 2.x after the Vitest replay.

## Interaction performance

On Windows 10.0.26300, an Intel Core i7-11800H with 16 logical CPUs and 16 GiB RAM, headless Chromium 158 at 1440 × 900 loaded cached context in 718 ms. Twelve alternating building-type selections through two animation frames measured 48 ms median and 320 ms p95. Measurements include Playwright overhead and describe this machine and local preview. See [raw measurements](../qa/evidence/release-smoke/performance.json).

## Scope and delivery

Zoning and legal frontage require parcel-specific confirmation. Qualifying open space, permeable planting, access, parking and fire requirements need professional review. The schematic straight-frontage model does not establish permit eligibility. WebGL is required for the 3D map and optional street tiles depend on network access.

The public repository is [sdm0p/plotwise-bangkok](https://github.com/sdm0p/plotwise-bangkok). The release handoff records the verified revision and production URL when available. Personal submission material remains outside this repository.
