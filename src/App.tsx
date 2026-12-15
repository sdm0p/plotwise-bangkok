import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import type { Map as MapInstance } from 'maplibre-gl'
import { ArrowDownRight, ArrowUpRight, Building2, Check, Compass, FileText, Home, Layers3, MapPin, Maximize2, Minus, Move3d, Plus, RotateCcw, Ruler, Trees, TriangleAlert } from 'lucide-react'
import { evaluateCandidate, frontageIssue, generateCandidates, generateEnvelope, makePlot, openSpaceMinimum, plotArea, setbacksForCandidate, setbackRestriction, toMetric, uncoveredGeometry, y5RoadSetback, type Candidate, type Plot } from './engine'
import { rules, Y5 } from './regulations'
import { demoCenter, demoPlot, demoZoom } from './site'
import './App.css'

const MapView = lazy(() => import('./MapView'))

type View = 'site' | 'envelope' | 'garden' | 'stepped'
const center = demoCenter
const parcel = demoPlot
const initial = parcel(13, 33)

function App() {
  const [plot, setPlot] = useState<Plot>(initial)
  const [roadWidth, setRoadWidth] = useState(8)
  const [storeyHeight, setStoreyHeight] = useState(3.2)
  const [buildingType, setBuildingType] = useState<'house'|'collective'>('collective')
  const [frontageIndex, setFrontageIndex] = useState(0)
  const [view, setView] = useState<View>('garden')
  const [concept, setConcept] = useState<'garden'|'stepped'>('garden')
  const [overlay, setOverlay] = useState(false)
  const [dimensions, setDimensions] = useState(false)
  const [streetMap, setStreetMap] = useState(false)
  const [draw, setDraw] = useState(false)
  const [draft, setDraft] = useState<[number,number][]>([])
  const [error, setError] = useState('')
  const [showSources, setShowSources] = useState(false)
  const [showCompare, setShowCompare] = useState(false)
  const [mapInstance, setMapInstance] = useState<MapInstance | null>(null)
  const [activeRule, setActiveRule] = useState<string | null>(null)
  useEffect(() => {
    if (!showCompare && !showSources) return
    const dialog = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]')
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog?.querySelector<HTMLElement>('button, a[href]')?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setShowCompare(false); setShowSources(false); return }
      if (event.key !== 'Tab' || !dialog) return
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'))
      const first = focusable[0], last = focusable.at(-1)
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first?.focus() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => { window.removeEventListener('keydown', onKeyDown); previousFocus?.focus() }
  }, [showCompare, showSources])
  const landArea = useMemo(() => plotArea(plot), [plot])
  const candidates = useMemo(() => generateCandidates(plot, roadWidth, storeyHeight, buildingType, frontageIndex), [plot, roadWidth, storeyHeight, buildingType, frontageIndex])
  const selected = candidates.find(c => c.id === concept) ?? null
  const selectedSetbacks = useMemo(() => selected ? setbacksForCandidate(plot, roadWidth, selected, frontageIndex) : [], [plot, roadWidth, selected, frontageIndex])
  const setbackGeometry = useMemo(() => selected ? setbackRestriction(plot, selectedSetbacks.map((distance,i)=>activeRule==='Road setback' && i!==frontageIndex || activeRule==='Side and rear clearance' && i===frontageIndex ? 0 : distance)) : null, [plot, selected, selectedSetbacks, activeRule, frontageIndex])
  const envelopeSlices = useMemo(() => generateEnvelope(plot, roadWidth, storeyHeight, buildingType, frontageIndex, activeRule==='Road height plane' ? undefined : selected ?? undefined), [plot, roadWidth, storeyHeight, buildingType, frontageIndex, selected, activeRule])
  const openSpaceShape = useMemo(() => uncoveredGeometry(plot, selected), [plot, selected])
  const maxFloor = landArea * Y5.MAX_FAR
  const setback = selected ? y5RoadSetback(roadWidth, selected.height, selected.floors.length) : null
  const requiredOpen = openSpaceMinimum(landArea, Math.max(...(selected?.areas ?? [0])), selected?.total ?? 0).governing
  const actualOpen = selected ? landArea - selected.footprint : null
  const permeableRequired = Math.max(requiredOpen, actualOpen ?? 0) * Y5.MIN_PERMEABLE_RATIO
  const indicativeOSR = selected?.total && actualOpen !== null ? actualOpen / selected.total * 100 : null
  const measuredChecks = useMemo(() => selected ? evaluateCandidate(plot, selected, roadWidth, storeyHeight, frontageIndex, selectedSetbacks) : [], [plot, selected, roadWidth, storeyHeight, frontageIndex, selectedSetbacks])
  const measured = (id: string) => measuredChecks.find(check => check.id === id)
  const checkStatus = (id: string) => measured(id)?.status === 'PASS' ? 'pass' : measured(id)?.status === 'FAIL' ? 'fail' : 'review'
  const ruleDetails: Record<string, string> = {
    'Selected zoning': 'Y.5 is user supplied and has not been checked against an official zoning map.',
    'Building containment': 'The independent geometry check compares every generated plate against the parcel. Edit the parcel or change the concept if it leaves the site.',
    'Building use': 'Confirm the exact residential use and any Y.5 exceptions with BMA before relying on this concept.',
    'Road setback': `${setback === null ? 'No candidate-specific building line is available' : `The selected edge uses a ${setback.toFixed(1)} m road building line`} based on a ${roadWidth} m right-of-way. Confirm the legal road boundary and width.`,
    'Side and rear clearance': 'The model assumes openings on private-facing walls and offsets each non-road edge separately. Confirm legal edge types and local ordinance clearances.',
    'Floor Area Ratio': `Measured floor area is ${Math.round(selected?.total ?? 0)} m² against a Y.5 base limit of ${Math.round(maxFloor)} m². Reduce floor plates or floor count if this fails.`,
    'Y.5 Open Space Ratio': 'The shown area is an uncovered-space proxy. Qualifying open-space definitions and any required exclusions still need review.',
    'Residential open space': `Indicative minimum is ${requiredOpen.toFixed(0)} m². The green highlight shows uncovered area, not a legally certified open-space area.`,
    'Permeable planting': `If all uncovered area qualifies, at least ${permeableRequired.toFixed(0)} m² would need permeable planting. Planting zones are not allocated.`,
    'Road height plane': 'The selected frontage determines the straight-road height clipping orientation. Verify actual road geometry and corner or multiple-road rules.',
  }
  const regulationRefs: Record<string, string[]> = {
    'Selected zoning': ['Y5-USE'], 'Building use': ['Y5-USE'], 'Road setback': ['MR55-41', 'BKK-50'],
    'Side and rear clearance': ['MR55-50', 'BKK-54', 'BKK-55'], 'Floor Area Ratio': ['Y5-FAR'],
    'Y.5 Open Space Ratio': ['Y5-OSR'], 'Residential open space': ['BKK-52-1', 'MR55-33'],
    'Permeable planting': ['Y5-OSR'], 'Road height plane': ['MR55-44'],
    'Collective residential threshold': ['Y5-COLLECTIVE-LIMIT'], 'Connected front open area': ['BKK-52-6'], 'Fire escape': ['MR55-27'],
    'Aviation clearance': ['AVIATION'], 'Local road line': ['BKK-50'], 'Public-way frontage': ['BKK-53'], 'Waterway setback': ['MR55-42'], 'Collective unit area': ['MR55-19'],
  }
  const update = (next: Plot) => { setPlot(next); setFrontageIndex(index => Math.min(index, next.geometry.coordinates[0].length - 2)); setError('') }
  const draftResult = useMemo(() => {
    if (draft.length < 3) return { plot: null, error: 'Place at least three distinct corners.' }
    try {
      if (new Set(draft.map(p=>p.join(','))).size !== draft.length) return { plot: null, error: 'Remove repeated corners before finishing.' }
      return { plot: makePlot(draft), error: '' }
    } catch (e) { return { plot: null, error: e instanceof Error ? e.message : 'Invalid boundary.' } }
  }, [draft])
  const onAdd = (point: import('geojson').Position) => { setDraft(previous=>[...previous, point as [number,number]]); setError('') }
  const finishDrawing = () => { if (!draftResult.plot) { setError(draftResult.error); return }; update(draftResult.plot); setDraw(false); setDraft([]) }
  const cancelDrawing = () => { setDraw(false); setDraft([]); setError('') }
  useEffect(() => {
    if (!draw) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setDraw(false); setDraft([]); setError('') } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [draw])
  const onEdit = (points: import('geojson').Position[]): boolean => { try { update(makePlot(points)); return true } catch (e) { setError(e instanceof Error ? e.message : 'Invalid plot boundary.'); return false } }
  const chooseShape = (shape: 'rect'|'l'|'trapezoid') => { try { update(parcel(shape==='rect'?13:22, shape==='rect'?33:25, shape)); cancelDrawing() } catch(e) { setError(String(e)) } }
  const selectView = (next: View) => { setView(next); if (next === 'garden' || next === 'stepped') setConcept(next) }
    const verdict = (checks: typeof measuredChecks) => checks.some(c=>c.status==='FAIL') ? 'Revision required' : checks.some(c=>c.status==='REQUIRES REVIEW') ? 'Additional information required' : checks.length ? 'Feasible under modeled assumptions' : 'No feasible concept'
  const extraChecks = measuredChecks.filter(c=>['geometry-validity','connected-floor-plates','metric-reconciliation','local-road-line','public-way-frontage','water-setback','collective-unit-area','setback-requirements','floor-area-sum','floor-containment','frontage-geometry','height-reconciliation','building-scope-height'].includes(c.id))
  const compliance = [
    ...extraChecks.map(c=>[({
      'geometry-validity':'Geometry validity','connected-floor-plates':'Connected floor plates','metric-reconciliation':'Metric reconciliation','local-road-line':'Local road line','public-way-frontage':'Public-way frontage','water-setback':'Waterway setback','collective-unit-area':'Collective unit area','setback-requirements':'Setback requirements','floor-area-sum':'Floor area reconciliation',
      'floor-containment':'Upper floor containment','frontage-geometry':'Frontage geometry',
      'height-reconciliation':'Height reconciliation','building-scope-height':'Model height scope',
    } as Record<string,string>)[c.id], `${typeof c.actual==='number'?c.actual.toFixed(2):c.actual} / ${c.required} ${c.unit}`, c.status==='PASS'?'pass':c.status==='FAIL'?'fail':'review'] as const),
    ['Selected zoning', 'Y.5 — user supplied', 'review'],
    ['Building containment', measured('plot-containment') ? `${Number(measured('plot-containment')?.actual).toFixed(2)} m² outside parcel · allowed <0.05 m²` : 'No feasible footprint', checkStatus('plot-containment')],
    ['Building use', 'Y.5 residential use selected; exact use permissions need confirmation', 'review'],
    ['Road setback', `${setback === null ? '—' : `${setback.toFixed(1)} m required`}; ${typeof measured('road-setback')?.actual === 'number' ? Number(measured('road-setback')?.actual).toFixed(2) : 'unavailable'} m measured`, checkStatus('road-setback')],
    ['Side and rear clearance', String(measured('setbacks')?.actual ?? 'Per-edge measurements unavailable'), checkStatus('setbacks')],
    ['Frontage and road alignment', 'Selected edge is user chosen; adjacency to a mapped public road is not verified', 'review'],
    ['Floor Area Ratio', selected ? `${(Number(measured('far')?.actual ?? 0)).toFixed(2)} FAR / ${Y5.MAX_FAR.toFixed(2)} FAR maximum` : '—', checkStatus('far')],
    ['Y.5 Open Space Ratio', `${indicativeOSR === null ? '—' : `${indicativeOSR.toFixed(1)}% indicative`} · ${(Y5.MIN_OSR*100).toFixed(1)}% minimum; qualifying area review`, checkStatus('y5-osr')],
    ['Residential open space', `${actualOpen === null ? '—' : `${actualOpen.toFixed(0)} m² outside footprint`} · ${selected ? `${requiredOpen.toFixed(0)} m² indicative minimum` : 'minimum unavailable without a concept'}`, checkStatus('residential-open-space')],
    ['Permeable planting', `${selected ? `${permeableRequired.toFixed(0)} m² conditional estimate` : '—'} · 0 m² allocated`, 'review'],
    ['Road height plane', `${Number(measured('road-height-plane')?.actual ?? 0).toFixed(2)} m² outside modeled plane · 0 m² allowed`, checkStatus('road-height-plane')],
    ['Collective residential threshold', buildingType==='collective' ? `${Math.round(selected?.total ?? 0).toLocaleString()} m² modeled · 10,000 m² threshold; exceptions require evidence` : 'Not applicable to detached-house preset', buildingType==='collective' ? checkStatus('collective-use-threshold') : 'na'],
    ['Connected front open area', measured('connected-front-open-area') ? `${measured('connected-front-open-area')?.required} m width if applicable · access and exceptions need review` : 'Storey and height trigger not reached', measured('connected-front-open-area') ? 'review' : selected ? 'na' : 'review'],
    ['Fire escape', 'Four-storey and qualifying rooftop trigger details are not modeled', 'review'],
    ['Fire vehicle access', 'Fire lane and appliance swept path are not modeled', 'review'],
    ['Parking', 'Applicable rules and layout are not modeled; site-specific review required', 'review'],
    ['Aviation clearance', 'Site-specific authority review required', 'review'],
    ['Easements and special controls', 'Title easements and district overlays are not checked', 'review'],
  ] as const
  const garden = candidates.find(c => c.id === 'garden')
  const stepped = candidates.find(c => c.id === 'stepped')
  const candidateChecks = (candidate: typeof garden) => candidate ? evaluateCandidate(plot, candidate, roadWidth, storeyHeight, frontageIndex, setbacksForCandidate(plot, roadWidth, candidate, frontageIndex)) : []
  const gardenChecks = candidateChecks(garden)
  const steppedChecks = candidateChecks(stepped)
  const reviewSummary = (checks: typeof gardenChecks) => verdict(checks)
  const compareRows: [string, string, string][] = [
    ['Floors', String(garden?.floors.length ?? '—'), String(stepped?.floors.length ?? '—')],
    ['Height', garden ? `${garden.height.toFixed(1)} m` : '—', stepped ? `${stepped.height.toFixed(1)} m` : '—'],
    ['Total floor area', garden ? `${Math.round(garden.total).toLocaleString()} m²` : '—', stepped ? `${Math.round(stepped.total).toLocaleString()} m²` : '—'],
    ['Ground footprint', garden ? `${Math.round(garden.footprint).toLocaleString()} m²` : '—', stepped ? `${Math.round(stepped.footprint).toLocaleString()} m²` : '—'],
    ['FAR', garden?.far.toFixed(2) ?? '—', stepped?.far.toFixed(2) ?? '—'],
    ['Uncovered plot area', garden ? `${Math.round(landArea-garden.footprint).toLocaleString()} m²` : '—', stepped ? `${Math.round(landArea-stepped.footprint).toLocaleString()} m²` : '—'],
    ['Indicative open-space minimum', garden ? `${Math.round(openSpaceMinimum(landArea,Math.max(...garden.areas),garden.total).governing)} m²` : '—', stepped ? `${Math.round(openSpaceMinimum(landArea,Math.max(...stepped.areas),stepped.total).governing)} m²` : '—'],
    ['Permeable area', garden ? `${Math.round(Math.max(landArea-garden.footprint,openSpaceMinimum(landArea,Math.max(...garden.areas),garden.total).governing)*Y5.MIN_PERMEABLE_RATIO)} m² if uncovered area qualifies · not allocated` : '—', stepped ? `${Math.round(Math.max(landArea-stepped.footprint,openSpaceMinimum(landArea,Math.max(...stepped.areas),stepped.total).governing)*Y5.MIN_PERMEABLE_RATIO)} m² if uncovered area qualifies · not allocated` : '—'],
    ['Design intent', garden ? 'Wider, lower massing where feasible' : '—', stepped ? 'Terraced upper floors where feasible' : '—'],
    ['Outcome', garden ? reviewSummary(gardenChecks) : 'Unavailable', stepped ? reviewSummary(steppedChecks) : 'Unavailable'],
  ]

  return <main className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><Layers3 size={19}/></div><span>plotwise<span className="brand-light"> / BANGKOK</span></span></div>
      <div className="project-title"><strong>Plot feasibility</strong><span><MapPin size={12}/> User selected site</span></div>
      <div className="top-actions"><span className="zone-chip"><i/> ย.5 <small>USER SUPPLIED</small></span><button className="icon-btn" title="Regulations" onClick={()=>setShowSources(!showSources)}><FileText size={16}/><span>Sources</span></button><button className="primary-btn" onClick={()=>{update(initial);setRoadWidth(8);setStoreyHeight(3.2);setBuildingType('collective');setFrontageIndex(0);selectView('garden');setConcept('garden');setOverlay(false);setDimensions(false);setStreetMap(false);setDraw(false);setDraft([]);setActiveRule(null);mapInstance?.easeTo({center,zoom:demoZoom,bearing:-18,pitch:52,duration:500})}}><RotateCcw size={14}/> Reset</button></div>
    </header>
    <div className="workspace">
      <aside className="left-panel">
        <div className="panel-head"><div><div className="eyebrow">SITE INPUTS</div><h2>Define your plot</h2></div></div>
        <section className="form-section"><div className="section-label"><MapPin size={14}/> Location</div><div className="location-box"><strong>Plot centre</strong><span>{(plot.geometry.coordinates[0].slice(0,-1).reduce((a,p)=>a+p[1],0)/(plot.geometry.coordinates[0].length-1)).toFixed(6)}°, {(plot.geometry.coordinates[0].slice(0,-1).reduce((a,p)=>a+p[0],0)/(plot.geometry.coordinates[0].length-1)).toFixed(6)}°</span></div><div className="zone-select"><span>Planning zone</span><strong>ย.5 <small>Medium-density residential · user supplied</small></strong></div></section>
        <section className="form-section"><div className="section-label"><Ruler size={14}/> Plot boundary <span className="section-meta">ILLUSTRATIVE</span></div><div className="area-readout"><strong>{landArea.toLocaleString('en-US',{maximumFractionDigits:0})}</strong><span>m²</span><span className="area-side">{(landArea/4).toFixed(0)} sq wah</span></div><div className="button-row"><button className={draw?'tool-btn active':'tool-btn'} onClick={()=>{if(draw){cancelDrawing()}else{setDraft([]);setError('');setDraw(true)}}}><Move3d size={14}/>{draw?'Stop drawing':'Draw plot'}</button><button className="tool-btn" onClick={()=>chooseShape('rect')}><Maximize2 size={14}/>Rectangle</button></div><div className="example-row"><span>Try example</span><button onClick={()=>chooseShape('l')}>L-shaped</button><button onClick={()=>chooseShape('trapezoid')}>Trapezoid</button></div><p className="hint">Drag a corner handle to reshape. Draw on the map to add vertices.</p></section>
        <section className="form-section"><div className="section-label"><Building2 size={14}/> Development</div><label className="field-label" htmlFor="building-type">Building type</label><select id="building-type" value={buildingType} onChange={e=>setBuildingType(e.target.value as 'house'|'collective')}><option value="collective">Low-rise collective apartment</option><option value="house">Detached residential house</option></select><label className="field-label" htmlFor="frontage-edge">Road-facing plot edge</label><select id="frontage-edge" value={frontageIndex} onChange={e=>setFrontageIndex(+e.target.value)}>{plot.geometry.coordinates[0].slice(0,-1).map((_,i)=><option key={i} value={i}>Boundary edge {i+1}</option>)}</select><div className="range-label"><label htmlFor="road-width">Road right-of-way</label><strong>{roadWidth.toFixed(0)} m</strong></div><input id="road-width" type="range" min="4" max="40" step="1" value={roadWidth} onChange={e=>setRoadWidth(+e.target.value)}/><div className="range-ends"><span>4 m</span><span>40 m</span></div><div className="range-label floor-range"><label htmlFor="floor-height">Floor-to-floor height</label><strong>{storeyHeight.toFixed(1)} m</strong></div><input id="floor-height" type="range" min="2.8" max="4" step="0.1" value={storeyHeight} onChange={e=>setStoreyHeight(+e.target.value)}/></section>
        <div className="assumption-note"><TriangleAlert size={15}/><span><strong>Preliminary model</strong> Parcel outline and zoning are illustrative. The selected boundary edge is not snapped to or verified against a mapped road.</span></div>
      </aside>
      <section className="map-panel"><div className="map-toolbar"><div className="view-toggle"><button className={view==='site'?'selected':''} onClick={()=>selectView('site')}><MapPin size={13}/> Site</button><button className={view==='envelope'?'selected':''} onClick={()=>selectView('envelope')}><Layers3 size={13}/> Envelope</button><button className={view==='garden'?'selected':''} onClick={()=>selectView('garden')}><Home size={13}/> Garden{!garden && " (unavailable)"}</button><button className={view==='stepped'?'selected':''} onClick={()=>selectView('stepped')}><Building2 size={13}/> Stepped{!stepped && " (unavailable)"}</button></div><div className="toolbar-right"><button title="Zoom in" className="map-icon" onClick={()=>mapInstance?.zoomIn()}><Plus size={15}/></button><button title="Zoom out" className="map-icon" onClick={()=>mapInstance?.zoomOut()}><Minus size={15}/></button><button title="Reset camera" className="map-icon" onClick={()=>mapInstance?.easeTo({center,zoom:demoZoom,bearing:-18,pitch:52,duration:500})}><Compass size={15}/></button><button title="Toggle 2D and 3D" className={mapInstance && mapInstance.getPitch()>0?'map-icon active':'map-icon'} onClick={()=>mapInstance?.easeTo({pitch:mapInstance.getPitch()>0?0:52,duration:500})}><Move3d size={15}/></button></div></div><Suspense fallback={<div className="map-loading">Loading map and neighbourhood…</div>}><MapView plot={plot} candidate={selected} slices={envelopeSlices} draw={draw} view={view} frontageIndex={frontageIndex} highlight={activeRule ? ({'Floor Area Ratio':'far','Road setback':'road-setback','Side and rear clearance':'setbacks','Y.5 Open Space Ratio':'open-space','Residential open space':'open-space','Road height plane':'road-height-plane'} as Record<string,string>)[activeRule] ?? null : null} setbacks={setbackGeometry} openSpace={openSpaceShape} draft={draft} draftInvalid={draft.length>=3 && !draftResult.plot} overlay={overlay} dimensions={dimensions} streetMap={streetMap} roadWidth={roadWidth} clearance={selectedSetbacks} onAdd={onAdd} onEdit={onEdit} onReady={setMapInstance}/></Suspense><div className="map-legend"><span><i className="legend-parcel"/> Plot boundary</span><span><i className="legend-setback"/> Setback guide</span><span><i className="legend-proposed"/> Proposed mass</span><span><i className="legend-existing"/> Existing · mapped height</span><span><i className="legend-estimated"/> Existing · estimated height</span></div>{draw&&<div className="draw-tip" role="status">{draft.length} corners · {draftResult.error || 'Boundary valid'} <button onClick={finishDrawing} disabled={!draftResult.plot}>Finish boundary</button><button onClick={()=>{setDraft(d=>d.slice(0,-1));setError('')}} disabled={!draft.length}>Undo</button><button onClick={()=>{setDraft([]);setError('')}}>Clear</button><button onClick={cancelDrawing}>Cancel</button></div>}<div className="map-options"><label><input type="checkbox" checked={streetMap} onChange={e=>setStreetMap(e.target.checked)}/> Street map</label><label><input type="checkbox" checked={overlay} onChange={e=>setOverlay(e.target.checked)}/> Envelope overlay</label><label><input type="checkbox" checked={dimensions} onChange={e=>setDimensions(e.target.checked)}/> Dimensions</label><button onClick={()=>mapInstance?.fitBounds(plot.geometry.coordinates[0].reduce((b,p)=>[ [Math.min(b[0][0],p[0]),Math.min(b[0][1],p[1])], [Math.max(b[1][0],p[0]),Math.max(b[1][1],p[1])] ] as [[number,number],[number,number]],[[Infinity,Infinity],[-Infinity,-Infinity]] as [[number,number],[number,number]]),{padding:65,maxZoom:19,duration:450})}>Fit plot</button></div></section>
      <aside className="right-panel"><div className="panel-head result-head"><div><div className="eyebrow">FEASIBILITY SNAPSHOT</div><h2>Development potential</h2></div></div><div className="metric-grid"><Metric label="Plot area" value={landArea.toLocaleString('en-US',{maximumFractionDigits:0})} unit="m²"/><Metric label="Max floor area" value={Math.round(maxFloor).toLocaleString()} unit="m²"/><Metric label="Concept floor area" value={selected ? Math.round(selected.total).toLocaleString() : '—'} unit="m²"/><Metric label="Building footprint" value={selected ? Math.round(selected.footprint).toLocaleString() : '—'} unit="m²"/></div><div className="utilization"><div className="util-title"><span>FAR utilization</span><strong>{selected ? `${((selected.far)/Y5.MAX_FAR*100).toFixed(0)}%` : '—'}</strong></div><div className="progress"><i style={{width:`${selected?Math.min(100,selected.far/Y5.MAX_FAR*100):0}%`}}/></div><div className="util-caption"><span>{selected ? `${selected.far.toFixed(2)} FAR used` : 'No feasible concept'}</span><span>{Y5.MAX_FAR.toFixed(2)} max</span></div></div><div className="design-summary"><div className="design-title"><div><span className="eyebrow">SELECTED CONCEPT</span><strong>{selected?.name ?? `${concept==='garden'?'Garden':'Stepped'} unavailable`}</strong></div><button className="text-btn" disabled={!garden && !stepped} onClick={()=>setShowCompare(true)}>Compare <ArrowUpRight size={13}/></button></div><div className="summary-stats"><span><Building2 size={14}/><b>{selected?.floors.length ?? '—'}</b> floors</span><span><ArrowUpRight size={14}/><b>{selected ? selected.height.toFixed(1) : '—'}</b> m high</span><span><Trees size={14}/><b>{selected && actualOpen !== null ? Math.round(actualOpen) : '—'}</b> m² open*</span></div></div><details className="floor-breakdown"><summary>Floor-by-floor areas</summary>{selected?.areas.map((floorArea,i)=><div key={i}><span>Floor {i+1}</span><b>{Math.round(floorArea)} m²</b></div>)}</details><div className="checks-head"><div><div className="eyebrow">RULE CHECKS</div><h3>Preliminary review</h3></div><span className="review-pill">{compliance.filter(c=>c[2]==='review').length} review</span></div><div className="check-list">{compliance.map(([label,value,status])=><div className="check-row" key={label}><span className={`status-mark ${status}`}>{status==='pass'?<Check size={12}/>:status==='fail'?'!':status==='na'?'–':'?'}</span><div><strong>{label}</strong><span>{value}</span>{(regulationRefs[label]??[]).map(id=>{const rule=rules.find(item=>item.id===id);return rule?<a className="check-source" href={rule.url} target="_blank" rel="noreferrer" key={id}>{rule.source} · {rule.clause}</a>:null})}</div><button aria-label={`${['Floor Area Ratio','Road setback','Side and rear clearance','Y.5 Open Space Ratio','Residential open space','Road height plane'].includes(label)?'Highlight':'Explain'} ${label}`} aria-pressed={activeRule===label} onClick={()=>{if(label==='Floor Area Ratio'&&(view==='site'||view==='envelope'))selectView(selected?.id??'garden');setActiveRule(activeRule===label?null:label)}}>›</button></div>)}</div>{activeRule&&<div className="rule-detail"><strong>{activeRule}</strong><p>{ruleDetails[activeRule] ?? compliance.find(c=>c[0]===activeRule)?.[1] ?? "Review this condition with the relevant authority."}</p><span>Select the rule again to close this explanation.</span></div>}<div className="review-foot"><TriangleAlert size={14}/><span>{!selected ? (frontageIssue(plot,frontageIndex) ?? 'This concept is unavailable for these inputs. Setbacks, minimum usable plate or scope limits may prevent a design. Try the other concept or adjust the plot.') : measuredChecks.some(c=>c.status==='FAIL') || compliance.some(c=>c[2]==='fail') ? 'Revision required. A modeled check failed.' : verdict(measuredChecks) + ' / ' + compliance.filter(c=>c[2]==='review').length + ' require review.'} Not a permit determination.</span></div><div className="legal-links"><button onClick={()=>setShowSources(!showSources)}>Regulation sources <ArrowDownRight size={13}/></button><span>2013 plan · no enacted replacement located in reviewed BMA sources</span></div></aside>
    </div>
    <footer className="bottom-bar"><div className="design-tabs"><span className="eyebrow">SCENARIOS</span><button className={view==='site'?'current':''} onClick={()=>selectView('site')}>Existing site</button><button className={view==='envelope'?'current':''} onClick={()=>selectView('envelope')}>Buildable envelope</button><button className={view==='garden'?'current':''} onClick={()=>selectView('garden')}><span className="tab-dot teal"/> Garden Residence</button><button className={view==='stepped'?'current':''} onClick={()=>selectView('stepped')}><span className="tab-dot blue"/> Stepped Residence</button></div><div className="bottom-right"><span>Updated just now</span><button className="compare-btn" disabled={!garden && !stepped} onClick={()=>setShowCompare(true)}>Compare designs <ArrowUpRight size={14}/></button></div></footer>
    {showCompare&&<div className="source-modal" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setShowCompare(false)}}><section className="compare-card" role="dialog" aria-modal="true" aria-labelledby="compare-title"><button className="source-close" aria-label="Close comparison" onClick={()=>setShowCompare(false)}>×</button><div className="eyebrow">SCENARIO COMPARISON</div><h2 id="compare-title">Garden and Stepped concepts</h2><div className="comparison-geometry"><PlanPreview title="Garden Residence" candidate={garden??null} plot={plot} accent="#168779"/><PlanPreview title="Stepped Residence" candidate={stepped??null} plot={plot} accent="#577aa0"/></div><table><thead><tr><th>Metric</th><th>Garden Residence</th><th>Stepped Residence</th></tr></thead><tbody>{compareRows.map(([label,g,s])=><tr key={label}><th>{label}</th><td>{g}</td><td>{s}</td></tr>)}</tbody></table><div className="comparison-checks">{[ ['Garden',gardenChecks], ['Stepped',steppedChecks] ].map(([name,checks])=><section key={String(name)}><strong>{String(name)} checks</strong>{Array.isArray(checks) && checks.map(c=><div key={c.id}>{c.id} · {c.status} · {String(c.actual)} / {String(c.required)} {c.unit}<p>{c.explanation}</p></div>)}</section>)}</div><p>Indicative geometry and floor-area estimates. Open-space qualification and other review items still require confirmation.</p></section></div>}
    {error&&<div className="toast" role="status">{error}<button onClick={()=>setError('')}>×</button></div>}
    {showSources&&<div className="source-modal" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setShowSources(false)}}><section className="source-card" role="dialog" aria-modal="true" aria-labelledby="sources-title"><button className="source-close" aria-label="Close sources" onClick={()=>setShowSources(false)}>×</button><div className="eyebrow">LEGAL BASIS & DATA</div><h2 id="sources-title">Sources and status</h2><p><b>Bangkok Comprehensive Plan B.E. 2556 (2013)</b> — Section 12 sets Y.5 FAR 4.0 and OSR 7.5%; the neighboring Y.6 class uses 4.5 and 6.5%. Parcel zoning is still user supplied.</p><a href="https://webportal.bangkok.go.th/public/user_files_editor/76/law/y10.pdf" target="_blank">Official regulation (Thai) ↗</a><p><b>Ministerial Regulation No. 55 B.E. 2543</b> — building requirements. This model implements only a subset and flags unresolved checks.</p><a href="https://webportal.bangkok.go.th/public/user_files_editor/95/ITA2566/O4/CI/ci-11.pdf" target="_blank">Bangkok-hosted text (Thai) ↗</a><p><b>Geography:</b> Cached OSM neighbourhood extract with 326 real building footprints. This extract has no mapped heights; displayed context heights are estimates. OSM raster tiles show street context.</p><a href="https://www.openstreetmap.org/copyright" target="_blank">OSM attribution and license ↗</a><p className="draft-note">BMA posted the fourth-revision draft for public review from 10 August to 9 November 2026. It is not applied as enacted law. <a href="https://webportal.bangkok.go.th/cpud/page/sub/18974/-/0/info/541082" target="_blank" rel="noreferrer">BMA draft notice ↗</a> No enacted Y.5 change was located in reviewed official sources as of 15 December 2026. Verify current zoning and amendments with BMA before relying on results.</p></section></div>}
  </main>
}

function Metric({label,value,unit}:{label:string;value:string;unit:string}) { return <div className="metric"><span>{label}</span><strong>{value}<small>{unit}</small></strong></div> }

function PlanPreview({title,candidate,plot,accent}:{title:string;candidate:Candidate|null;plot:Plot;accent:string}) {
  const plotRing=toMetric(plot.geometry.coordinates)[0]
  const minX=Math.min(...plotRing.map(p=>p[0])),maxX=Math.max(...plotRing.map(p=>p[0]))
  const minY=Math.min(...plotRing.map(p=>p[1])),maxY=Math.max(...plotRing.map(p=>p[1]))
  const width=170,height=126,pad=10,scale=Math.min((width-pad*2)/(maxX-minX),(height-pad*2)/(maxY-minY))
  const project=(x:number,y:number)=>[width/2+(x-(minX+maxX)/2)*scale,height/2-(y-(minY+maxY)/2)*scale]
  const polygons=candidate?.floors.flatMap(floor=>floor.type==='Polygon'?[floor.coordinates]:floor.coordinates)??[]
  const paths=polygons.map((poly,i)=>{
    const ring=toMetric([poly[0]])[0]
    const d=ring.map((p,n)=>{const [x,y]=project(p[0],p[1]);return `${n?'L':'M'}${x.toFixed(1)},${y.toFixed(1)}`}).join(' ')+' Z'
    return <path key={i} d={d} fill={accent} fillOpacity={.16+(i%5)*.045} stroke={accent} strokeWidth="1.2"/>
  })
  return <div className="plan-preview"><strong>{title}</strong>{candidate?<><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title} floor plate footprints at common plot scale`}><path d={plotRing.map((p,i)=>{const [x,y]=project(p[0],p[1]);return `${i?'L':'M'}${x},${y}`}).join(' ')+' Z'} fill="none" stroke="#aab5af" strokeDasharray="3 3"/>{paths}</svg><span>{candidate.floors.length} floor outlines · {candidate.areas.map(a=>Math.round(a)).join(' / ')} m²</span></>:<span>No feasible option</span>}</div>
}

export default App
