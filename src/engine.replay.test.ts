import { it, expect } from 'vitest'
import { writeFileSync } from 'node:fs'
import { frontageIssue, generateCandidates, makePlot, plotArea, toMetric, toWgs, applyBoundarySetbacks, setbacksForCandidate, geometryFeature, clipToRoadHeight } from './engine'
const origin=toMetric([[[100.559096,13.899848]]])[0][0]
const geographic=(points:number[][])=>toWgs([[...points.map(([x,y])=>[origin[0]+x,origin[1]+y]),[origin[0]+points[0][0],origin[1]+points[0][1]]]])[0]
const rectangle=(w:number,h:number)=>[[0,0],[w,0],[w,h],[0,h]]
it('replays deterministic feasibility outcomes',()=>{
    let seed=0x75a41
    const random=()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296 }
    const records: object[] = []
    const counts={generated:0,valid:0,rejected:0,exceptions:0}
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
        const type=i%2?'house':'collective'
        const candidates=generateCandidates(plot,road,height,type,frontage)
        if(candidates.length<2){
          const issue=frontageIssue(plot,frontage)
          const baseChecks=[1,2,3,4,5,6,7].filter(n=>n*height<=22).map(n=>{
            const setbacks=setbacksForCandidate(plot,road,{height:n*height,floors:Array(n).fill(plot.geometry)},frontage)
            const base=applyBoundarySetbacks(plot,setbacks)
            const first=base&&clipToRoadHeight(base,plot,road,height,frontage)
            const upper=applyBoundarySetbacks(plot,setbacks.map(x=>x+.6))
            const second=upper&&clipToRoadHeight(upper,plot,road,2*height,frontage)
            return {floors:n, setbacks, hasBase:!!base, baseArea:base?plotArea(geometryFeature(base)):0, firstArea:first?plotArea(geometryFeature(first)):0, secondSteppedArea:second?plotArea(geometryFeature(second)):0}
          })
          const reason=issue?'unsupported-frontage'
            :baseChecks.every(x=>x.firstArea<30)?'first-plate-below-30m2'
            :candidates.some(c=>c.id==='garden')&&baseChecks.filter(x=>x.floors>=2).every(x=>x.secondSteppedArea<30)?'stepped-plate-below-30m2'
            :'search-no-accepted-candidate'
          if(i===319){
            expect(reason).toBe('first-plate-below-30m2')
            expect(Math.max(...baseChecks.map(x=>x.firstArea))).toBeLessThan(20)
          }
          if([161,172,188,199,248,496].includes(i)){
            expect(candidates.map(c=>c.id)).toEqual(['garden'])
            expect(reason).toBe('stepped-plate-below-30m2')
            expect(Math.max(...baseChecks.filter(x=>x.floors>=2).map(x=>x.secondSteppedArea))).toBeLessThan(30)
          }
          records.push({index:i,seed,ring,road,height,frontage,type,area:plotArea(plot),count:candidates.length,ids:candidates.map(c=>c.id),reason,issue,baseChecks})
        }
      }catch(error){counts.exceptions++;throw error}
    }
    writeFileSync('qa/evidence/final/geometry-replay.json',JSON.stringify({counts,records},null,2))
},180000)

