import buffer from '@turf/buffer'
import booleanValid from '@turf/boolean-valid'
import booleanPointInPolygon from '@turf/boolean-point-in-polygon'
import kinks from '@turf/kinks'
import { featureCollection, polygon } from '@turf/helpers'
import proj4 from 'proj4'
import { difference, intersection, union, type MultiPolygon as ClipMultiPolygon, type Polygon as ClipPolygon } from 'polygon-clipping'
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson'
import { Y5 } from './regulations'

export type Plot = Feature<Polygon>
export type Geometry = Polygon | MultiPolygon
export type Candidate = { id: 'garden' | 'stepped'; name: string; buildingType?: 'house'|'collective'; floors: Geometry[]; areas: number[]; total: number; height: number; footprint: number; far: number; osr: number }
export type EnvelopeSlice = { geometry: Geometry; baseElevation: number; topElevation: number }
export type Check = { id: string; actual: number | string; required: number | string; unit: string; status: 'PASS'|'FAIL'|'REQUIRES REVIEW'; explanation: string }

const wgs84 = '+proj=longlat +datum=WGS84 +no_defs'
const utm47 = '+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs'
const clipOrigin: Position = [668000, 1537000]

export function toMetric(coords: Position[][]): Position[][] {
  return coords.map(ring => ring.map(point => {
    const [lng, lat] = point
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || lng < -180 || lng > 180 || lat < -90 || lat > 90) throw new Error('Expected finite WGS84 longitude and latitude coordinates.')
    const projected = proj4(wgs84, utm47, [lng, lat])
    if (!projected.every(Number.isFinite)) throw new Error('Coordinate could not be projected into UTM Zone 47N.')
    return projected
  }))
}
export function toWgs(coords: Position[][]): Position[][] {
  return coords.map(ring => ring.map(point => {
    const [x, y] = point
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Expected finite EPSG:32647 metric coordinates.')
    const geographic = proj4(utm47, wgs84, [x, y])
    if (!geographic.every(Number.isFinite)) throw new Error('Metric coordinate could not be transformed to WGS84.')
    return geographic
  }))
}
export const maxFloorArea = (landArea: number) => landArea * Y5.MAX_FAR
function ringArea(ring: Position[]): number {
  return Math.abs(ring.reduce((sum, p, i) => { const next = ring[(i + 1) % ring.length]; return sum + p[0] * next[1] - next[0] * p[1] }, 0) / 2)
}
function projectedArea(polygons: ClipMultiPolygon): number {
  return polygons.reduce((sum, rings) => sum + Math.max(0, Math.abs(ringArea(rings[0])) - rings.slice(1).reduce((holes, ring) => holes + Math.abs(ringArea(ring)), 0)), 0)
}
function metricArea(g: Geometry): number { return projectedArea(metricPolygons(g)) }
function isValidGeometry(g: Geometry): boolean {
  try {
    const feature = geometryFeature(g)
    if (!booleanValid(feature) || kinks(feature).features.length || metricArea(g) <= 0) return false
    const polygons = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    for (const rings of polygons) {
      const exterior = polygon([rings[0]])
      for (let i=1; i<rings.length; i++) {
        if (!rings[i].every(point => booleanPointInPolygon(point, exterior, { ignoreBoundary: true }))) return false
        for (let j=1; j<i; j++) {
          if (booleanPointInPolygon(rings[i][0], polygon([rings[j]])) || booleanPointInPolygon(rings[j][0], polygon([rings[i]]))) return false
        }
      }
    }
    return true
  } catch { return false }
}
export function closeRing(points: Position[]): Position[] {
  const clean = points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1])
  if (clean.length > 2 && (clean[0][0] !== clean.at(-1)?.[0] || clean[0][1] !== clean.at(-1)?.[1])) clean.push(clean[0])
  return clean
}
export function makePlot(points: Position[]): Plot {
  const ring = closeRing(points)
  if (ring.length < 4) throw new Error('Add at least three distinct plot corners.')
  const result = polygon([ring])
  if (!booleanValid(result) || kinks(result).features.length) throw new Error('This boundary crosses itself. Move the corners until the outline is a simple polygon.')
  if (metricArea(result.geometry) < 25) throw new Error('Plot must be at least 25 m² to model.')
  return result
}
export function plotArea(plot: Feature<Geometry>) { return metricArea(plot.geometry) }
export function inset(plot: Plot, metres: number): Geometry | null {
  if (metres <= 0) return plot.geometry
  const result = buffer(plot, -metres, { units: 'meters', steps: 8 })
  if (!result) return null
  if (result.geometry.type !== 'Polygon' && result.geometry.type !== 'MultiPolygon') return null
  return metricArea(result.geometry) < 1 ? null : result.geometry
}
function insetToArea(plot:Plot,setbacks:number[],maximumArea:number):{geometry:Geometry;setbacks:number[]}|null{
  const base=applyBoundarySetbacks(plot,setbacks)
  if(!base)return null
  if(metricArea(base)<=maximumArea)return{geometry:base,setbacks}
  const metric=toMetric(plot.geometry.coordinates)[0],xs=metric.map(p=>p[0]),ys=metric.map(p=>p[1])
  // No point in the parcel can be farther from a boundary vertex than
  // the bounding-box diagonal. This upper bound also works for large plots.
  const maxDistance=Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))
  let lo=0,hi=maxDistance,best:{geometry:Geometry;setbacks:number[]}|null=null
  for(let i=0;i<20;i++){
    const extra=(lo+hi)/2,next=setbacks.map(value=>value+extra),candidate=applyBoundarySetbacks(plot,next)
    const area=candidate?metricArea(candidate):0
    if(candidate&&area<=maximumArea&&area>=30){best={geometry:candidate,setbacks:next};hi=extra}
    else if(candidate&&area>maximumArea)lo=extra
    else hi=extra
  }
  return best
}
export function geometryFeature(g: Geometry): Feature<Geometry> { return { type: 'Feature', properties: {}, geometry: g } }
export function emptyCollection(): FeatureCollection { return featureCollection([]) }

function metricPolygons(g: Geometry): ClipMultiPolygon {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  return polys.map(rings => toMetric(rings).map(ring => ring.map(([x,y]) => [x-clipOrigin[0],y-clipOrigin[1]])) as unknown as ClipPolygon)
}
function clipRingsToWgs(rings: Position[][]): Position[][] {
  return toWgs(rings.map(ring => ring.map(([x,y]) => [x+clipOrigin[0],y+clipOrigin[1]])))
}

// Clipping can produce vertices closer than the precision of a WGS84 round trip.
// Clean in metres before converting, retaining each polygon and its holes.
function clippedGeometry(polygons: ClipMultiPolygon): Geometry | null {
  const coords: Position[][][] = []
  for (const polygon of polygons) {
    const rings: Position[][] = []
    for (const ring of polygon) {
      const clean: Position[] = []
      for (const p of ring) {
        const last=clean.at(-1)
        if(!last||Math.hypot(p[0]-last[0],p[1]-last[1])>1e-6)clean.push(p)
      }
      if(clean.length>1&&Math.hypot(clean[0][0]-clean.at(-1)![0],clean[0][1]-clean.at(-1)![1])<=1e-6)clean.pop()
      if(clean.length<3||ringArea(clean)<1e-8){if(!rings.length)break;continue}
      clean.push(clean[0])
      rings.push(clean)
    }
    if(rings.length)coords.push(clipRingsToWgs(rings))
  }
  if(!coords.length)return null
  const g:Geometry=coords.length===1?{type:'Polygon',coordinates:coords[0]}:{type:'MultiPolygon',coordinates:coords}
  return isValidGeometry(g)?g:null
}

function distanceToSegment(p: Position, a: Position, b: Position): number {
  const dx=b[0]-a[0],dy=b[1]-a[1],length2=dx*dx+dy*dy
  if(length2===0)return Math.hypot(p[0]-a[0],p[1]-a[1])
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length2))
  return Math.hypot(p[0]-(a[0]+t*dx),p[1]-(a[1]+t*dy))
}
function segmentsIntersect(a:Position,b:Position,c:Position,d:Position):boolean {
  const cross=(p:Position,q:Position,r:Position)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])
  const on=(p:Position,q:Position,r:Position)=>Math.abs(cross(p,q,r))<1e-9&&r[0]>=Math.min(p[0],q[0])-1e-9&&r[0]<=Math.max(p[0],q[0])+1e-9&&r[1]>=Math.min(p[1],q[1])-1e-9&&r[1]<=Math.max(p[1],q[1])+1e-9
  const abC=cross(a,b,c),abD=cross(a,b,d),cdA=cross(c,d,a),cdB=cross(c,d,b)
  return abC*abD<0&&cdA*cdB<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)
}
function segmentDistance(a:Position,b:Position,c:Position,d:Position):number {
  if(segmentsIntersect(a,b,c,d))return 0
  return Math.min(distanceToSegment(a,c,d),distanceToSegment(b,c,d),distanceToSegment(c,a,b),distanceToSegment(d,a,b))
}

/** The straight road model requires a supporting edge of the parcel.
 * Re-entrant edges can place the assumed road on top of the parcel.
 */
export function frontageIssue(plot:Plot,frontageIndex:number):string|null{
  const points=toMetric(plot.geometry.coordinates)[0].slice(0,-1)
  if(!Number.isInteger(frontageIndex)||frontageIndex<0||frontageIndex>=points.length)return 'Select an existing plot edge as the frontage.'
  const a=points[frontageIndex],b=points[(frontageIndex+1)%points.length]
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)
  if(length<.01)return 'The selected frontage is too short to model.'
  const signed=points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+(p[0]-a[0])*(q[1]-a[1])-(q[0]-a[0])*(p[1]-a[1])},0)
  const sign=signed>=0?1:-1
  if(points.some(p=>sign*(dx*(p[1]-a[1])-dy*(p[0]-a[0]))/length<-.05))
    return 'This edge is re-entrant: the assumed straight road would cross the parcel. Select an outer edge or use a surveyed road model.'
  return null
}
function minClearanceToEdge(floors:Geometry[],a:Position,b:Position):number {
  const edgeA:Position=[a[0]-clipOrigin[0],a[1]-clipOrigin[1]],edgeB:Position=[b[0]-clipOrigin[0],b[1]-clipOrigin[1]]
  let minimum=Infinity
  for(const floor of floors)for(const polygon of metricPolygons(floor))for(const ring of polygon)for(let i=0;i<ring.length-1;i++)minimum=Math.min(minimum,segmentDistance(ring[i],ring[i+1],edgeA,edgeB))
  return minimum
}
function coveredArea(floors:Geometry[]):number {
  let covered:ClipMultiPolygon=[]
  for(const floor of floors){const next=metricPolygons(floor);covered=covered.length?union(covered,next):next}
  return projectedArea(covered)
}

function segmentCapsule(a: Position, b: Position, radius: number, steps = 12): ClipPolygon {
  const dx = b[0] - a[0], dy = b[1] - a[1], angle = Math.atan2(dy, dx)
  const ring: Position[] = []
  for (let i = 0; i <= steps; i++) { const t = angle + Math.PI / 2 + Math.PI * i / steps; ring.push([a[0] + radius * Math.cos(t), a[1] + radius * Math.sin(t)]) }
  for (let i = 0; i <= steps; i++) { const t = angle - Math.PI / 2 + Math.PI * i / steps; ring.push([b[0] + radius * Math.cos(t), b[1] + radius * Math.sin(t)]) }
  ring.push(ring[0])
  return [ring] as unknown as ClipPolygon
}

export function applyBoundarySetbacks(plot: Plot, setbacks: number[]): Geometry | null {
  const ring = toMetric(plot.geometry.coordinates)[0]
  const open = ring.slice(0, -1)
  if (setbacks.length !== open.length) throw new Error('Provide one setback for every plot boundary.')
  const strips = open.flatMap((a, i) => setbacks[i] > 0 ? [segmentCapsule(a, open[(i + 1) % open.length], setbacks[i]).map(ring=>ring.map(([x,y])=>[x-clipOrigin[0],y-clipOrigin[1]])) as ClipPolygon] : [])
  if (!strips.length) return plot.geometry
  let result = metricPolygons(plot.geometry)
  try { for (const strip of strips) { result = difference(result, [strip]); if (!result.length) return null } } catch { return null }
  if (!result.length) return null
  return clippedGeometry(result)
}

export function setbackRestriction(plot: Plot, setbacks: number[]): Geometry | null {
  const buildable = applyBoundarySetbacks(plot, setbacks)
  if (!buildable) return plot.geometry
  const restricted = difference(metricPolygons(plot.geometry), metricPolygons(buildable))
  if (!restricted.length) return null
  const coords = restricted.map(poly => clipRingsToWgs(poly as unknown as Position[][]))
  return coords.length === 1 ? { type: 'Polygon', coordinates: coords[0] } : { type: 'MultiPolygon', coordinates: coords }
}

export function uncoveredGeometry(plot: Plot, candidate: Candidate | null): Geometry | null {
  if (!candidate?.floors[0]) return null
  const uncovered = difference(metricPolygons(plot.geometry), metricPolygons(candidate.floors[0]))
  if (!uncovered.length) return null
  const coords = uncovered.map(poly => clipRingsToWgs(poly as unknown as Position[][]))
  return coords.length === 1 ? { type: 'Polygon', coordinates: coords[0] } : { type: 'MultiPolygon', coordinates: coords }
}

export function clipToRoadHeight(g: Geometry, plot: Plot, roadWidth: number, floorElevation: number, frontageIndex: number): Geometry | null {
  if(frontageIssue(plot,frontageIndex))return null
  const plotRing = toMetric(plot.geometry.coordinates)[0]
  const open = plotRing.slice(0,-1)
  const edge = Math.max(0, Math.min(frontageIndex, open.length-1))
  const a = open[edge], b = open[(edge+1)%open.length]
  const dx=b[0]-a[0], dy=b[1]-a[1], length=Math.hypot(dx,dy)
  if (length < .01) return null
  const signedArea = open.reduce((sum,p,i)=>sum+p[0]*open[(i+1)%open.length][1]-open[(i+1)%open.length][0]*p[1],0)/2
  const sign = signedArea >= 0 ? 1 : -1
  const tx=dx/length, ty=dy/length, nx=-ty*sign, ny=tx*sign
  const cut = floorElevation/2-roadWidth
  if (cut <= 0) return g
  const span=10000
  const at=(along:number,inward:number):number[]=>[a[0]+tx*along+nx*inward,a[1]+ty*along+ny*inward]
  const mask = [[at(-span,cut),at(length+span,cut),at(length+span,span),at(-span,span),at(-span,cut)].map(([x,y])=>[x-clipOrigin[0],y-clipOrigin[1]])] as unknown as ClipPolygon
  const clipped = intersection(metricPolygons(g), mask)
  if (!clipped.length) return null
  return clippedGeometry(clipped)
}

function floorPolygons(base: Geometry, plot: Plot, baseSetbacks:number[], count: number, step: number, roadWidth: number, storeyHeight: number, frontageIndex: number, minimumPlateArea=30): Geometry[] {
  const floors: Geometry[] = []
  for (let i = 0; i < count; i++) {
    const extra=i*step
    const plate=extra?applyBoundarySetbacks(plot,baseSetbacks.map(value=>value+extra)):base
    if (!plate) break
    const clipped = clipToRoadHeight(plate, plot, roadWidth, (i+1)*storeyHeight, frontageIndex)
    if (!clipped) break
    if (metricArea(clipped) < minimumPlateArea) break // Heuristic minimum useful design plate; not a legal minimum.
    // A concept represents one building. Retain the largest connected plate
    // when an inset separates the site into multiple components.
    const connectedPlate = clipped.type === 'MultiPolygon'
      ? clipped.coordinates.map(coordinates => ({ type: 'Polygon' as const, coordinates })).sort((a,b) => metricArea(b)-metricArea(a))[0]
      : clipped
    if (!connectedPlate || metricArea(connectedPlate) < minimumPlateArea) break
    floors.push(connectedPlate)
  }
  return floors
}
export function generateCandidates(plot: Plot, roadWidth: number, storeyHeight: number, type: 'house' | 'collective', frontageIndex=0): Candidate[] {
  if(!Number.isFinite(roadWidth)||roadWidth<=0||!Number.isFinite(storeyHeight)||storeyHeight<=0)return []
  if(frontageIssue(plot,frontageIndex))return []
  const land = plotArea(plot)
  const fittedCache=new Map<string,ReturnType<typeof insetToArea>>()
  const make = (id: Candidate['id'], name: string, target: number, stepped: boolean): Candidate | null => {
    // Each trial uses the setbacks for its declared height. If clipping removes
    // a floor, discard the trial and regenerate at the lower height.
    const maxFloors=Math.min(target,Math.floor(22/storeyHeight))
    let best:Candidate|null=null
    for(let count=maxFloors;count>=(stepped?2:1);count--){
      const height=count*storeyHeight
      const setbacks=setbacksForHeight(plot,roadWidth,height,count,frontageIndex)
      // No exception evidence is supplied, so keep collective concepts below
      // the Y.5 threshold while retaining the review for externally supplied designs.
      const useLimit=type==='collective' ? (Y5.COLLECTIVE_THRESHOLD-.01)/count : Infinity
      const maximumArea=Math.min(land*.7,maxFloorArea(land)/count,useLimit)
      const fitKey=JSON.stringify([setbacks,maximumArea])
      if(!fittedCache.has(fitKey))fittedCache.set(fitKey,insetToArea(plot,setbacks,maximumArea))
      const fitted=fittedCache.get(fitKey)
      if(!fitted)continue
      // Explore a small set of real terrace depths. Select the greatest
      // measured floor area that retains a usable plate and passes checks.
      for(const step of stepped?[.6,.8,1.1]:[0]){
        const floors=floorPolygons(fitted.geometry,plot,fitted.setbacks,count,step,roadWidth,storeyHeight,frontageIndex)
        if(floors.length!==count)continue
        const areas=floors.map(metricArea),total=areas.reduce((a,b)=>a+b,0),footprint=areas[0]
        if(!Number.isFinite(total)||!Number.isFinite(footprint)||total<=0)continue
        if(best&&total<=best.total)break
        const candidate:Candidate={id,name,buildingType:type,floors,areas,total,height,footprint,far:total/land,osr:((land-footprint)/total)*100}
        const checks=evaluateCandidate(plot,candidate,roadWidth,storeyHeight,frontageIndex,setbacks)
        if(!checks.some(check=>check.status==='FAIL')){
          best=candidate
          // At this count, deeper terraces only reduce each upper plate.
          break
        }
      }
      if(!stepped&&best)return best
    }
    return best
  }
  const ideal = type === 'house' ? 2 : 5
  return [make('garden', 'Garden Residence', Math.min(3, ideal), false), make('stepped', 'Stepped Residence', Math.min(7, ideal + 2), true)].filter((candidate):candidate is Candidate=>candidate!==null)
}

export function boundarySetbackDistances(plot: Plot, roadWidth: number, storeyHeight: number, type: 'house'|'collective', frontageIndex: number): number[] {
  const frontage = y5RoadSetback(roadWidth, idealHeight(storeyHeight, type), type === 'house' ? 2 : 3)
  const privateClearance = idealHeight(storeyHeight, type) > 9 ? 3 : 2
  const edges = plot.geometry.coordinates[0].length - 1
  return Array.from({ length: edges }, (_, i) => i === frontageIndex ? frontage : privateClearance)
}

export function setbacksForCandidate(plot: Plot, roadWidth: number, candidate: Pick<Candidate,'height'|'floors'>, frontageIndex: number): number[] {
  return setbacksForHeight(plot,roadWidth,candidate.height,candidate.floors.length,frontageIndex)
}

function setbacksForHeight(plot:Plot,roadWidth:number,height:number,floors:number,frontageIndex:number):number[]{
  const edgeCount=plot.geometry.coordinates[0].length-1,frontage=Math.max(0,Math.min(frontageIndex,edgeCount-1))
  const road=y5RoadSetback(roadWidth,height,floors),privateClearance=floors>=3||height>9?3:2
  return Array.from({length:edgeCount},(_,i)=>i===frontage?road:privateClearance)
}

/** Geometric envelope as WGS84 horizontal floor bands; FAR and open-space budgets are evaluated separately. */
export function generateEnvelope(plot:Plot,roadWidth:number,storeyHeight:number,type:'house'|'collective',frontageIndex=0,scenario?:Pick<Candidate,'height'|'floors'>):EnvelopeSlice[]{
  if(!Number.isFinite(roadWidth)||roadWidth<=0||!Number.isFinite(storeyHeight)||storeyHeight<=0)return []
  if(frontageIssue(plot,frontageIndex))return []
  // Without a selected design, show the opportunity envelope for the
  // supported type's maximum scenario. A selected design uses its own line.
  const storeys=scenario?scenario.floors.length:type==='house'?Math.min(4,Math.floor(22/storeyHeight)):Math.ceil(22/storeyHeight)
  const maxHeight=scenario?scenario.height:type==='house'?storeys*storeyHeight:22,bandHeight=.5
  if(!Number.isFinite(maxHeight)||maxHeight<=0||maxHeight>22)return []
  const setbacks=setbacksForHeight(plot,roadWidth,maxHeight,storeys,frontageIndex)
  const buildable=applyBoundarySetbacks(plot,setbacks)
  if(!buildable)return []
  const slices:EnvelopeSlice[]=[]
  for(let base=0;base<maxHeight-1e-8;base+=bandHeight){
    const top=Math.min(maxHeight,base+bandHeight),geometry=clipToRoadHeight(buildable,plot,roadWidth,top,frontageIndex)
    if(geometry&&metricArea(geometry)>.01)slices.push({geometry,baseElevation:base,topElevation:top})
  }
  return slices
}

function idealHeight(storeyHeight: number, type: 'house'|'collective') {
  return (type === 'house' ? 2 : 3) * storeyHeight
}

export function y5RoadSetback(roadWidth: number, height: number, storeys: number): number {
  if (storeys <= 2 && height <= 8) return roadWidth < 6 ? Math.max(0, 3 - roadWidth / 2) : 0
  if (roadWidth < 10) return Math.max(0, 6 - roadWidth / 2)
  if (roadWidth <= 20) return roadWidth * 0.1
  return 2
}

export function roadHeightLimit(roadWidth: number, distanceInsideNearBoundary: number): number {
  return 2 * (roadWidth + distanceInsideNearBoundary)
}

export function openSpaceMinimum(land: number, largestFloor: number, totalFloors: number) {
  const local = land * .3
  const national = largestFloor * .3
  const zoning = totalFloors * Y5.MIN_OSR
  const governing=Math.max(local,national,zoning)
  // Planning proxy only. The qualifying area and actual planted portion
  // require a site layout and legal classification.
  return { local, national, zoning, governing, permeable: governing * Y5.MIN_PERMEABLE_RATIO }
}

export function evaluateCandidate(plot: Plot, candidate: Candidate, roadWidth: number, storeyHeight: number, frontageIndex: number, setbacks: number[]): Check[] {
  const land = plotArea(plot)
  const hasFloors=candidate.floors.length>0
  // Invalid rings must never reach clipping or area calculations.
  let validGeometry=false
  try {
    validGeometry=hasFloors && candidate.floors.every(floor => isValidGeometry(floor))
  } catch { validGeometry=false }
  if (!validGeometry) return [{ id: 'geometry-validity', actual: 'invalid', required: 'valid positive-area floors', unit: 'geometry', status: 'FAIL', explanation: 'Floor geometry is invalid or empty. Other checks cannot be calculated safely.' }]
  const measuredAreas = candidate.floors.map(metricArea)
  const sum = measuredAreas.reduce((a, b) => a + b, 0)
  const outsideArea = (subject: Geometry, mask: Geometry) => projectedArea(difference(metricPolygons(subject), metricPolygons(mask)))
  const requiredSetbacks = setbacksForCandidate(plot, roadWidth, candidate, frontageIndex)
  const requirementsMatch = setbacks.length === requiredSetbacks.length && requiredSetbacks.every((value, i) => Math.abs(value - setbacks[i]) < 1e-8)
  const buildable = applyBoundarySetbacks(plot, requiredSetbacks)
  const parcelOutside = candidate.floors.reduce((worst,floor)=>Math.max(worst,outsideArea(floor,plot.geometry)),0)
  const contained = hasFloors && !!buildable && parcelOutside < .05
  const valid = validGeometry
  const plotRing=toMetric(plot.geometry.coordinates)[0], boundary=plotRing.slice(0,-1)
  const perEdge=boundary.map((a,i)=>({actual:hasFloors?minClearanceToEdge(candidate.floors,a,boundary[(i+1)%boundary.length]):0,required:requiredSetbacks[i]??0}))
  const frontage=Math.max(0,Math.min(frontageIndex,perEdge.length-1)),roadEdge=perEdge[frontage]
  const sideEdges=perEdge.map((edge,index)=>({...edge,index})).filter(edge=>edge.index!==frontage)
  const setbackFail=!hasFloors||sideEdges.some(edge=>edge.actual+0.05<edge.required)
  const setbackSummary=sideEdges.map(edge=>`edge ${edge.index+1}: ${edge.actual.toFixed(1)} m / ${edge.required.toFixed(1)} m`).join('; ')
  const heightExcess = candidate.floors.reduce((worst, floor, i) => {
    const allowed = clipToRoadHeight(floor, plot, roadWidth, (i + 1) * storeyHeight, frontageIndex)
    return Math.max(worst, allowed ? outsideArea(floor, allowed) : metricArea(floor))
  }, 0)
  // A separate linear-plane test at every vertex proves the whole straight
  // polygon lies below the plane, independently of the clipping operation.
  const frontageValid=!frontageIssue(plot,frontageIndex)
  const a=boundary[frontage],b=boundary[(frontage+1)%boundary.length]
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)
  const signed=boundary.reduce((sum,p,i)=>{const q=boundary[(i+1)%boundary.length];return sum+(p[0]-a[0])*(q[1]-a[1])-(q[0]-a[0])*(p[1]-a[1])},0)
  const direction=signed>=0?1:-1
  const maxHeightViolation=candidate.floors.reduce((worst,floor,i)=>{
    const polys=floor.type==='Polygon'?[floor.coordinates]:floor.coordinates
    for(const rings of polys)for(const ring of toMetric(rings))for(const p of ring){
      const inward=direction*(dx*(p[1]-a[1])-dy*(p[0]-a[0]))/length
      worst=Math.max(worst,(i+1)*storeyHeight-roadHeightLimit(roadWidth,inward))
    }
    return worst
  },0)
  const floorOutside=candidate.floors.slice(1).reduce((worst,floor,i)=>Math.max(worst,outsideArea(floor,candidate.floors[i])),0)
  const areaMismatch=candidate.areas.length!==measuredAreas.length?Infinity:Math.max(0,...measuredAreas.map((area,i)=>Math.abs(area-candidate.areas[i])))
  const open = Math.max(0, land - coveredArea(candidate.floors))
  const openMinimum = openSpaceMinimum(land, Math.max(0, ...measuredAreas), sum)
  const metricsMatch = Number.isFinite(candidate.footprint) && Number.isFinite(candidate.far) && Number.isFinite(candidate.osr)
    && Math.abs(candidate.footprint - measuredAreas[0]) < .05
    && Math.abs(candidate.far - sum / land) < 1e-6
    && Math.abs(candidate.osr - open / Math.max(sum, 1) * 100) < 1e-5
  return [
    { id: 'geometry-validity', actual: valid ? 'valid' : 'invalid', required: 'valid', unit: 'geometry', status: valid ? 'PASS' : 'FAIL', explanation: 'Each generated floor polygon must be valid.' },
    { id: 'connected-floor-plates', actual: candidate.floors.every(f => f.type === 'Polygon') ? 'connected' : 'disconnected', required: 'one connected plate per floor', unit: 'geometry', status: candidate.floors.every(f => f.type === 'Polygon') ? 'PASS' : 'FAIL', explanation: 'Each concept represents one building. Separate buildings require spacing and access analysis.' },
    { id:'metric-reconciliation', actual:metricsMatch?'consistent':'inconsistent', required:'footprint, FAR and OSR match measured geometry', unit:'metrics', status:metricsMatch?'PASS':'FAIL', explanation:'Reported metrics are checked against measured floor plates and their projected union.' },
    { id: 'setback-requirements', actual: requirementsMatch ? 'consistent' : 'inconsistent', required: 'requirements derived from actual height and floor count', unit: 'setbacks', status: requirementsMatch ? 'PASS' : 'FAIL', explanation: 'The validator derives required setbacks independently from the actual scenario.' },
    { id: 'plot-containment', actual: parcelOutside, required: 0, unit: 'm² outside parcel', status: contained ? 'PASS' : 'FAIL', explanation: 'Area outside the parcel is measured separately from edge-setback clearance.' },
    { id: 'far', actual: sum / land, required: Y5.MAX_FAR, unit: 'FAR', status: sum / land <= Y5.MAX_FAR + 1e-8 ? 'PASS' : 'FAIL', explanation: 'Sum of measured floor plates divided by plot area.' },
    { id: 'floor-area-sum', actual: Math.max(Math.abs(sum-candidate.total),areaMismatch), required: 0, unit: 'm² difference', status: Math.max(Math.abs(sum-candidate.total),areaMismatch)<.05 ? 'PASS' : 'FAIL', explanation: 'Stored floor areas and total must match the measured per-floor sum.' },
    { id: 'floor-containment', actual: floorOutside, required: 0, unit: 'm² outside floor below', status: hasFloors&&floorOutside<.05 ? 'PASS' : 'FAIL', explanation: 'Each upper floor must fit inside the floor below.' },
    { id: 'frontage-geometry', actual: frontageValid?'supporting edge':'unsupported', required: 'supporting edge', unit: 'frontage', status: frontageValid?'PASS':'FAIL', explanation: frontageIssue(plot,frontageIndex)??'The selected straight frontage supports the parcel.' },
    { id: 'height-reconciliation', actual: Math.abs(candidate.height-candidate.floors.length*storeyHeight), required: 0, unit: 'm difference', status: hasFloors&&Math.abs(candidate.height-candidate.floors.length*storeyHeight)<1e-6 ? 'PASS' : 'FAIL', explanation: 'Height must equal floor count times storey height.' },
    { id: 'road-setback', actual: roadEdge?.actual??0, required: roadEdge?.required??0, unit: 'm minimum clearance', status: hasFloors&&(roadEdge?.actual??0)+0.05>=(roadEdge?.required??0) ? 'PASS' : 'FAIL', explanation: 'The selected frontage is measured separately against its road setback requirement.' },
    { id: 'setbacks', actual: setbackSummary, required: 'actual clearance ≥ required on each non-frontage edge', unit: 'minimum clearance / required setback (m)', status: setbackFail ? 'FAIL' : 'PASS', explanation: 'Minimum segment-to-boundary distance is independently measured on non-frontage plot edges.' },
    { id: 'road-height-plane', actual: heightExcess, required: 0, unit: 'm² outside height plane', status: hasFloors&&frontageValid&&heightExcess < .05&&maxHeightViolation<.01 ? 'PASS' : 'FAIL', explanation: 'Each floor is checked against the frontage plane by area and independent vertex distances.' },
    { id: 'building-scope-height', actual: candidate.height, required: 22, unit: 'm maximum prototype scope', status: candidate.height>0&&candidate.height <= 22 + 1e-8 ? 'PASS' : 'FAIL', explanation: '22 m is the prototype scope limit, not a zoning statute.' },
    { id: 'building-use', actual: candidate.buildingType??'unspecified', required: 'confirm permitted use and classification', unit: 'building type', status: 'REQUIRES REVIEW', explanation: 'Y.5 use permissions and site-specific exceptions require confirmation.' },
    ...(candidate.buildingType==='collective'?[{ id: 'collective-use-threshold', actual: sum, required: Y5.COLLECTIVE_THRESHOLD, unit: 'm² counted floor area', status: sum>Y5.COLLECTIVE_THRESHOLD?'REQUIRES REVIEW' as const:'PASS' as const, explanation: sum>Y5.COLLECTIVE_THRESHOLD?'Above the Y.5 collective residential threshold. Verify qualifying road, transit or public housing exceptions before relying on this design.':'Counted floor area does not exceed the 10,000 m² threshold. Other use restrictions still require review.' }]:[]),
    ...(candidate.floors.length>2||candidate.height>8?[{ id:'connected-front-open-area', actual:'not allocated', required:candidate.floors.length>3?12:6, unit:'m minimum width if applicable', status:'REQUIRES REVIEW' as const, explanation:'Bangkok Section 52(6) may require connected front open area and internal access. Confirm building class, public-road status and the residential exception.' }]:[]),
    { id:'local-road-line', actual:'legal road classification unverified', required:'review Bangkok Section 50', unit:'road line', status:'REQUIRES REVIEW', explanation:'Local road-line triggers and the small-residential exception require public-road and building classification evidence.' },
    { id:'public-way-frontage', actual:'public-way status unverified', required:'review Bangkok Section 53 if applicable', unit:'frontage', status:'REQUIRES REVIEW', explanation:'Where Section 53 applies, public-facing length must exceed one eighth of exterior perimeter and the building line must be within 20 m of the public way.' },
    { id:'fire-escape', actual:'not modeled', required:'review Section 27 triggers and egress', unit:'fire safety', status:'REQUIRES REVIEW', explanation:'Storey and rooftop conditions can trigger fire escape stairs. Unit and stair plans are needed.' },
    { id:'fire-access', actual:'not modeled', required:'confirm fire vehicle access', unit:'access', status:'REQUIRES REVIEW', explanation:'Fire vehicle access and swept paths require a site layout.' },
    { id:'parking', actual:'not modeled', required:'confirm parking triggers and layout', unit:'parking', status:'REQUIRES REVIEW', explanation:'Unit size, count, vehicle access and turning geometry determine applicable parking requirements.' },
    { id:'aviation', actual:'not verified', required:'confirm site-specific controls', unit:'height review', status:'REQUIRES REVIEW', explanation:'Aviation controls require site-specific authority confirmation.' },
    { id:'special-controls', actual:'not verified', required:'confirm easements and overlays', unit:'site review', status:'REQUIRES REVIEW', explanation:'Title easements, waterways and special controls require official site evidence.' },
    { id:'water-setback', actual:'boundary class unverified', required:'review Section 42 if adjacent to public water', unit:'site review', status:'REQUIRES REVIEW', explanation:'Public water boundaries and widths require verification before applying the water setback.' },
    { id:'zoning', actual:'Y.5 user supplied', required:'confirm official zoning', unit:'site review', status:'REQUIRES REVIEW', explanation:'No official parcel zoning boundary has been verified.' },
    { id:'road-alignment', actual:'user-selected edge', required:'confirm public road and legal boundary', unit:'site review', status:'REQUIRES REVIEW', explanation:'A straight supporting edge is modeled. Legal road frontage and width require survey evidence.' },
    ...(candidate.buildingType==='collective'?[{ id:'collective-unit-area', actual:'unit plans absent', required:20, unit:'m² per unit minimum', status:'REQUIRES REVIEW' as const, explanation:'Ministerial Regulation 55 Section 19 requires minimum internal unit area. Unit plans are not modeled.' }]:[]),
    { id: 'y5-osr', actual: open / Math.max(sum, 1), required: Y5.MIN_OSR, unit: 'OSR ratio', status: open / Math.max(sum, 1) + 1e-9 < Y5.MIN_OSR ? 'FAIL' : 'REQUIRES REVIEW', explanation: `Uncovered area proxy ${open.toFixed(1)} m²; minimum derived from Y.5, but qualifying open space is not certified.` },
    { id: 'residential-open-space', actual: open, required: openMinimum.governing, unit: 'm²', status: open >= openMinimum.governing ? 'REQUIRES REVIEW' : 'FAIL', explanation: 'Open-space geometry is indicative; definitions and ordinance interaction require review.' },
    { id: 'permeable-area', actual: 'not modeled', required: Math.max(open,openMinimum.governing)*Y5.MIN_PERMEABLE_RATIO, unit: 'm² if all uncovered area qualifies', status: 'REQUIRES REVIEW', explanation: 'At least half of qualifying open space must be permeable planting. The estimate assumes all uncovered area qualifies; no planting is allocated.' },
  ]
}

