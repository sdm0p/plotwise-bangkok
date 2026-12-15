# Architecture

## Data flow

React holds the committed plot, draft, frontage, road width, storey height, building type and selected concept. Drafts are validated before commit. Input changes generate candidates, derive scenario setbacks and evaluate each candidate. The same measured checks drive the dashboard and comparison. Selection remains explicit when a concept is unavailable.

## Geometry

GeoJSON uses longitude and latitude in EPSG:4326. `engine.ts` projects to UTM 47N (EPSG:32647) for metric area, distance and clipping. Clipping uses a translated local frame to reduce numerical error. Adjacent duplicate vertices are normalized and rings closed. Invalid and degenerate inputs are rejected. Polygon holes and separate components are retained where supported.

Setbacks subtract finite boundary-segment buffers. A straight frontage must support the whole parcel on its inward side. Re-entrant or crossing frontage choices are rejected. The height plane uses perpendicular distance to the assumed opposite road boundary. A vertex-distance check independently checks the linear plane. Upper floors must fit below, and measured floor sums must match reported totals.

## Candidate search

The engine enumerates bounded floor counts and setback requirements, then tests usable plates against area and height budgets. Stepped alternatives also test a bounded set of terrace depths. Results are deterministic and independently evaluated. Each floor selects one connected component when an inset divides the site. The validator checks ring intersections, hole containment and stored metrics. Each scenario uses its actual height and floor count to derive setbacks. No concept is returned when no usable result is found.

## Envelope and compliance

A selected envelope uses that scenario's setbacks and height. The opportunity view without a selected concept uses the supported maximum scenario. Height is sampled in bands at most 0.5 m tall. FAR and open-space budgets are aggregate constraints, checked separately from geometric envelope slices. Uncovered land is a proxy; qualification, planting and legal permission remain review items.

## Map and performance

MapLibre updates GeoJSON sources for context, plot, floors, envelope and guides. A lazy import separates the map renderer from the interface. Cached OSM features load locally; the optional raster layer needs network access. Estimated building heights use a separate color. Map failure and out-of-coverage states are disclosed. Geometry is memoized and calculated synchronously. The map and worker bundles remain large and should be profiled on target hardware.
