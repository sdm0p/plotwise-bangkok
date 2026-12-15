import { describe, expect, it } from 'vitest'
import {
  applyBoundarySetbacks,
  evaluateCandidate,
  generateCandidates,
  geometryFeature,
  makePlot,
  plotArea,
  setbacksForCandidate,
  toMetric,
  toWgs,
  y5RoadSetback,
  type Candidate,
} from './engine'

const center = toMetric([[[100.559096, 13.899848]]])[0][0]
const metricPlot = (ring: number[][]) => {
  const geographic = ring.map(([x, y]) => [center[0] + x, center[1] + y])
  geographic.push(geographic[0])
  return makePlot(toWgs([geographic])[0])
}
const rect = (w: number, h: number) => metricPlot([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]])

describe('independent geometry adversarial checks', () => {
  it('rejects invalid, degenerate, and fewer-than-three-corner parcels', () => {
    expect(() => makePlot([[Number.NaN, 13.9], [100.56,13.9], [100.56,13.9001]])).toThrow()
    expect(() => makePlot([[100.56, 13.9], [100.56, 13.9], [100.56, 13.9]])).toThrow()
    expect(() => makePlot([[100.56, 13.9], [100.5601, 13.9]])).toThrow(/three distinct/i)
  })

  it('returns an empty feasible region when setbacks consume a parcel', () => {
    const plot = rect(12, 12)
    expect(applyBoundarySetbacks(plot, [7,7,7,7])).toBeNull()
  })

  it('preserves separated buildable components from a narrow U-shaped parcel', () => {
    const plot = metricPlot([[0,0],[30,0],[30,20],[25,20],[25,1.5],[5,1.5],[5,20],[0,20]])
    const inside = applyBoundarySetbacks(plot, Array(8).fill(1))
    expect(inside).not.toBeNull()
    expect(inside?.type).toBe('MultiPolygon')
    expect(plotArea(geometryFeature(inside!))).toBeGreaterThan(0)
  })

  it('keeps road-setback threshold behavior on both sides of the lower-building trigger', () => {
    expect(y5RoadSetback(8, 8, 2)).toBe(0)
    expect(y5RoadSetback(8, 8.0001, 2)).toBe(2)
    expect(y5RoadSetback(8, 9, 3)).toBe(2)
    expect(y5RoadSetback(8, 22.999, 7)).toBe(2)
    expect(y5RoadSetback(8, 23, 8)).toBe(2)
    expect(y5RoadSetback(10, 10, 3)).toBe(1)
    expect(y5RoadSetback(20, 10, 3)).toBe(2)
    expect(y5RoadSetback(20.001, 10, 3)).toBe(2)
  })

  it('accepts a footprint touching the parcel edge but fails a fully outside footprint with numeric area', () => {
    const plot = rect(20, 20)
    const ring = plot.geometry.coordinates[0]
    const touching = {
      id: 'garden' as const, name: 'edge-touch', floors: [{ type: 'Polygon' as const, coordinates: [ring] }],
      areas: [400], total: 400, height: 3.2, footprint: 400, far: 1, osr: 0,
    }
    const touchChecks = evaluateCandidate(plot, touching, 8, 3.2, 0, [0,0,0,0])
    expect(touchChecks.find(check => check.id === 'plot-containment')?.status).toBe('PASS')
    const [cx, cy] = center
    const outsideRing = toWgs([[[cx+30,cy-5],[cx+40,cy-5],[cx+40,cy+5],[cx+30,cy+5],[cx+30,cy-5]]])[0]
    const outside = { ...touching, floors: [{ type: 'Polygon' as const, coordinates: [outsideRing] }] }
    const check = evaluateCandidate(plot, outside, 8, 3.2, 0, [0,0,0,0]).find(c => c.id === 'plot-containment')!
    expect(check.status).toBe('FAIL')
    expect(check.actual).toBeCloseTo(100, 0)
  })

  it('produces finite deterministic candidates with containment, FAR, edge and open-space invariants across 100 seeded irregular sites', () => {
    let seed = 0x51A7E
    const random = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 0x100000000 }
    for (let scenario = 0; scenario < 100; scenario++) {
      const n = 5 + Math.floor(random() * 4)
      const width = 22 + random() * 58, depth = 22 + random() * 68
      const phase = random() * Math.PI * 2
      const pts = Array.from({ length: n }, (_, i) => {
        const angle = phase + 2 * Math.PI * i / n
        const radial = .72 + random() * .28
        return [Math.cos(angle) * width * radial / 2, Math.sin(angle) * depth * radial / 2]
      })
      if (scenario % 2) pts.reverse()
      let plot
      try { plot = metricPlot(pts) } catch { continue } // Random radial rings can still be rejected by polygon validity checks.
      const roadWidth = 4 + Math.floor(random() * 21), storeyHeight = 2.8 + random() * 1.2
      let candidates: Candidate[]
      try { candidates = generateCandidates(plot, roadWidth, storeyHeight, 'collective', scenario % pts.length) }
      catch (error) { throw new Error(`Candidate generation failed for deterministic scenario ${scenario}: ring=${JSON.stringify(pts)}, roadWidth=${roadWidth}, storeyHeight=${storeyHeight}`, { cause: error }) }
      for (const candidate of candidates) {
        let checks
        try { checks = evaluateCandidate(plot, candidate, roadWidth, storeyHeight, scenario % pts.length, setbacksForCandidate(plot, roadWidth, candidate, scenario % pts.length)) }
        catch (error) { throw new Error(`Validation failed for deterministic scenario ${scenario}: ring=${JSON.stringify(pts)}, roadWidth=${roadWidth}, storeyHeight=${storeyHeight}, concept=${candidate.id}`, { cause: error }) }
        const byId = new Map(checks.map(check => [check.id, check]))
        expect(candidate.total).toBeCloseTo(candidate.areas.reduce((sum, area) => sum + area, 0), 4)
        expect([candidate.height,candidate.footprint,candidate.total,candidate.far,...candidate.areas].every(Number.isFinite)).toBe(true)
        expect(byId.get('geometry-validity')?.status).toBe('PASS')
        expect(byId.get('plot-containment')?.status).toBe('PASS')
        expect(byId.get('far')?.status).toBe('PASS')
        expect(byId.get('setbacks')?.status).toBe('PASS')
        expect(byId.get('road-height-plane')?.status).toBe('PASS')
        expect(byId.get('residential-open-space')?.status).not.toBe('FAIL')
      }
    }
  }, 30000)
})
