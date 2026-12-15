import { useEffect, useMemo, useRef, useState } from 'react'
import { Map as MLMap, NavigationControl, ScaleControl, Marker, setWorkerUrl, type GeoJSONSource, type Map as MapInstance } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { Feature, FeatureCollection, Position } from 'geojson'
import { geometryFeature, toMetric, type Candidate, type EnvelopeSlice, type Geometry, type Plot } from './engine'
import { demoCenter, demoZoom } from './site'

type Props = { plot: Plot; candidate: Candidate | null; slices: EnvelopeSlice[]; draw: boolean; draft: Position[]; draftInvalid: boolean; overlay: boolean; dimensions: boolean; streetMap: boolean; roadWidth: number; clearance: number[]; view: 'site'|'envelope'|'garden'|'stepped'; frontageIndex: number; highlight: string | null; setbacks: Geometry | null; openSpace: Geometry | null; onAdd: (point: Position) => void; onEdit: (points: Position[]) => boolean; onReady: (map: MapInstance | null) => void }
const CENTER = demoCenter
// Bounds of the bundled OSM features, not a guarantee of complete coverage.
const inContext = (plot: Plot) => plot.geometry.coordinates[0].every(([lng,lat]) => lng >= 100.5290916 && lng <= 100.5797841 && lat >= 13.8845905 && lat <= 13.9340764)
const empty: FeatureCollection = { type: 'FeatureCollection', features: [] }
setWorkerUrl(maplibreWorkerUrl)

export default function MapView({ plot, candidate, slices, draw, draft, draftInvalid, overlay, dimensions, streetMap, roadWidth, clearance, view, frontageIndex, highlight, setbacks, openSpace, onAdd, onEdit, onReady }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapInstance | null>(null)
  const points = useMemo(() => plot.geometry.coordinates[0].slice(0, -1), [plot])
  const markers = useRef<Marker[]>([])
  const [ready, setReady] = useState(false)
  const [mapState, setMapState] = useState('Loading map layers…')
  const draftRef = useRef({draft, draftInvalid, draw, dimensions, roadWidth, clearance})
  const draftPath = useRef<SVGPathElement>(null)
  const dimensionGroup = useRef<SVGGElement>(null)
  const drawRef = useRef(draw)
  const addRef = useRef(onAdd)
  const editRef = useRef(onEdit)
  const pointsRef = useRef(points)
  const plotRef = useRef(plot)
  const frontageRef = useRef(frontageIndex)
  const setbacksRef = useRef(setbacks)
  const openSpaceRef = useRef(openSpace)
  const onReadyRef = useRef(onReady)
  const parcelPath = useRef<SVGPathElement>(null)
  const selectedFrontage = useRef<SVGPathElement>(null)
  const setbackPath = useRef<SVGPathElement>(null)
  const openSpacePath = useRef<SVGPathElement>(null)

  useEffect(() => {
    draftRef.current = {draft, draftInvalid, draw, dimensions, roadWidth, clearance}
    drawRef.current = draw
    addRef.current = onAdd
    editRef.current = onEdit
    pointsRef.current = points
    plotRef.current = plot
    frontageRef.current = frontageIndex
    setbacksRef.current = setbacks
    openSpaceRef.current = openSpace
    onReadyRef.current = onReady
  }, [draw, draft, draftInvalid, dimensions, roadWidth, clearance, onAdd, onEdit, points, plot, candidate, view, frontageIndex, highlight, setbacks, openSpace, onReady])

  useEffect(() => {
    if (!host.current) return
    setReady(false)
    let map: MLMap
    try { map = new MLMap({
      container: host.current,
      center: CENTER,
      zoom: demoZoom,
      pitch: 52,
      bearing: -18,
      maxPitch: 65,
      style: {
        version: 8,
        sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors' } },
        layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e7ede8' } }, { id: 'base', type: 'raster', source: 'osm', layout: { visibility: 'none' } }],
      },
      attributionControl: { compact: true },
    }) } catch {
      queueMicrotask(() => setMapState('WebGL map unavailable. Plot calculations and review remain available.'))
      return
    }
    mapRef.current = map
    onReadyRef.current(map)
    map.addControl(new NavigationControl({ visualizePitch: true }), 'bottom-right')
    map.addControl(new ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-left')
    map.on('style.load', () => {
      if (mapRef.current !== map) return
      if (map.getSource('context')) return
      try {
      setMapState('Map ready · loading cached OSM context')
      setReady(true)
      map.addSource('context', { type: 'geojson', data: empty })
      map.addLayer({ id: 'context-building-footprints', type: 'fill', source: 'context', filter: ['==', ['get','kind'], 'building'], paint: { 'fill-color': '#aeb6b1', 'fill-opacity': .48, 'fill-outline-color': '#858e89' } })
      map.addLayer({ id: 'context-buildings', type: 'fill-extrusion', source: 'context', filter: ['==', ['get','kind'], 'building'], paint: { 'fill-extrusion-color': ['case',['==',['get','heightSource'],'mapped-height'],'#8d9691','#c7b08a'], 'fill-extrusion-height': ['get','height'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': .9 } })
      map.addLayer({ id: 'context-roads', type: 'line', source: 'context', filter: ['==', ['get','kind'], 'road'], paint: { 'line-color': '#a3afa8', 'line-width': ['interpolate',['linear'],['zoom'],14,1,18,5,20,16], 'line-opacity': .8 } })
      fetch('/bangkok-context.geojson').then(response => {
        if (!response.ok) throw new Error(`Cached OSM context request failed (${response.status})`)
        return response.json() as Promise<FeatureCollection>
      }).then(data => {
        if (mapRef.current !== map) return
        const source = map.getSource('context') as GeoJSONSource
        source.setData(data)
        const buildings = data.features.filter(feature => feature.properties?.kind === 'building')
        const mapped = buildings.filter(feature => feature.properties?.heightSource === 'mapped-height').length
        setMapState(`Cached OSM · ${buildings.length} buildings · ${mapped} mapped heights, ${buildings.length - mapped} estimates`)
        }).catch(() => setMapState('Cached neighbourhood unavailable · enable Street map for context'))
      map.addSource('plot', { type: 'geojson', data: plotRef.current })
      map.addLayer({ id: 'plot-fill', type: 'fill', source: 'plot', paint: { 'fill-color': '#43b8a2', 'fill-opacity': .16 } })
      map.addLayer({ id: 'plot-line', type: 'line', source: 'plot', paint: { 'line-color': '#168e7a', 'line-width': 3, 'line-dasharray': [2, 1] } })
      map.addSource('envelope', { type: 'geojson', data: empty })
      map.addLayer({ id: 'envelope-volume', type: 'fill-extrusion', source: 'envelope', paint: { 'fill-extrusion-color': '#d3a956', 'fill-extrusion-height': ['get','top'], 'fill-extrusion-base': ['get','base'], 'fill-extrusion-opacity': .34, 'fill-extrusion-vertical-gradient': true } })
      map.addLayer({ id: 'envelope-outline', type: 'line', source: 'envelope', paint: { 'line-color': '#9e762f', 'line-width': 1.2, 'line-opacity': .9 } })
      map.addSource('massing', { type: 'geojson', data: empty })
      map.addLayer({ id: 'massing-extrusion', type: 'fill-extrusion', source: 'massing', paint: { 'fill-extrusion-color': ['case', ['==', ['get','highlighted'], true], '#df9c37', '#127c74'], 'fill-extrusion-height': ['get','top'], 'fill-extrusion-base': ['get','base'], 'fill-extrusion-opacity': .9, 'fill-extrusion-vertical-gradient': true } })
      map.addLayer({ id: 'massing-outline', type: 'line', source: 'massing', paint: { 'line-color': ['case', ['==', ['get','highlighted'], true], '#fff3d7', '#e8fffa'], 'line-width': 1.4 } })
      map.moveLayer('envelope-volume'); map.moveLayer('envelope-outline'); map.moveLayer('plot-fill'); map.moveLayer('plot-line'); map.moveLayer('massing-extrusion'); map.moveLayer('massing-outline')
      const updateOverlay = () => {
        const point = ([lng, lat]: Position) => map.project([lng, lat] as [number,number])
        const makePath = (geometry: Geometry) => {
          const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
          return polygons.map((poly: Position[][]) => poly.map((ring: Position[]) => ring.map((p, i) => { const q = point(p); return `${i ? 'L' : 'M'}${q.x.toFixed(1)},${q.y.toFixed(1)}` }).join(' ') + ' Z').join(' ')).join(' ')
        }
        const d = draftRef.current
        const draftPoints = d.draft.map(point)
        if (draftPath.current) {
          draftPath.current.setAttribute('d', d.draw ? draftPoints.map((p,i)=>`${i?'L':'M'}${p.x},${p.y}`).join(' ') + (draftPoints.length>2?' Z':'') : '')
          draftPath.current.setAttribute('class', d.draftInvalid ? 'draft-path invalid' : 'draft-path')
        }
        const group = dimensionGroup.current
        if (group) {
          group.replaceChildren()
          const addText = (x:number,y:number,value:string) => {
            const el = document.createElementNS('http://www.w3.org/2000/svg','text')
            el.setAttribute('x',String(x)); el.setAttribute('y',String(y)); el.setAttribute('class','map-dimension'); el.textContent=value; group.appendChild(el)
          }
          if (d.draw) draftPoints.forEach(p=>{
            const el=document.createElementNS('http://www.w3.org/2000/svg','circle')
            el.setAttribute('cx',String(p.x)); el.setAttribute('cy',String(p.y)); el.setAttribute('r','4'); el.setAttribute('class','draft-point'); group.appendChild(el)
          })
          if (d.dimensions && !d.draw) {
            const ring=plotRef.current.geometry.coordinates[0], metric=toMetric([ring])[0]
            ring.slice(0,-1).forEach((a,i)=>{
              const b=ring[i+1], p=point(a), q=point(b)
              addText((p.x+q.x)/2+8,(p.y+q.y)/2-8,`${i===frontageRef.current?'Front · ':''}${Math.hypot(metric[i+1][0]-metric[i][0],metric[i+1][1]-metric[i][1]).toFixed(1)} m`)
              if(d.clearance[i] !== undefined) addText((p.x+q.x)/2+8,(p.y+q.y)/2+20,`Setback ${d.clearance[i].toFixed(1)} m`)
              if(i===frontageRef.current) addText((p.x+q.x)/2+8,(p.y+q.y)/2+8,`ROW ${d.roadWidth} m`)
            })
          }
        }
        const currentPlot = plotRef.current
        parcelPath.current?.setAttribute('d', d.draw ? '' : makePath(currentPlot.geometry))
        setbackPath.current?.setAttribute('d', !d.draw && setbacksRef.current ? makePath(setbacksRef.current) : '')
        openSpacePath.current?.setAttribute('d', !d.draw && openSpaceRef.current ? makePath(openSpaceRef.current) : '')
        const boundary = currentPlot.geometry.coordinates[0]
        const edge = frontageRef.current % (boundary.length-1)
        const from = point(boundary[edge]), to = point(boundary[(edge+1)%(boundary.length-1)])
        selectedFrontage.current?.setAttribute('d', d.draw ? '' : `M${from.x.toFixed(1)},${from.y.toFixed(1)} L${to.x.toFixed(1)},${to.y.toFixed(1)}`)
      }
      map.on('render', updateOverlay)
      updateOverlay()
      map.triggerRepaint()
      map.on('click', e => { if (drawRef.current) addRef.current([e.lngLat.lng, e.lngLat.lat]) })
      map.on('dragend', () => { /* keeps map gesture state predictable after marker edits */ })
      map.on('error', event => {
        if (event.error.message.includes('bangkok-context.geojson')) setMapState('Cached neighbourhood context could not load · basemap remains available')
        else if (event.error.message.includes('tile.openstreetmap.org')) setMapState('Basemap tiles unavailable · cached features remain available')
      })
      } catch (error) {
        setMapState(`Map layer error: ${error instanceof Error ? error.message : String(error)}`)
      }
    })
    return () => { markers.current.forEach(m => m.remove()); map.remove(); mapRef.current = null; onReadyRef.current(null) }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const src = map.getSource('plot') as GeoJSONSource | undefined
    src?.setData(plot)
    const buildingFeatures: Feature[] = []
    const showHeightEnvelope = view === 'envelope' || overlay || highlight === 'road-height-plane'
    const envelopeFeatures: Feature[] = showHeightEnvelope ? slices.map(slice => ({ ...geometryFeature(slice.geometry), properties: { base: slice.baseElevation, top: slice.topElevation } } as Feature)) : []
    if (candidate && !draw && view !== 'site' && (view !== 'envelope' || overlay)) {
      let base = 0
      candidate.floors.forEach((floor, i) => {
        const top = (i + 1) * (candidate.height / candidate.floors.length)
        buildingFeatures.push({ ...geometryFeature(floor), properties: { base, top, highlighted: highlight === 'far' } } as Feature)
        base = top
      })
    }
    const mass = map.getSource('massing') as GeoJSONSource | undefined
    mass?.setData({ type: 'FeatureCollection', features: buildingFeatures })
    const envelope = map.getSource('envelope') as GeoJSONSource | undefined
    envelope?.setData({ type: 'FeatureCollection', features: envelopeFeatures })
    map.triggerRepaint()
    markers.current.forEach(m => m.remove()); markers.current = []
    if (draw) { map.triggerRepaint(); return }
    points.forEach((p, i) => {
      const el = document.createElement('button')
      el.className = 'vertex-handle'; el.type = 'button'; el.title = `Drag plot corner ${i + 1}`
      const marker = new Marker({ element: el, draggable: true }).setLngLat(p as [number,number]).addTo(map)
      marker.on('dragend', () => {
        const pos = marker.getLngLat()
        const next = pointsRef.current.map((point, n) => n === i ? [pos.lng, pos.lat] : point)
        if (!editRef.current(next)) marker.setLngLat(pointsRef.current[i] as [number, number])
      })
      markers.current.push(marker)
    })
  }, [plot, candidate, slices, view, draw, draft, draftInvalid, overlay, dimensions, roadWidth, clearance, ready, frontageIndex, points, setbacks, highlight])

  useEffect(() => { mapRef.current?.getCanvas().classList.toggle('drawing-cursor', draw) }, [draw])
  useEffect(() => {
    const map = mapRef.current
    if (map && ready && map.getLayer('base')) map.setLayoutProperty('base', 'visibility', streetMap ? 'visible' : 'none')
  }, [streetMap, ready])
  return <div className="map-wrap"><div ref={host} className="map-canvas" /><svg className="map-svg" aria-hidden="true"><path ref={setbackPath} className={highlight === 'road-setback' || highlight === 'setbacks' ? 'setback-path active' : 'setback-path'}/><path ref={openSpacePath} className={highlight === 'open-space' ? 'open-space-path active' : 'open-space-path'}/><path ref={parcelPath} className="parcel-path"/><path ref={draftPath} className="draft-path"/><g ref={dimensionGroup}/><path ref={selectedFrontage} className="selected-frontage"/></svg><div className="map-badge"><span className="live-dot"/> {inContext(plot) ? "WITHIN CACHED CONTEXT" : "OUTSIDE CACHED CONTEXT"}</div>{(view==='envelope'||overlay||highlight==='road-height-plane')&&<div className="envelope-note">{highlight==='road-height-plane'?'Road height limit shown in 0.5 m bands. Area budgets are checked separately.':(candidate ? 'Selected scenario envelope' : 'Opportunity envelope - no selected concept') + ' | 0.5 m slices | Area budgets in review panel'}</div>}<div className={/unavailable|could not load/i.test(mapState) ? 'map-state map-error' : 'map-state'} role={/unavailable|could not load/i.test(mapState) ? 'status' : undefined} style={{position:'absolute',top:70,right:14,zIndex:2,background:'#fff',borderRadius:4,padding:'6px 8px',fontSize:8,color:'#77847e'}}>{!inContext(plot) ? 'No cached neighborhood coverage at this plot' : mapState}</div><div className="map-attribution">© OpenStreetMap contributors · ODbL</div></div>
}
