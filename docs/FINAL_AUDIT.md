# Final engineering audit

## A. Verdict

**CONDITIONAL ACCEPTANCE WITH DOCUMENTED LIMITATIONS.** Local automated checks and production browser testing support preliminary residential massing on the modeled Y.5 assumptions. The application does not establish parcel-level zoning, legal access, qualifying open space or permits. Public submission is pending. See the requirements matrix for the scope of each result.

## Baseline

At the time of the original audit, the project had no Git repository. The initial suite passed 27 tests, and the production build emitted a large-chunk warning. Two focused regressions reproduced false geometry success and the selected-envelope mismatch before corrections. Existing files were preserved throughout the work.

## B. Execution and review

The root integrated interface, map, rule and release changes. Geometry work covered projection, clipping, candidate search and scenario envelopes. Regulatory research covered the plan, national rules and Bangkok ordinances. QA covered deterministic tests, production browser checks and screenshots. The root coordinated the remaining GIS, visualization, UX, performance and documentation responsibilities across these workstreams.

Independent checks included cross-review of geometry and interface changes, source review and production browser QA. Fresh final reviewers covered geometry, regulations, browser presentation and original-assignment acceptance. The available concurrency was used in waves. Geometry review found crossing rings and disconnected plates. Additional validation rejects holes outside their exterior and nested holes. Regulatory review found missing local road and public-way checks. Acceptance review found unreconciled metrics and an understated conditional planting estimate. Visual review found a small default view and a mobile control overlap. The corrections are recorded in the matrix and verified by tests or reviewer retests.

### Workstream ownership

| Workstream | Owner and result |
|---|---|
| Geometry | Geometry agent and root integration. Metric clipping, validation and connected floors. Independent math recheck passed. |
| Massing | Geometry agent and root. Bounded floor search, terrace alternatives and use cap. Scenario and extended tests passed. |
| Regulations | Regulatory agent and root. Primary-source inventory, applicability and explicit review states. Independent source recheck completed. |
| Compliance | Root and QA. Shared measured checks, metric reconciliation and consistent comparison. Tampering and browser checks passed. |
| 3D map | Root. Scenario envelopes, map layers, rule guides and camera controls. Browser and visual checks passed. |
| GIS | Root and QA. Road-aligned illustrative site, cached OSM context and estimated-height disclosure. Legal parcel evidence remains open. |
| UX | Root and QA. Draft lifecycle, selection, comparison and responsive controls. Independent visual recheck passed. |
| Testing | QA and root. Regression, deterministic and browser suites with evidence. Three browser engines passed. |
| Performance | Root. Lazy map, bounded search, build and local interaction measurements. Representative laptop profiling remains open. |
| Documentation | Root. Requirements, regulatory evidence, architecture, test instructions, audit and submission checklist. Public delivery remains pending. |

Fresh reviewers covered computational geometry, regulation, browser presentation and original-assignment acceptance. Reviewers reported findings without editing implementation files. Geometry, regulatory and visual reviewers rechecked the integrated corrections.

## C. Original audit findings

| Issue | Original behavior and cause | Correction | Verification | Status |
|---|---|---|---|---|
| P0-01 | Duplicate vertices in clipped floors and a dashboard that omitted failures | Normalize rings, reject invalid floors and use all evaluator results | scenario and validation tests, browser verdict checks | PASS |
| P0-02 | Fixed-pass setback iteration could end at the wrong height | Enumerate floor counts and regenerate using scenario-specific setbacks | L-shaped and threshold regressions | PASS |
| P0-03 | Envelope always used maximum-scenario setbacks | Derive selected envelope from actual design; label opportunity view separately | scenario containment test and screenshots 04–05 | PASS |
| P0-04 | Fixed inset search range failed on large plots | Derive search bound from geometry and budget collective concepts below the unverified use threshold | large-plot and threshold tests | PASS |
| P0-05 | Unavailable concepts silently substituted another design | Keep selected identity and show unavailable state | browser unavailable scenario | PASS |
| P0-06 | Drawing could commit an invalid boundary | Separate draft and committed plot; validate before finish, support undo and cancel | browser drawing and rollback tests | PASS |

### Independent findings and remediation

| Finding | Reproduction | Correction and evidence | Status |
|---|---|---|---|
| P0 crossing floor | Supply a self-crossing ring to the evaluator | Check ring intersections before clipping, with a focused validation test | PASS |
| P1 invalid holes | Place a hole outside its exterior or inside another hole | Check strict exterior containment and hole nesting, with focused tests | PASS |
| P1 disconnected building | Use a narrow-neck parcel with frontage on the left edge | Select a connected component and validate each floor, with a narrow-neck regression | PASS |
| P1 stored metrics | Alter footprint, FAR or OSR on a generated concept | Reconcile against measured geometry, with tampering tests | PASS |
| P1 local rules | Inspect a low-rise concept and its comparison checklist | Add local road and public-way reviews, plus conditional front-area and site checks | REQUIRES EXTERNAL VERIFICATION |
| P1 planting estimate | Compare the displayed estimate with half of uncovered area | Use the conditional qualifying-area estimate and disclose unallocated planting | PARTIAL |
| P1 default framing | Load the preview at its original camera scale | Increase default and reset zoom, then capture production evidence | PASS |
| P2 mobile controls | Hit-test the map navigation controls at 390 × 844 | Move navigation above the options and verify pointer targets at five sizes | PASS |

Independent geometry rechecks confirmed the crossing, hole, disconnected-plate and metric fixes. The regulatory recheck confirmed the new review rows and retained the §52(6) access limitation.

The geometry regressions are in `src/engine.validation.test.ts`. The browser evidence and independent visual review cover the framing and controls. Legal review rows remain open until the site and applicable exceptions are verified.

## D. Original assignment

| Requirement | Result | Evidence or limitation |
|---|---|---|
| Plot, road and type inputs | PASS | Editable boundary, frontage, width and residential type |
| Arbitrary plot geometry | PARTIAL | Concave and rotated plots supported; unsupported straight-frontage configurations rejected |
| Applicable rules | PARTIAL | Source-backed Y.5 model with explicit review of site-specific rules |
| Accurate floor areas | PASS | Projected per-floor measurement and independent checks |
| Buildable envelope | PARTIAL | Scenario-specific 0.5 m bands and aggregate budget checks; legal road boundary unverified |
| Two designs | PARTIAL | Distinct deterministic massing where supported; small sites can have fewer |
| Individual checklists | PASS | Shared evaluator, measured results and review states |
| Real neighborhood | PARTIAL | Cached mapped footprints and roads, estimated heights and illustrative parcel |
| Live interaction | PASS | Input and map updates in production browser tests |
| Finished presentation | PARTIAL | Eight viewport checks; representative laptop performance and assistive technology review remain |
| Submission | BLOCKED | Public links and personal materials require separate action |

## E. Verification

The final full Vitest run passed 48 tests across seven files. Oxlint and explicit TypeScript compilation passed. The extended suite generated 500 deterministic inputs, including 400 valid plots and 100 intentionally rejected inputs. Of the 400 evaluated plots, 54 returned zero concepts, 6 returned one and 340 returned two. No invalid candidates or exceptions were observed. The suite checks returned candidates for geometry, area and clearance invariants.

A clean isolated npm ci and production build succeeded. The final source was copied into the isolated installation and built again with identical output sizes. A local headless Chromium profile reached cached context in 659 ms. Twelve building-type changes had a median of 42 ms and a nearest-rank 95th percentile of 274 ms, including automation and two animation frames. See [performance.json](../qa/evidence/final/performance.json). The first change was the slowest. These measurements describe the test machine only.

The demonstration generation and evaluation runs took 2.2–179.8 ms on the test machine. These are individual local observations. The production build emits the large-chunk warning. Initial JavaScript is 476.00 kB (152.95 kB gzip), lazy MapView 1,109.25 kB (306.28 kB gzip), worker 524.62 kB and CSS 90.36 kB (15.20 kB gzip).

See [testing](TESTING.md) and the [browser results](../qa/evidence/final/browser-results.json) for the final browser run. Chromium passed 21 of 21 checks across eight viewports with zero unexpected errors. Firefox and WebKit each passed 21 of 21 checks with zero unexpected errors. An independent Edge review also verified mobile controls and keyboard navigation.

## F. Demonstration results

The following measurements use an 8 m road, 3.2 m storeys and boundary edge 1. L and trapezoid use the app presets. The custom, narrow, large and infeasible cases use deterministic test coordinates. All area units are m² and heights and clearances are metres. Values are rounded for display. Open area is uncovered geometry, with qualification and planting under review. All returned designs require additional information for legal determination.

| Site and concept | Plot | Footprint | Floors | Total | Height | FAR | Open | Road actual / required | Private edges actual / required | Outcome |
|---|---:|---:|---:|---:|---:|---:|---:|---|---|---|
| Default collective garden | 429.00 | 196.00 | 3 | 588.00 | 9.60 | 1.371 | 233.00 | 2.00 / 2.00 | edge 2: 3.0 m / 3.0 m<br>edge 3: 3.0 m / 3.0 m<br>edge 4: 3.0 m / 3.0 m | REVIEW |
| Default collective stepped | 429.00 | 196.00 | 5 | 603.20 | 16.00 | 1.406 | 233.00 | 2.00 / 2.00 | edge 2: 3.0 m / 3.0 m<br>edge 3: 3.0 m / 3.0 m<br>edge 4: 3.0 m / 3.0 m | REVIEW |
| Default detached garden | 429.00 | 279.00 | 2 | 558.00 | 6.40 | 1.301 | 150.00 | 0.00 / 0.00 | edge 2: 2.0 m / 2.0 m<br>edge 3: 2.0 m / 2.0 m<br>edge 4: 2.0 m / 2.0 m | REVIEW |
| Default detached stepped | 429.00 | 196.00 | 4 | 552.16 | 12.80 | 1.287 | 233.00 | 2.00 / 2.00 | edge 2: 3.0 m / 3.0 m<br>edge 3: 3.0 m / 3.0 m<br>edge 4: 3.0 m / 3.0 m | REVIEW |
| L collective garden | 366.67 | 124.01 | 3 | 372.04 | 9.60 | 1.015 | 242.65 | 2.00 / 2.00 | edge 2: 3.0 m / 3.0 m<br>edge 3: 3.0 m / 3.0 m<br>edge 4: 3.0 m / 3.0 m<br>edge 5: 3.0 m / 3.0 m<br>edge 6: 3.0 m / 3.0 m | REVIEW |
| L collective stepped | 366.67 | 202.23 | 2 | 357.31 | 6.40 | 0.974 | 164.44 | 0.00 / 0.00 | edge 2: 2.0 m / 2.0 m<br>edge 3: 2.0 m / 2.0 m<br>edge 4: 2.0 m / 2.0 m<br>edge 5: 2.0 m / 2.0 m<br>edge 6: 2.0 m / 2.0 m | REVIEW |
| L detached garden | 366.67 | 202.23 | 2 | 404.46 | 6.40 | 1.103 | 164.44 | 0.00 / 0.00 | edge 2: 2.0 m / 2.0 m<br>edge 3: 2.0 m / 2.0 m<br>edge 4: 2.0 m / 2.0 m<br>edge 5: 2.0 m / 2.0 m<br>edge 6: 2.0 m / 2.0 m | REVIEW |
| L detached stepped | 366.67 | 202.23 | 2 | 357.31 | 6.40 | 0.974 | 164.44 | 0.00 / 0.00 | edge 2: 2.0 m / 2.0 m<br>edge 3: 2.0 m / 2.0 m<br>edge 4: 2.0 m / 2.0 m<br>edge 5: 2.0 m / 2.0 m<br>edge 6: 2.0 m / 2.0 m | REVIEW |
| Trapezoid garden | 467.50 | 255.60 | 3 | 766.80 | 9.60 | 1.640 | 211.90 | 2.00 / 2.00 | edge 2: 3.0 m / 3.0 m<br>edge 3: 3.0 m / 3.0 m<br>edge 4: 3.0 m / 3.0 m | REVIEW |
| Trapezoid stepped | 467.50 | 255.60 | 6 | 1020.32 | 19.20 | 2.183 | 211.90 | 2.00 / 2.00 | edge 2: 3.0 m / 3.0 m<br>edge 3: 3.0 m / 3.0 m<br>edge 4: 3.0 m / 3.0 m | REVIEW |
| Custom concave garden | 360.00 | 122.01 | 3 | 366.04 | 9.60 | 1.017 | 237.99 | 2.00 / 2.00 | edge 2: 3.0 m / 3.0 m<br>edge 3: 3.0 m / 3.0 m<br>edge 4: 3.0 m / 3.0 m<br>edge 5: 3.0 m / 3.0 m<br>edge 6: 3.0 m / 3.0 m | REVIEW |
| Custom concave stepped | 360.00 | 228.89 | 2 | 407.05 | 6.40 | 1.131 | 131.11 | 0.00 / 0.00 | edge 2: 2.0 m / 2.0 m<br>edge 3: 2.0 m / 2.0 m<br>edge 4: 2.0 m / 2.0 m<br>edge 5: 2.0 m / 2.0 m<br>edge 6: 2.0 m / 2.0 m | REVIEW |
| Narrow 8x17 garden | 136.00 | 60.00 | 2 | 120.00 | 6.40 | 0.882 | 76.00 | 0.00 / 0.00 | edge 2: 2.0 m / 2.0 m<br>edge 3: 2.0 m / 2.0 m<br>edge 4: 2.0 m / 2.0 m | REVIEW |
| Narrow 8x17 stepped | 136.00 | 60.00 | 2 | 98.64 | 6.40 | 0.725 | 76.00 | 0.00 / 0.00 | edge 2: 2.0 m / 2.0 m<br>edge 3: 2.0 m / 2.0 m<br>edge 4: 2.0 m / 2.0 m | REVIEW |
| Large 180x180 garden | 32400.00 | 3333.30 | 3 | 9999.90 | 9.60 | 0.309 | 29066.70 | 60.38 / 2.00 | edge 2: 61.4 m / 3.0 m<br>edge 3: 61.4 m / 3.0 m<br>edge 4: 61.4 m / 3.0 m | REVIEW |
| Large 180x180 stepped | 32400.00 | 4999.98 | 2 | 9831.67 | 6.40 | 0.303 | 27400.02 | 53.14 / 0.00 | edge 2: 55.1 m / 2.0 m<br>edge 3: 55.1 m / 2.0 m<br>edge 4: 55.1 m / 2.0 m | REVIEW |
| Infeasible 5x10 | 50.00 | — | — | — | — | — | — | — | — | Unavailable |

Full precision and individual checks are in [scenarios.json](../qa/evidence/final/scenarios.json).

## G. Changed files

- `src/engine.ts` and `src/regulations.ts` implement bounded geometry search, scenario validation, rule applicability and traceable thresholds.
- `src/site.ts` orients the illustrative demo beside a mapped road.
- `src/App.tsx`, `src/MapView.tsx` and `src/App.css` support consistent selection, review, map layers, drawing and responsive controls.
- `src/engine*.test.ts` and `qa/scenarios.test.ts` cover regression, deterministic and measured scenario cases.
- `qa/browser.mjs`, package configuration, TypeScript settings and the lockfile support browser automation. The local profiling script is in `qa/performance.mjs`. `qa/evidence/final/` contains its screenshots and results.
- README and the documents under `docs/` describe scope, sources, tests, limitations and submission requirements.

## H. Regulatory sources

The [BMA-hosted 2013 plan](https://webportal.bangkok.go.th/public/user_files_editor/76/law/y10.pdf) supplies Y.5 FAR 4.0, OSR 7.5% and the collective use threshold above 10,000 m². The plan includes exceptions requiring evidence. Generated collective concepts are conservatively limited below the threshold. The [Ministerial Regulation 55 text](https://webportal.bangkok.go.th/public/user_files_editor/95/ITA2566/O4/CI/ci-11.pdf) covers residential open space, road lines, height and private openings. The [Bangkok ordinance](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk24.pdf) adds local open-space, frontage, access and parking provisions. See [regulatory inventory](REGULATIONS.md) for clauses, applicability and unresolved interpretations. The [BMA draft notice](https://webportal.bangkok.go.th/cpud/page/sub/18974/-/0/info/541082) describes a draft review. Confirm current enactment and parcel-specific controls with the authorities.

## I. Visual evidence

The [final evidence directory](../qa/evidence/final/) contains the 20 inspected screenshots. The numbered files cover desktop, both concepts, envelope, irregular plots, dimensions, height, open space, comparison, checklist, invalid drawing, unavailable design, mobile, tablet, laptop, neighborhood and source dialog. Browser results record the automated checks.

## J. Run instructions

~~~powershell
npm.cmd ci
npm.cmd test
npm.cmd run lint
npx.cmd tsc -b --pretty false
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1
~~~

The local production preview was verified at http://127.0.0.1:4173/. Use `npm.cmd run dev` for development. Browser automation instructions are in [testing](TESTING.md).

## K. Remaining work

1. **Application** — No known P0 defect was observed after the final regression checks. Straight supporting frontage is required. Architectural layout, connected access, planting and special site conditions remain outside the modeled geometry.
2. **Legal and geographic evidence** — Obtain surveyed boundaries, zoning, public-road status and width, and review current law, exceptions and site-specific controls with qualified local professionals.
3. **Performance and infrastructure** — The map and worker chunks exceed Vite's warning threshold. WebGL is required for the 3D map. Failure messages remain visible on mobile. Optional raster tiles depend on network availability. Profile on representative laptops and additional hardware configurations.
4. **Public delivery** — Public release verification is recorded in [RELEASE.md](RELEASE.md). General Machines submission remains separate.
5. **Personal submission** — The candidate must write the personal material and review raw transcripts for credentials and privacy. See [submission checklist](SUBMISSION_CHECKLIST.md).


