# Deterministic feasibility replay

Run `npm.cmd test -- src/engine.replay.test.ts`. The replay preserves the extended suite's seed `0x75a41`, random draws, shape order, frontage and input values. It writes per-case bounds to [geometry-replay.json](../qa/evidence/final/geometry-replay.json).

## Results

Of 500 generated inputs, 100 intentionally self-crossing inputs were rejected and 400 valid inputs were evaluated. There were 340 two-concept, six Garden-only and 54 zero-concept results. No exceptions occurred.

53 zero results select a re-entrant edge. The straight supporting road assumption would cross the parcel. The model explicitly rejects this frontage. For example, index 21 has a re-entrant selected edge 6. A surveyed road geometry or a different supporting edge is needed.

Index 319 is a 103.60 m² house parcel with a 20 m road and 3.2 m storeys. The maximum first-floor area after the minimum required setbacks across supported heights is 19.40 m². This is below the model's 30 m² minimum usable plate heuristic. No candidate can meet that heuristic within the modeled setbacks.

The six Garden-only cases have the following upper bounds before any additional area-budget inset.

| Index | Type | Maximum first plate m² | Maximum second stepped plate m² |
|---|---|---:|---:|
| 161 | House | 41.07 | 24.03 |
| 172 | Collective | 41.93 | 23.63 |
| 188 | Collective | 45.82 | 24.08 |
| 199 | House | 62.74 | 26.18 |
| 248 | Collective | 41.66 | 26.56 |
| 496 | Collective | 44.42 | 29.13 |

Each bound is computed by applying the height-specific boundary offsets and road-height clipping, then measuring the resulting geometry. The stepped search uses at least 0.6 m additional inset on the second floor. Larger terrace depths and any budget inset can only reduce the available geometry. Every second-floor bound is below 30 m², so no stepped alternative can satisfy the current minimum-plate heuristic. The Garden concept remains available.

The 30 m² threshold is an engineering heuristic, not a legal minimum. These bounds establish rejection within the implemented single-building, straight-frontage model. They do not establish that a different architectural program or surveyed road arrangement is impossible.

An independent Shapely/GEOS check confirms the 53 frontage decisions and seven plate cases. See [independent results](../qa/evidence/release-smoke/independent-bounds.json) and [the verification script](../qa/verify_geometry_bounds.py).

