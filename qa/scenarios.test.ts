import { it, expect } from 'vitest'
import * as e from '../src/engine'
import { demoCenter, demoPlot } from '../src/site'
import { mkdir, writeFile } from 'node:fs/promises'

it('records calculated demonstration scenarios', async () => {
  const center = e.toMetric([[demoCenter]])[0][0]
  const ring = points => e.makePlot(e.toWgs([points.map(([x,y]) => [center[0]+x,center[1]+y])])[0])
  const rect = (w,h) => ring([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]])
  const preset = shape => demoPlot(22,25,shape==='L'?'l':'trapezoid')
  const initial = demoPlot(13,33)
  const cases=[
    ['Default collective',initial,'collective',0],['Default detached',initial,'house',0],
    ['L collective',preset('L'),'collective',0],['L detached',preset('L'),'house',0],
    ['Trapezoid',preset('T'),'collective',0],
    ['Custom concave',ring([[0,0],[30,0],[30,20],[20,20],[20,8],[0,8]]),'collective',0],
    ['Narrow 8x17',rect(8,17),'collective',0],['Large 180x180',rect(180,180),'collective',0],
    ['Infeasible 5x10',rect(5,10),'collective',0],
  ]
  const results=cases.map(([name,plot,type,edge])=>{
    const area=e.plotArea(plot)
    const started=performance.now()
    const candidates=e.generateCandidates(plot,8,3.2,type,edge).map(c=>{
      const checks=e.evaluateCandidate(plot,c,8,3.2,edge,e.setbacksForCandidate(plot,8,c,edge))
      return {id:c.id,footprint:c.footprint,floors:c.floors.length,total:c.total,height:c.height,far:c.far,uncovered:area-c.footprint,
        checks:checks.map(({id,status,actual,required,unit})=>({id,status,actual,required,unit}))}
    })
    return {name,type,area,calculationMs:performance.now()-started,candidates,frontageIssue:e.frontageIssue(plot,edge)}
  })
  expect(results[0].candidates.length).toBe(2)
  expect(results[1].candidates.length).toBe(2)
  expect(results[2].candidates.length).toBe(2)
  expect(results[7].candidates.length).toBe(2)
  expect(results[8].candidates.length).toBe(0)
  await mkdir('qa/evidence/final',{recursive:true})
  await writeFile('qa/evidence/final/scenarios.json',JSON.stringify(results,null,2))
  console.log(JSON.stringify(results.map(r=>({name:r.name,area:+r.area.toFixed(2),candidates:r.candidates.map(c=>({id:c.id,floors:c.floors,total:+c.total.toFixed(2)}))})),null,2))
}, 60000)
