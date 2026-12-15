import { describe, expect, it } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import booleanValid from '@turf/boolean-valid'
import { evaluateCandidate, generateCandidates, geometryFeature, makePlot, plotArea, setbacksForCandidate, toMetric, toWgs } from './engine'
import type { Geometry } from './engine'

const origin = toMetric([[[100.559096, 13.899848]]])[0][0]
const geographic = (points: number[][]) => toWgs([[...points.map(([x,y]) => [origin[0]+x, origin[1]+y]), [origin[0]+points[0][0], origin[1]+points[0][1]]]])[0]
const rectangle = (w: number, h: number) => [[0,0],[w,0],[w,h],[0,h]]
const area = (geometry: Geometry) => {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  const ringArea = (ring: number[][]) => {
    const points = toMetric([ring])[0], [x,y] = points[0]
    return Math.abs(points.slice(0,-1).reduce((sum,p,i) => {
      const q=points[i+1]
      return sum+(p[0]-x)*(q[1]-y)-(q[0]-x)*(p[1]-y)
    },0)/2)
  }
  return polygons.reduce((sum,rings) => sum+ringArea(rings[0])-rings.slice(1).reduce((holes,ring)=>holes+ringArea(ring),0),0)
}

describe('extended independent geometry acceptance', () => {
  it('handles the full range of rectangular parcel sizes without false success', () => {
    for(const [w,h] of [[5,10],[8,17],[13,33],[20,40],[50,50],[80,80],[100,100],[180,180],[250,250]]) {
      const plot=makePlot(geographic(rectangle(w,h)))
      for(const type of ['house','collective'] as const) {
        const candidates=generateCandidates(plot,8,3.2,type)
        if(w>=13) expect(candidates.length, `${w}×${h} ${type}`).toBe(2)
        for(const candidate of candidates) {
          const checks=evaluateCandidate(plot,candidate,8,3.2,0,setbacksForCandidate(plot,8,candidate,0))
          expect(checks.filter(c=>c.status==='FAIL'), `${w}×${h} ${type} ${candidate.id}`).toEqual([])
          expect(candidate.total).toBeCloseTo(candidate.floors.reduce((sum,floor)=>sum+area(floor),0),1)
          expect(candidate.total).toBeLessThanOrEqual(w*h*4+.1)
        }
      }
    }
  }, 120000)

  it('returns both valid concepts for the L-shaped regression', () => {
    const plot=makePlot(geographic([[0,0],[14.6667,0],[14.6667,12.5],[33,12.5],[33,25],[0,25]]))
    for(const type of ['house','collective'] as const) {
      const candidates=generateCandidates(plot,8,3.2,type,0)
      expect(candidates.map(c=>c.id)).toEqual(['garden','stepped'])
      for(const candidate of candidates) {
        expect(candidate.floors.every(g=>booleanValid(geometryFeature(g)))).toBe(true)
        const checks=evaluateCandidate(plot,candidate,8,3.2,0,setbacksForCandidate(plot,8,candidate,0))
        expect(checks.filter(c=>c.status==='FAIL')).toEqual([])
      }
    }
  }, 120000)

  it('matches hand-calculated rectangle area and a uniform inset', () => {
    const plot=makePlot(geographic(rectangle(20,30)))
    expect(area(plot.geometry)).toBeCloseTo(600, 1)
    const candidates=generateCandidates(plot,8,3.2,'house')
    expect(candidates.map(c=>c.id)).toEqual(['garden','stepped'])
    const garden=candidates[0]
    // The 448 m² inset is further limited to 70% of the 600 m² plot.
    expect(garden.footprint).toBeCloseTo(420, 0)
    expect(garden.total).toBeCloseTo(840, 0)
    expect(garden.height).toBeCloseTo(6.4)
  })

  it('checks 500 seeded valid and intentionally invalid inputs without vacuous success', () => {
    let seed=0x75a41
    const random=()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296 }
    const counts={ generated:0, valid:0, rejected:0, evaluated:0, zero:0, one:0, two:0, invalidCandidates:0, exceptions:0 }
    for(let i=0;i<500;i++) {
      counts.generated++
      if(i%5===0) {
        expect(()=>makePlot(geographic([[0,0],[20,20],[0,20],[20,0]])), `invalid seed index ${i}`).toThrow()
        counts.rejected++
        continue
      }
      const w=i%17===0?180:7+random()*65, h=i%17===0?180:17+random()*65
      const shapes=[rectangle(w,h), [[0,0],[w,0],[w*.7,h],[0,h]], [[0,0],[w,0],[w*.4,h]], [[0,0],[w,0],[w,h*.35],[w*.4,h*.35],[w*.4,h],[0,h]], [[0,0],[w,0],[w,h],[w*.7,h],[w*.7,h*.3],[w*.3,h*.3],[w*.3,h],[0,h]]]
      const angle=random()*Math.PI*2, cos=Math.cos(angle), sin=Math.sin(angle)
      const ring=shapes[Math.floor(i/5)%shapes.length].map(([x,y])=>[x*cos-y*sin,x*sin+y*cos])
      if(i%2===0)ring.reverse()
      try {
        const plot=makePlot(geographic(ring)); counts.valid++
        const road=[4,6,8,10,20,24,30][i%7], height=[2.8,3.2,4][i%3], frontage=i%ring.length
        const candidates=generateCandidates(plot,road,height,i%2?'house':'collective',frontage)
        counts.evaluated++
        if(candidates.length===0)counts.zero++
        else if(candidates.length===1)counts.one++
        else if(candidates.length===2)counts.two++
        expect(new Set(candidates.map(c=>c.id)).size).toBe(candidates.length)
        for(const candidate of candidates) {
          const checks=evaluateCandidate(plot,candidate,road,height,frontage,setbacksForCandidate(plot,road,candidate,frontage))
          const bad=checks.filter(c=>c.status==='FAIL')
          const valid=candidate.floors.length>0 && candidate.floors.every(g=>booleanValid(geometryFeature(g)) && area(g)>0) && bad.length===0
          if(!valid)counts.invalidCandidates++
          expect(valid, `scenario ${i}, ${candidate.id}, failed ${bad.map(c=>c.id).join(',')}`).toBe(true)
          const measured=candidate.floors.map(area)
          expect(measured.every(Number.isFinite)).toBe(true)
          expect(candidate.areas.length).toBe(measured.length)
          measured.forEach((a,j)=>expect(candidate.areas[j]).toBeCloseTo(a,1))
          expect(candidate.total).toBeCloseTo(measured.reduce((a,b)=>a+b,0),1)
          expect(candidate.height).toBeCloseTo(measured.length*height,6)
          expect(candidate.total/plotArea(plot)).toBeLessThanOrEqual(4+1e-7)
        }
      } catch(error) {
        counts.exceptions++
        throw new Error(`Scenario ${i}, seed ${seed}, ring ${JSON.stringify(ring)}: ${String(error)}`, {cause:error})
      }
    }
    console.log('Extended geometry scenario counts', counts)
    mkdirSync('qa/evidence/final', {recursive:true})
    writeFileSync('qa/evidence/final/extended-counts.json', JSON.stringify(counts,null,2))
    expect(counts).toMatchObject({generated:500,valid:400,rejected:100,evaluated:400,invalidCandidates:0,exceptions:0})
    expect(counts.two).toBeGreaterThan(0)
    expect(counts.zero+counts.one+counts.two).toBe(400)
  }, 180000)
})
