# Assumptions and limits

- The demo center is 13.8949758374 N, 100.5497712318 E. Its 13 × 33 m outline follows a nearby mapped road direction. It is an illustrative plot, not a surveyed parcel.
- Y.5 is a user-supplied zoning assumption. The application does not verify the legal zoning of any parcel.
- The default 8 m road right-of-way is an assumption. The selected edge is treated as the legal near boundary of a straight road of symmetric width. Mapped centerlines do not establish legal boundaries. Multiple roads, curved roads, waterways and easements require separate review.
- Both types are schematic residential massing. Private-facing walls are assumed to have openings. The conservative clearance is 3 m for at least three storeys or height above 9 m, otherwise 2 m. Road rules use the selected frontage and simplified applicability assumptions.
- The 22 m ceiling is a product scope limit. Storey height is user controlled. All generated floor area is counted without exclusions or bonuses.
- Uncovered land is measured from the union of projected plates. It is an upper bound on qualifying open space. No planted area is allocated. The displayed planting estimate assumes all uncovered land qualifies and applies the 50% ratio to that area, subject to the governing minimum. Legal qualification and actual planting require a site plan.
- FAR is 4.0 and minimum Y.5 OSR is 7.5%. Local residential and national open-space proxies use different denominators. See [regulations](REGULATIONS.md) for applicability and exceptions.
- Geometry operations use small numerical tolerances. The evaluator permits less than 0.05 m² outside-area discrepancy and 0.05 m clearance tolerance. The independent height-plane vertex tolerance is 0.01 m. Near-degenerate plots can be rejected.
- No unit layout, stair, lift, parking, access, fire, structural or aviation design is generated. Large collective projects above 10,000 m² need exception review.
- OSM building heights are mapped where available, otherwise derived from levels or estimated. Coverage and currency are uneven. External tiles are optional and may fail.

Collective concepts are limited below 10,000 m² without evidence of an exception. Each concept represents one building with connected floor plates. When a setback divides the site, the generator selects the largest connected component and validates the resulting floors.
