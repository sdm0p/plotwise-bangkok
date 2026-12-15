import { describe, expect, it } from 'vitest'
import { evaluateCandidate, frontageIssue, generateCandidates, generateEnvelope, makePlot, plotArea, setbacksForCandidate, toMetric, toWgs } from './engine'
import { demoCenter } from './site'

const preset = (shape: 'rect'|'l'|'trapezoid') => {
  const w=shape==='rect'?13:22,h=shape==='rect'?33:25,x=w/2/108200,y=h/2/110900
  const raw=shape==='l'?[[-x,-y],[-x/3,-y],[-x/3,0],[x,0],[x,y],[-x,y]]:shape==='trapezoid'?[[-x,-y],[x,-y],[x*.7,y],[-x*.7,y]]:[[-x,-y],[x,-y],[x,y],[-x,y]]
  return makePlot(raw.map(([dx,dy])=>[100.559096+dx,13.899848+dy]))
}
describe('scenario regressions',()=>{
  it('validates L-shaped collective and detached concepts against their actual setbacks',()=>{
    const plot=preset('l')
    for(const type of ['collective','house'] as const){
      const candidates=generateCandidates(plot,8,3.2,type,0)
      expect(candidates).toHaveLength(2)
      for(const candidate of candidates){
        const checks=evaluateCandidate(plot,candidate,8,3.2,0,setbacksForCandidate(plot,8,candidate,0))
        expect(checks.filter(c=>c.status==='FAIL')).toEqual([])
      }
    }
  })
  it('contains the selected detached scenario in its own envelope',()=>{
    const plot=preset('rect'), candidate=generateCandidates(plot,8,3.2,'house',0)[0]
    const slices=generateEnvelope(plot,8,3.2,'house',0,candidate)
    expect(slices.length).toBeGreaterThan(0)
    expect(plotArea({type:'Feature',properties:{},geometry:slices[0].geometry})).toBeGreaterThanOrEqual(candidate.footprint-.05)
  })
  it('rejects a re-entrant frontage and supports reversed winding on an outer edge',()=>{
    const plot=preset('l')
    expect(frontageIssue(plot,0)).toBeNull()
    expect(frontageIssue(plot,1)).toMatch(/re-entrant/)
    expect(generateCandidates(plot,8,3.2,'collective',1)).toEqual([])
    const reverse=makePlot([...plot.geometry.coordinates[0]].reverse())
    expect(frontageIssue(reverse,5)).toBeNull()
  })
  it('uses a conservative three-storey private clearance below 9 metres',()=>{
    const plot=preset('rect')
    const candidate=generateCandidates(plot,8,2.8,'collective',0)[0]
    expect(candidate).toBeDefined()
    expect(candidate.floors.length).toBe(3)
    expect(setbacksForCandidate(plot,8,candidate,0).slice(1)).toEqual([3,3,3])
  })
  it('finds bounded area budgets on large rectangles',()=>{
    const [x,y]=toMetric([[[100.559096,13.899848]]])[0][0]
    for(const side of [50,80,100,180,250]){
      const h=side/2,plot=makePlot(toWgs([[[x-h,y-h],[x+h,y-h],[x+h,y+h],[x-h,y+h],[x-h,y-h]]])[0])
      for(const type of ['house','collective'] as const){
        const candidates=generateCandidates(plot,8,3.2,type,0)
        expect(candidates).toHaveLength(2)
        for(const candidate of candidates){
          expect(candidate.footprint).toBeLessThanOrEqual(plotArea(plot)*.7+.05)
          expect(evaluateCandidate(plot,candidate,8,3.2,0,setbacksForCandidate(plot,8,candidate,0)).filter(c=>c.status==='FAIL')).toEqual([])
        }
      }
    }
  },30000)
  it('keeps collective concepts below the use threshold without exception evidence',()=>{
    const [x,y]=toMetric([[demoCenter]])[0][0]
    const plot=makePlot(toWgs([[[x-40,y-40],[x+40,y-40],[x+40,y+40],[x-40,y+40]]])[0])
    const candidates=generateCandidates(plot,8,3.2,'collective',0)
    expect(candidates).toHaveLength(2)
    for(const candidate of candidates){
      expect(candidate.total).toBeLessThanOrEqual(10000)
      expect(evaluateCandidate(plot,candidate,8,3.2,0,setbacksForCandidate(plot,8,candidate,0)).find(c=>c.id==='collective-use-threshold')?.status).toBe('PASS')
    }
  })
  it('searches terrace depths for a higher area stepped alternative on the default parcel',()=>{
    const [garden,stepped]=generateCandidates(preset('rect'),8,3.2,'collective',0)
    expect(stepped.floors.length).toBeGreaterThan(garden.floors.length)
    expect(stepped.total).toBeGreaterThan(garden.total)
    expect(stepped.areas.at(-1)!).toBeLessThan(stepped.areas[0])
  })
})
