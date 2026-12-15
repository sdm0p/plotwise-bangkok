import { describe, expect, it } from 'vitest'
import { applyBoundarySetbacks, clipToRoadHeight, evaluateCandidate, generateCandidates, generateEnvelope, geometryFeature, inset, makePlot, maxFloorArea, openSpaceMinimum, plotArea, roadHeightLimit, setbacksForCandidate, toMetric, toWgs, y5RoadSetback } from './engine'
import { Y5 } from './regulations'

describe('PlotWise metric engine', () => {
  it('projects Bangkok coordinates into UTM 47N metres', () => {
    const [easting, northing] = toMetric([[[100.559096, 13.899848]]])[0][0]
    expect(easting).toBeGreaterThan(660000)
    expect(easting).toBeLessThan(680000)
    expect(northing).toBeGreaterThan(1530000)
    expect(northing).toBeLessThan(1550000)
  })

  it('calculates area for a rotated valid polygon and rejects self-crossing input', () => {
    const rotated = makePlot([[100.559,13.899],[100.55915,13.89908],[100.55907,13.8992],[100.55892,13.89912]])
    expect(plotArea(rotated)).toBeGreaterThan(100)
    expect(() => makePlot([[100.559,13.899],[100.55915,13.89915],[100.559,13.89915],[100.55915,13.899]])).toThrow(/crosses itself/i)
  })

  it('accepts triangles, reversed winding and repeated adjacent points after cleaning', () => {
    const triangle = makePlot([[100.559,13.899],[100.5592,13.899],[100.5591,13.8992]])
    const reversed = makePlot([[100.559,13.899],[100.559,13.8992],[100.5592,13.899],[100.559,13.899]])
    expect(plotArea(triangle)).toBeGreaterThan(100)
    expect(plotArea(reversed)).toBeGreaterThan(100)
  })

  it('insets a 20 by 30 metre rectangle by two metres on all sides', () => {
    const [cx,cy]=toMetric([[[100.559096,13.899848]]])[0][0]
    const plot=makePlot(toWgs([[[cx-10,cy-15],[cx+10,cy-15],[cx+10,cy+15],[cx-10,cy+15],[cx-10,cy-15]]])[0])
    const buildable=inset(plot,2)
    expect(buildable).not.toBeNull()
    expect(plotArea(geometryFeature(buildable!))).toBeCloseTo(416,0)
  })

  it('applies different setbacks on a 20 by 30 metre projected rectangle', () => {
    const [cx, cy] = toMetric([[[100.559096, 13.899848]]])[0][0]
    const points = [[cx-10,cy-15],[cx+10,cy-15],[cx+10,cy+15],[cx-10,cy+15],[cx-10,cy-15]]
    const plot = makePlot(toWgs([points])[0])
    const buildable = applyBoundarySetbacks(plot, [2,3,3,3])
    expect(buildable).not.toBeNull()
    expect(plotArea(geometryFeature(buildable!))).toBeCloseTo(350, 0)
  })

  it('uses Y.5 regulatory constants through the actual calculations', () => {
    expect(Y5.MAX_FAR).toBe(4)
    expect(Y5.MIN_OSR).toBe(.075)
    expect(Y5.MIN_PERMEABLE_RATIO).toBe(.5)
    expect(maxFloorArea(1000)).toBe(4000)
    expect(openSpaceMinimum(1000, 600, 3000).zoning).toBe(225)
    expect(openSpaceMinimum(1000, 600, 3000).governing).toBe(300)
  })

  it('calculates the taller-building road setback thresholds', () => {
    expect(y5RoadSetback(6, 10, 3)).toBe(3)
    expect(y5RoadSetback(8, 10, 3)).toBe(2)
    expect(y5RoadSetback(10, 10, 3)).toBe(1)
    expect(y5RoadSetback(16, 10, 3)).toBe(1.6)
    expect(y5RoadSetback(20, 10, 3)).toBe(2)
    expect(y5RoadSetback(24, 10, 3)).toBe(2)
    expect(roadHeightLimit(8, 2)).toBe(20)
    expect(roadHeightLimit(8, 5)).toBe(26)
    expect(roadHeightLimit(8, 10)).toBe(36)
    expect(y5RoadSetback(4, 6, 2)).toBe(1)
    expect(y5RoadSetback(6, 6, 2)).toBe(0)
  })

  it('clips upper floors to the selected frontage height plane', () => {
    const plot = makePlot([[100.55898,13.8997],[100.55922,13.8997],[100.55922,13.89998],[100.55898,13.89998]])
    const low = clipToRoadHeight(plot.geometry, plot, 4, 4, 0)
    const high = clipToRoadHeight(plot.geometry, plot, 4, 20, 0)
    expect(low).not.toBeNull()
    expect(high).not.toBeNull()
    expect(plotArea(geometryFeature(high!))).toBeLessThan(plotArea(geometryFeature(low!)))
  })

  it('changes the permitted floor plate with road width and selected frontage', () => {
    const [cx,cy]=toMetric([[[100.559096,13.899848]]])[0][0]
    const plot=makePlot(toWgs([[[cx-10,cy-15],[cx+10,cy-15],[cx+10,cy+15],[cx-10,cy+15],[cx-10,cy-15]]])[0])
    const narrowRoad=clipToRoadHeight(plot.geometry,plot,4,20,0)!
    const wideRoad=clipToRoadHeight(plot.geometry,plot,8,20,0)!
    const otherFront=clipToRoadHeight(plot.geometry,plot,4,20,1)!
    expect(plotArea(geometryFeature(wideRoad))).toBeGreaterThan(plotArea(geometryFeature(narrowRoad)))
    expect(plotArea(geometryFeature(otherFront))).not.toBeCloseTo(plotArea(geometryFeature(narrowRoad)),0)
  })

  it('keeps a concave L-shaped plot polygonal and rejects a plot consumed by setbacks', () => {
    const lShape = makePlot([[100.5589,13.8997],[100.5592,13.8997],[100.5592,13.89985],[100.55905,13.89985],[100.55905,13.9000],[100.5589,13.9000]])
    const lCandidates = generateCandidates(lShape, 8, 3.2, 'house')
    expect(lCandidates.length).toBe(2)
    expect(lCandidates.every(c=>c.floors.length>0)).toBe(true)
    const narrow = makePlot([[100.5590,13.8997],[100.55903,13.8997],[100.55903,13.8999],[100.5590,13.8999]])
    expect(generateCandidates(narrow, 8, 3.2, 'collective')).toEqual([])
  })

  it('creates two distinct actual floor-plate options within the land FAR cap', () => {
    const plot = makePlot([[100.55898,13.8997],[100.55922,13.8997],[100.55922,13.89998],[100.55898,13.89998]])
    const [garden, stepped] = generateCandidates(plot, 8, 3.2, 'collective')
    expect(garden.total).toBe(garden.areas.reduce((sum, a) => sum + a, 0))
    expect(stepped.total).toBe(stepped.areas.reduce((sum, a) => sum + a, 0))
    expect(garden.floors.length).not.toBe(stepped.floors.length)
    expect(garden.total / plotArea(plot)).toBeLessThanOrEqual(Y5.MAX_FAR)
  })

  it('independently checks floor totals, plot containment, FAR and edge clearances', () => {
    const plot = makePlot([[100.55898,13.8997],[100.55922,13.8997],[100.55922,13.89998],[100.55898,13.89998]])
    const candidate = generateCandidates(plot, 8, 3.2, 'collective', 0)[0]
    const setbacks = setbacksForCandidate(plot,8,candidate,0)
    const result = evaluateCandidate(plot, candidate, 8, 3.2, 0, setbacks)
    expect(result.find(check=>check.id==='floor-area-sum')?.status).toBe('PASS')
    expect(result.find(check=>check.id==='plot-containment')?.status).toBe('PASS')
    expect(result.find(check=>check.id==='far')?.status).toBe('PASS')
    expect(result.find(check=>check.id==='setbacks')?.status).toBe('PASS')
    expect(result.find(check=>check.id==='plot-containment')?.unit).toBe('m² outside parcel')
    const tampered = { ...candidate, total: candidate.total + 10 }
    expect(evaluateCandidate(plot, tampered, 8, 3.2, 0, setbacks).find(check=>check.id==='floor-area-sum')?.status).toBe('FAIL')
  })

  it('reports frontage setback failure separately from passing private-edge clearances',()=>{
    const [cx,cy]=toMetric([[[100.559096,13.899848]]])[0][0]
    const plot=makePlot(toWgs([[[cx-10,cy-15],[cx+10,cy-15],[cx+10,cy+15],[cx-10,cy+15],[cx-10,cy-15]]])[0])
    const geometry=applyBoundarySetbacks(plot,[0,3,3,3])!
    const area=plotArea(geometryFeature(geometry)),land=plotArea(plot)
    const candidate={id:'garden' as const,name:'separate-check',floors:[geometry,geometry,geometry],areas:[area,area,area],total:area*3,height:9.6,footprint:area,far:area*3/land,osr:0}
    const checks=evaluateCandidate(plot,candidate,8,3.2,0,[2,3,3,3])
    expect(checks.find(check=>check.id==='road-setback')?.status).toBe('FAIL')
    expect(checks.find(check=>check.id==='setbacks')?.status).toBe('PASS')
  })

  it('measures projected outside area without projecting it a second time', () => {
    const [cx,cy]=toMetric([[[100.559096,13.899848]]])[0][0]
    const plot=makePlot(toWgs([[[cx-10,cy-10],[cx+10,cy-10],[cx+10,cy+10],[cx-10,cy+10],[cx-10,cy-10]]])[0])
    const floor=toWgs([[[cx+9,cy-5],[cx+12,cy-5],[cx+12,cy+5],[cx+9,cy+5],[cx+9,cy-5]]])[0]
    const candidate={id:'garden' as const,name:'test',floors:[{type:'Polygon' as const,coordinates:[floor]}],areas:[30],total:30,height:3.2,footprint:30,far:30/plotArea(plot),osr:0}
    const check=evaluateCandidate(plot,candidate,8,3.2,0,[0,0,0,0]).find(c=>c.id==='plot-containment')!
    expect(check.actual).toBeCloseTo(20,0)
    expect(check.status).toBe('FAIL')
  })

  it('measures polygon holes and multipolygons directly in projected square metres',()=>{
    const [cx,cy]=toMetric([[[100.559096,13.899848]]])[0][0]
    const square=(half:number)=>[[cx-half,cy-half],[cx+half,cy-half],[cx+half,cy+half],[cx-half,cy+half],[cx-half,cy-half]]
    const holed={type:'Polygon' as const,coordinates:[toWgs([square(5)])[0],toWgs([square(2)])[0]]}
    const separated={type:'MultiPolygon' as const,coordinates:[[toWgs([square(5)])[0]],[[...toWgs([square(5).map(([x,y])=>[x+20,y])])[0]]]]}
    expect(plotArea(geometryFeature(holed))).toBeCloseTo(84,0)
    expect(plotArea(geometryFeature(separated))).toBeCloseTo(200,0)
  })

  it('rejects non-finite or out-of-range map coordinates before projection',()=>{
    expect(()=>toMetric([[[Number.NaN,13.9]]])).toThrow(/finite/i)
    expect(()=>toMetric([[[100.5,91]]])).toThrow(/WGS84/i)
  })

  it('uses the actual two-storey detached candidate for its road setback', () => {
    const plot=makePlot([[100.55902,13.8997],[100.55916,13.8997],[100.55916,13.9000],[100.55902,13.9000]])
    const candidate=generateCandidates(plot,8,3.2,'house',0).find(c=>c.id==='garden')!
    const setbacks=setbacksForCandidate(plot,8,candidate,0)
    const expected=y5RoadSetback(8,candidate.height,candidate.floors.length)
    expect(candidate.floors.length).toBe(2)
    expect(setbacks[0]).toBe(expected)
    expect(expected).toBe(0)
  })

  it('budgets candidate footprint so a 50 by 50 metre plot retains the local open-space minimum', () => {
    const [cx,cy]=toMetric([[[100.559096,13.899848]]])[0][0]
    const plot=makePlot(toWgs([[[cx-25,cy-25],[cx+25,cy-25],[cx+25,cy+25],[cx-25,cy+25],[cx-25,cy-25]]])[0])
    const candidates=generateCandidates(plot,8,3.2,'collective')
    expect(candidates.length).toBe(2)
    for(const candidate of candidates) {
      const open=plotArea(plot)-candidate.footprint
      const minimum=openSpaceMinimum(plotArea(plot),Math.max(...candidate.areas),candidate.total).governing
      expect(open).toBeGreaterThanOrEqual(minimum-.5)
      expect(candidate.floors.every(floor=>Boolean(floor))).toBe(true)
    }
  })

  it('avoids impractical stepped fragments on 13 by 33 and 7 by 30 metre sites',()=>{
    const [cx,cy]=toMetric([[[100.559096,13.899848]]])[0][0]
    const rectangle=(width:number,depth:number)=>makePlot(toWgs([[[cx-width/2,cy-depth/2],[cx+width/2,cy-depth/2],[cx+width/2,cy+depth/2],[cx-width/2,cy+depth/2],[cx-width/2,cy-depth/2]]])[0])
    const regular=generateCandidates(rectangle(13,33),8,3.2,'collective')
    const narrow=generateCandidates(rectangle(7,30),8,3.2,'collective')
    for(const candidate of [...regular,...narrow]){
      expect(candidate.areas.every(area=>area>=30)).toBe(true)
      expect(candidate.areas.every(Number.isFinite)).toBe(true)
      expect(candidate.total).toBeCloseTo(candidate.areas.reduce((sum,area)=>sum+area,0),5)
    }
    expect(regular.find(candidate=>candidate.id==='stepped')?.areas.at(-1)).toBeGreaterThanOrEqual(30)
    expect(narrow.every(candidate=>candidate.floors.length>0)).toBe(true)
  })

  it('generates candidate-independent 0.5 m envelope bands clipped progressively by the road plane',()=>{
    const plot=makePlot([[100.55902,13.8997],[100.55916,13.8997],[100.55916,13.9000],[100.55902,13.9000]])
    const slices=generateEnvelope(plot,8,3.2,'collective',0)
    const candidates=generateCandidates(plot,8,3.2,'collective',0)
    expect(slices.length).toBeGreaterThan(0)
    expect(slices.length).toBeLessThan(100)
    expect(slices.length).toBeGreaterThan(candidates.find(candidate=>candidate.id==='garden')!.floors.length)
    expect(slices[0].baseElevation).toBe(0)
    expect(slices[0].topElevation).toBe(.5)
    expect(slices.every(slice=>slice.topElevation-slice.baseElevation<=.5)).toBe(true)
    const areas=slices.map(slice=>plotArea(geometryFeature(slice.geometry)))
    expect(areas.at(-1)).toBeLessThan(areas[0])
    expect(areas.every((area,index)=>index===0||area<=areas[index-1]+.05)).toBe(true)
    expect(slices.at(-1)?.topElevation).toBe(22)
    const afterDesignGeneration=generateEnvelope(plot,8,3.2,'collective',0)
    expect(afterDesignGeneration).toEqual(slices)
    expect(slices.every(slice=>slice.geometry.type==='Polygon'||slice.geometry.type==='MultiPolygon')).toBe(true)
  })

  it('returns no candidate geometry for invalid numeric design inputs',()=>{
    const plot=makePlot([[100.55902,13.8997],[100.55916,13.8997],[100.55916,13.9000],[100.55902,13.9000]])
    expect(generateCandidates(plot,8,0,'collective')).toEqual([])
    expect(generateCandidates(plot,Number.NaN,3.2,'collective')).toEqual([])
    expect(generateEnvelope(plot,8,0,'collective')).toEqual([])
  })
})
