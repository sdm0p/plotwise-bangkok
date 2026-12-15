# Requirements and acceptance evidence

Status describes the local implementation and observed checks. Legal applicability and parcel records need external confirmation. Evidence paths refer to the production preview unless stated otherwise.

| ID | Requirement | Baseline or reproduction | Correction and evidence | Status | Remaining limit |
|---|---|---|---|---|---|
| P0-01 | No invalid geometry or false success | L preset, collective, edge 1, 8 m road, 3.2 m storey produced invalid floors and a success verdict | Ring cleanup and validation in `engine.ts`; `engine.scenario.test.ts`; dashboard uses all evaluator failures | PASS | Numerical tolerance applies |
| P0-02 | Setbacks converge to actual height | L preset, detached, Stepped | Bounded floor-count search regenerates each trial with its own setbacks; scenario tests | PASS | Unsupported fronts rejected |
| P0-03 | Envelope matches selected scenario | Default detached Garden used maximum-height setbacks | Scenario height and floors supplied to `generateEnvelope`; scenario containment test; evidence 04–05 | PASS | Aggregate budgets cannot be represented as a unique volume |
| P0-04 | Large parcels generate within budgets | 180 m square returned no concepts | Geometry-derived inset search bound; 50–250 m fixtures in scenario and extended tests | PASS | Conditional use above 10,000 m² needs review |
| P0-05 | Concept identity remains stable | Select unavailable Garden on 8 × 17 m plot | Independent concept selection and unavailable state in `App.tsx`; browser scenario | PASS | A site can have only one or zero alternatives |
| P0-06 | Invalid drafts cannot finish | Valid polygon followed by crossing point and Finish | Separate draft, preview, validation, undo, clear, cancel and commit; browser drawing checks | PASS | Pointer interaction varies by device |
| GIS-01 | Reject incompatible straight frontage | Re-entrant L edge crosses parcel | `frontageIssue` and evaluator; reversed winding and re-entrant tests | PASS | Surveyed curved roads and corner sites need a different model |
| GEO-01 | Metric geometry, holes and disconnected components | Duplicate vertices and narrow necks | Projected clipping, normalization and independent area checks in `engine.ts`; extended tests | PASS | Near-degenerate geometry may be rejected |
| DESIGN-01 | Distinct useful alternatives | Previous stepped design had less area than Garden | Bounded terrace and floor search; scenario and extended tests | PARTIAL | Small sites may support one design; cores and structural design require an architect |
| RULE-01 | Y.5 FAR, OSR, planting and local rules | Incorrect or incomplete assumptions | Registry and `REGULATIONS.md`; independent source review; tests of formulas | PARTIAL | Official zoning, access, use, parking and qualifying space need review |
| RULE-02 | Correct open-space denominators | Land, largest floor and total floor area differ | Separate thresholds and uncovered union proxy; evaluator tests | PARTIAL | Actual qualifying space and planting are unverified |
| RULE-03 | Conditional local and national provisions | Storey triggers, §52, §53, §54, §83–84 and use thresholds | Registry and source notes; conservative modeled clearance | REQUIRES EXTERNAL VERIFICATION | Site inputs, exceptions and authoritative interpretation required |
| RULE-04 | Consistent individual and overall checks | Dashboard omitted evaluator failures | Shared evaluator, detailed rows and comparison; browser status checks | PASS | Legal checks remain open |
| MAP-01 | Real geographically aligned context | Sparse immediate default surroundings and estimated heights | Cached OSM footprints and roads, height source colors, coverage warning, optional street map | PARTIAL | OSM coverage is incomplete and heights are estimates |
| MAP-02 | Rule-specific geometry and dimensions | Text matching activated unrelated highlights | Stable IDs, separate setback strips, dimensions and height envelope; evidence 09–11 | PARTIAL | Legal road boundary and qualifying planting geometry unknown |
| MAP-03 | Camera and fallback | Distant default, external tile failures | Fit plot, camera reset, cached context, optional raster and WebGL fallback | PARTIAL | WebGL needed for map; raster service depends on network |
| UX-01 | Responsive comparison and accessible controls | Generic parcel rectangle and missing details | Actual outlines, individual checks, keyboard modal handling; browser matrix | PASS | Manual assistive technology review remains useful |
| PERF-01 | Live updates and normal laptop use | Large map bundle and synchronous geometry | Lazy map, memoized calculations, bounded search; build and browser measurements | PARTIAL | Large chunk warning and representative laptop profiling remain |
| ASSIGN-01 | Draw and edit arbitrary plot, select zone, road and type | Editable WGS84 plot and Y.5 preset | Draft and vertex tests, input controls, browser evidence | PASS | User supplies zoning and road width |
| ASSIGN-02 | Show applicable rules, allowed space and floor areas | Geometry and legal assumptions needed reconciliation | Evaluator, scenario envelopes, floor sums and linked sources | PARTIAL | Legal and site conditions remain open |
| ASSIGN-03 | Two designs with individual checklists | Some sites cannot support both | Independent candidate validation and comparison | PARTIAL | Availability depends on geometry and constraints |
| ASSIGN-04 | Real site and live interaction | OSM extract and local inputs | Map and browser checks across eight viewports | PARTIAL | Survey and official parcel zoning unavailable |
| ASSIGN-05 | Finished presentation and reproducible build | Large bundle and limited browser coverage | Production build, browser evidence and isolated install check | PARTIAL | Public hosting and laptop profiling remain |
| SUBMIT-01 | Seven part public submission | Personal and public deliverables absent | `SUBMISSION_CHECKLIST.md` | BLOCKED | Candidate authors personal material and authorizes publication separately |
| GEO-02 | Validate crossing rings independently | Basic validity predicate missed self-intersections | Explicit intersection and hole containment checks on clipped and candidate geometry; crossing-ring and invalid-hole regressions | PASS | Near-degenerate geometry may be rejected |
| DESIGN-02 | Single building has connected floors | Narrow neck produced disconnected components | Select largest component per plate and verify floor containment and connectivity | PASS | Multi-building schemes require separate spacing and access analysis |
| METRIC-01 | Reported metrics match geometry | Stored footprint, FAR and OSR could be altered without a failed check | Independent metric reconciliation and tampering tests | PASS | Uses stated numerical tolerances |
| RULE-05 | Local road and public-way conditions | National road model omitted local applicability | Explicit Bangkok §§50 and 53 review checks with source links | REQUIRES EXTERNAL VERIFICATION | Legal road status and boundary require evidence |
| RULE-06 | Connected front open area | Conditional §52(6) access was not explicit | Trigger review by height or storeys and show conditional 6 m or 12 m width | PARTIAL | Exceptions and access geometry require a site layout |
| RULE-07 | Collective use threshold | Large concepts exceeded 10,000 m² without exception evidence | Conservative generation cap and independent threshold review | PARTIAL | Exceptions require official evidence |
| RULE-08 | Other material site checks | Comparison omitted review conditions | Shared evaluator includes unit area, fire, parking, aviation, water and special controls | REQUIRES EXTERNAL VERIFICATION | Plans and authority evidence are absent |
| RULE-09 | Planting denominator | Minimum proxy alone could understate the requirement | Conditional estimate uses half of uncovered area when it all qualifies | PARTIAL | Qualifying and planted geometry unverified |
| MAP-04 | Initial concept framing | Default camera made the plot difficult to inspect | Increase initial and reset zoom while retaining nearby context | PASS | Fit plot and camera controls remain available |
| QA-01 | Browser coverage | Earlier screenshots and browser checks used older build | Production Chromium, Firefox and WebKit interaction suites and 20 final screenshots | PASS | Representative hardware profiling remains open |

## Evidence

See `TESTING.md`, `FINAL_AUDIT.md`, `qa/evidence/final/browser-results.json` and `qa/evidence/final/scenarios.json` for measured results. Run `npm test`, `npm run lint`, `npm run build` and the browser script against a local preview.
