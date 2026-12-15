import { describe, expect, it } from 'vitest'
import { evaluateCandidate, generateCandidates, makePlot, setbacksForCandidate, toMetric, toWgs, type Candidate } from './engine'
import { demoCenter } from './site'

const [cx,cy]=toMetric([[demoCenter]])[0][0]
const points=toWgs([[[cx-50,cy-50],[cx+50,cy-50],[cx+50,cy+50],[cx-50,cy+50]]])[0]
const plot=makePlot(points)
const candidate:Candidate={id:'garden',name:'Test',floors:[plot.geometry],areas:[10000],total:10000,height:3.2,footprint:10000,far:1,osr:0}

describe('independent validation failures',()=>{
  it('rejects holes outside the exterior and nested holes',()=>{
    const square=(x:number,y:number,size:number)=>toWgs([[[cx+x,cy+y],[cx+x+size,cy+y],[cx+x+size,cy+y+size],[cx+x,cy+y+size],[cx+x,cy+y]]])[0]
    const outer=square(-40,-40,70)
    for(const holes of [[square(35,35,5)],[square(-20,-20,20),square(-15,-15,5)]]){
      const floor={type:'Polygon' as const,coordinates:[outer,...holes]}
      expect(evaluateCandidate(plot,{...candidate,floors:[floor]},8,3.2,0,[0,0,0,0])[0].status).toBe('FAIL')
    }
    const valid={type:'Polygon' as const,coordinates:[outer,square(-20,-20,10)]}
    expect(evaluateCandidate(plot,{...candidate,floors:[valid]},8,3.2,0,[0,0,0,0])[0].status).toBe('PASS')
  })
  it('keeps a single connected component on narrow-neck sites',()=>{
    const points=[[0,0],[20,0],[20,8],[40,8],[40,0],[60,0],[60,20],[40,20],[40,12],[20,12],[20,20],[0,20]]
    const site=makePlot(toWgs([points.map(([x,y])=>[cx+x,cy+y])])[0])
    const candidates=generateCandidates(site,8,3.2,'house',11)
    expect(candidates.length).toBeGreaterThan(0)
    for(const c of candidates) expect(c.floors.every(f=>f.type==='Polygon')).toBe(true)
  })
  it('rejects tampered stored footprint, FAR and OSR metrics',()=>{
    const generated=generateCandidates(plot,8,3.2,'house')[0]
    expect(generated).toBeDefined()
    for(const field of ['footprint','far','osr'] as const){
      const checks=evaluateCandidate(plot,{...generated,[field]:generated[field]+1},8,3.2,0,setbacksForCandidate(plot,8,generated,0))
      expect(checks.find(c=>c.id==='metric-reconciliation')?.status).toBe('FAIL')
    }
  })
  it('rejects crossing rings even when the basic validity predicate accepts them',()=>{
    const ring=toWgs([[[cx-40,cy-40],[cx+30,cy+30],[cx-40,cy+30],[cx+20,cy-40],[cx-40,cy-40]]])[0]
    const checks=evaluateCandidate(plot,{...candidate,floors:[{type:'Polygon',coordinates:[ring]}]},8,3.2,0,[0,0,0,0])
    expect(checks.find(c=>c.id==='geometry-validity')?.status).toBe('FAIL')
  })
  it('rejects disconnected plates as a single building',()=>{
    const floor={type:'MultiPolygon' as const,coordinates:[ [toWgs([[[cx-30,cy-20],[cx-10,cy-20],[cx-10,cy],[cx-30,cy],[cx-30,cy-20]]])[0]], [toWgs([[[cx+10,cy-20],[cx+30,cy-20],[cx+30,cy],[cx+10,cy],[cx+10,cy-20]]])[0]] ]}
    const checks=evaluateCandidate(plot,{...candidate,floors:[floor]},8,3.2,0,[0,0,0,0])
    expect(checks.find(c=>c.id==='connected-floor-plates')?.status).toBe('FAIL')
  })
  it('rejects supplied setbacks that disagree with the actual scenario',()=>{
    const checks=evaluateCandidate(plot,candidate,8,3.2,0,[0,0,0,0])
    expect(checks.find(c=>c.id==='setback-requirements')?.status).toBe('FAIL')
    expect(checks.find(c=>c.id==='setbacks')?.status).toBe('FAIL')
  })
  it('fails invalid floors before attempting polygon operations',()=>{
    const ring=[points[0],points[2],points[1],points[3],points[0]]
    const checks=evaluateCandidate(plot,{...candidate,floors:[{type:'Polygon',coordinates:[ring]}]},8,3.2,0,[0,0,0,0])
    expect(checks.some(c=>c.id==='geometry-validity'&&c.status==='FAIL')).toBe(true)
  })
  it('fails an OSR that cannot be met even if all uncovered area qualifies',()=>{
    const checks=evaluateCandidate(plot,candidate,8,3.2,0,[0,0,0,0])
    expect(checks.find(c=>c.id==='y5-osr')?.status).toBe('FAIL')
  })
})
