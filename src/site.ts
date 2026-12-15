import { makePlot, toMetric, toWgs } from './engine'

// Illustrative site beside a mapped residential road. These are not parcel
// survey coordinates. The orientation follows the mapped road segment.
export const demoCenter: [number, number] = [100.54977123182317, 13.894975837445546]
export const demoZoom = 18.3
const frontageStart: [number, number] = [100.54969064811314, 13.894836201549072]
const frontageEnd: [number, number] = [100.54980978760908, 13.894820027523949]

export function demoPlot(w: number, h: number, shape: 'rect'|'l'|'trapezoid' = 'rect') {
  const [center, start, end] = toMetric([[demoCenter, frontageStart, frontageEnd]])[0]
  const dx=end[0]-start[0], dy=end[1]-start[1], length=Math.hypot(dx,dy)
  const ux=dx/length, uy=dy/length
  const x=w/2, y=h/2
  const points=shape==='l'?[[-x,-y],[-x/3,-y],[-x/3,0],[x,0],[x,y],[-x,y]]
    :shape==='trapezoid'?[[-x,-y],[x,-y],[x*.7,y],[-x*.7,y]]
    :[[-x,-y],[x,-y],[x,y],[-x,y]]
  const projected=points.map(([a,b])=>[center[0]+ux*a-uy*b,center[1]+uy*a+ux*b])
  return makePlot(toWgs([projected])[0])
}
