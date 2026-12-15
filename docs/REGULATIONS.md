# Regulation registry and research status

This prototype is a preliminary feasibility aid and does not determine legal compliance. Confirm the exact parcel zoning, frontage, road right-of-way, building classification, local restrictions and current law with Bangkok authorities.

## Current planning basis

The BMA Planning Information One Stop Service publishes the Bangkok Comprehensive Plan B.E. 2556 (2013), including the zoning and land-use maps. BMA's latest notice reviewed here says the fourth-revision draft was posted for public review from 10 August through 9 November 2026. The notice documents draft review, not enactment. As of 15 December 2026, the reviewed official BMA materials still expose the 2013 plan and draft material. This limited source review is not a conclusive Royal Gazette search; verify enactment or amendment status before parcel decisions.

Primary references:

- [Official 2013 plan text hosted by BMA](https://webportal.bangkok.go.th/public/user_files_editor/76/law/y10.pdf)
- [BMA planning One Stop Service](https://webportal.bangkok.go.th/cpdonestopservice)
- [BMA planning GIS data service](https://webportal.bangkok.go.th/public/cpdonestopservice/page/sub/8107)
- [BMA official fourth-revision draft notice](https://webportal.bangkok.go.th/cpud/page/sub/18974/-/0/info/541082)
- [Ministerial Regulation No. 55, B.E. 2543, hosted by BMA](https://webportal.bangkok.go.th/public/user_files_editor/95/ITA2566/O4/CI/ci-11.pdf)
- [Bangkok Building Control Ordinance B.E. 2544, BMA-hosted text](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk24.pdf)
- [Bangkok Building Control Ordinance, Royal Gazette scan](https://bmc.go.th/wp-content/uploads/2020/05/169.pdf)
- [BMA Building Control Office FAQ](https://webportal.bangkok.go.th/bco/page/main/6481/FAQ)

## Implemented registry

The typed runtime registry is in `src/regulations.ts`. Its verification flag identifies rules whose primary source has been inspected; it does not imply the app evaluates every condition.

| Rule | Instrument and clause | Supported text / formula | App status |
|---|---|---|---|
| Y.5 FAR | 2013 Plan, Section 12(1), printed p. 23 | Maximum counted floor area = land area × 4.0 | Implemented as base-area cap; parcel zone is user supplied |
| Y.5 OSR | 2013 Plan, Section 12(2), printed p. 23 | Qualifying open space / counted floor area ≥7.5%; at least half of required open space is permeable planting | Ratio shown; qualification and planting allocation are not certified |
| Y.5 use | 2013 Plan, Sections 7 and 12 | Medium-density residential use with listed conditions and exceptions | User selection; exact permitted use is not determined |
| Collective residential threshold | 2013 Plan, Section 12(11), PDF p. 21 | Above 10,000 m² is restricted unless on a public road with right-of-way ≥30 m, within 500 m of mass-transit station surroundings, or a specified public low-income housing project | Threshold flagged; exceptions not evaluated |
| Local residential open space | Bangkok Ordinance, Section 52(1) | At least 30% of land area for residential buildings | Not independently measured against legal qualifying space |
| National residential open space | Regulation 55, Section 33(1) | At least 30% of the largest floor level for residential/collective residential buildings | Engine computes a proxy threshold; qualifying-area legality remains review |
| Road line | Regulation 55, Section 41 | General provision for roads under 6 m; specified taller/category trigger: 6 m from centreline for <10 m roads; 10% of road width for 10–20 m inclusive; 2 m for >20 m | Simplified single straight frontage; applicability and legal road boundary require confirmation |
| Local road line | Bangkok Ordinance, Section 50 | 3 m from centreline for roads <6 m; specified triggers use 6 m from centreline for <10 m, 10% width for 10–20 m, 2 m above 20 m; a small-residential exception has additional conditions | Not fully combined with national rule and exceptions; review required |
| Public water setback | Regulation 55, Section 42 | 3 m from public-water boundary if water width <10 m; 6 m at/above 10 m; 12 m for large public water bodies, subject to listed exceptions | Unsupported boundary class; not modeled |
| Road height | Regulation 55, Sections 44–46 | Height at a point ≤2× perpendicular horizontal distance to opposite public-road boundary; Sections 45–46 address two-road and corner cases | Simplified single straight-road clipping only; special cases unsupported |
| Building spacing | Regulation 55, Section 48 | Same-owner buildings have different spacing requirements depending on openings/blank walls and both heights | Other building geometries/classes not evaluated |
| Private boundary openings | Regulation 55, Section 50 | Walls with windows, doors, vents, light openings or balconies: 2 m at height ≤9 m; 3 m if >9 m and <23 m; narrower-distance exceptions have additional conditions | Generic private-edge assumption only; check alongside local Sections 54–55 |
| Local private clearance | Bangkok Ordinance, Sections 54–55, PDF p. 16 | Section 54: openings/balconies on floors 2 and below or ≤9 m require 2 m, floors 3 and above or >9 m require 3 m. Where triggers overlap use 3 m conservatively. Section 55: general surrounding open space 1 m through 15 m, 2 m above 15 m, with a small-house exception | Must account for storeys as well as height; wall condition and exceptions need review |
| Public-way frontage | Bangkok Ordinance, Section 53, PDF p. 16 | For public-way buildings exempt from front space under 52(3)/(6), facing length >1/8 exterior perimeter and building line ≤20 m from public way | Public-way status and frontage need verification |
| Collective unit area | Regulation 55, Section 19 | Minimum 20 m² internal residential area per unit in a collective residential building | Unit plans are absent; review required |
| Fire escape | Regulation 55, Sections 27–32 | Section 27 requires a fire escape stair for ≥4 storeys and ≤23 m, or a 3-storey building with roof above the third floor >16 m²; detailed requirements follow | No stairs, egress routes or roof access are modeled |
| Collective parking | Bangkok Ordinance, Sections 83(3), 84(3), PDF p. 27 | Collective residential or condominium with units ≥60 m² triggers parking, turning and vehicle access; one space per unit | Unit sizes/counts and layout absent; review required |
| Aviation | Site-specific controls | Applicability depends on location and authority constraints | Not established from these inputs; review required |

## Y.5 and Y.6 distinction

The BMA-hosted plan was checked at the end of Section 12 immediately before Section 13. Section 12(1)–(2) sets **Y.5 FAR 4.0 and OSR 7.5%**, including at least 50% permeable area of qualifying open space. Section 13(1)–(2) applies **Y.6 FAR 4.5 and OSR 6.5%**. The runtime source of constants is `Y5` in `src/regulations.ts`; engine and dashboard calculations import it.

## Distinct open-space tests

These primary texts do not describe one interchangeable open-space denominator:

- Y.5 plan Section 12(2): OSR threshold is tied to total floor area, subject to the building-control uncovered-space minimum. The Thai text requires permeable planting at least 50% of the open-space area itself, not just 50% of the minimum OSR budget.
- Bangkok Ordinance Section 52(1): dwelling buildings must have open space equal to at least 30% of land area.
- Regulation 55 Section 33(1): residential buildings must have open space of at least 30% of the largest floor level.

Do not add or collapse these thresholds without resolving the legal definition and overlap of qualifying areas, covered areas, exclusions, and the exact building class. The prototype's “outside footprint” is an indicative geometric remainder, not certified qualifying space; it does not allocate planted/permeable areas. Show these checks as review until those conditions are modeled and validated.

## Applicability cautions and research limits

Regulation 55 Section 41 and Bangkok Ordinance Section 50 overlap but have distinct wording, triggers and exceptions. The local ordinance's road-line exception refers to limited residential building conditions (storeys/height, whether the site is on a public road and area); the rule cannot be resolved solely from a generic “house/collective” selector. In particular, the current geometry must not infer applicability merely from a shared candidate label.

Bangkok Ordinance Section 52(6) can require a continuous front open area at least 6 m wide for listed uses/building heights (12 m when above three storeys), with a minimum length relative to building perimeter and connection to an internal road at least 6 m wide. That is distinct from a uniform frontage offset and is not implemented. Regulation 55 Sections 45–46 add height treatment for two-road/corner conditions; Section 42 adds water setbacks. The current one-frontage model does not cover these cases.

Bangkok Ordinance Section 54 and Regulation 55 Section 50 both address openings near a private boundary, while local Section 55 establishes a general surrounding clear space with exceptions. The governing geometry depends on wall openings, building height and classification; the app's generic private-edge clearance is not a complete legal calculation. Fire egress, collective unit layout (including the 20 m² minimum), parking, aviation and any project-specific permit conditions also need review.

These source summaries are engineering traceability, not legal advice. The application does not certify permits or full compliance. Recheck primary texts, amendments and the exact parcel with qualified local professionals and authorities before relying on results.

## Final model treatment

The generator conservatively limits collective concepts to below 10,000 m² without evidence for a statutory exception. Bangkok Sections 50 and 53 and the conditional Section 52(6) are explicit review checks. Section 53 applies to qualifying public-way cases exempt from specified Section 52 requirements. Public-road status and the legal boundary remain unverified. Water, unit plans, fire access, parking and aviation are also review items. The planting estimate assumes all uncovered land qualifies and applies 50% to that area, subject to the governing minimum. Actual qualifying and planted areas require a site plan.
