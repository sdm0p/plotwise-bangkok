import { chromium, firefox, webkit } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173'
const engineName = process.env.BROWSER_ENGINE || 'chromium'
const engines = { chromium, firefox, webkit }
const browserType = engines[engineName]
if (!browserType) throw new Error('BROWSER_ENGINE must be chromium, firefox or webkit')
const browser = await browserType.launch({
  headless: true,
  ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}),
  ...(engineName === 'chromium' ? { args: ['--no-sandbox'] } : {}),
})
const evidence = process.env.EVIDENCE_DIR || 'qa/evidence/final'
await mkdir(evidence, { recursive: true })
const results = []
const errors = []
const externalTileErrors = []
const sizes = [[1920,1080],[1440,900],[1366,768],[1280,720],[1024,768],[768,1024],[390,844],[360,800]]
const screenshot = async (page, name) => {
  // Allow MapLibre's worker and extrusion layers to render after each interaction.
  await page.waitForTimeout(1000)
  await page.screenshot({ path: `${evidence}/${name}.png`, fullPage: true })
}
const button = (page, name) => page.getByRole('button', { name, exact: true })
const run = async (name, fn) => {
  try { await fn(); results.push({ name, status: 'PASS' }) }
  catch (error) { results.push({ name, status: 'FAIL', error: String(error) }) }
}
const page = await browser.newPage({ viewport: { width:1440, height:900 } })
page.on('pageerror', error => errors.push(String(error)))
page.on('console', msg => {
  if (msg.type() !== 'error') return
  const text=msg.text(), url=msg.location().url
  if (url.startsWith('https://tile.openstreetmap.org/') || text.includes('https://tile.openstreetmap.org/')) {
    externalTileErrors.push({url, message:text})
  } else errors.push(text)
})
try {
  await run('production initial load and cached context', async () => {
    await page.goto(baseURL, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelector('.map-state')?.textContent?.includes('Cached OSM'), null, { timeout: 30000 })
    assert.match(await page.locator('.map-state').innerText(), /326 buildings/)
    await screenshot(page, '01-default-desktop')
    await page.getByTitle('Zoom out').first().click()
    await page.getByTitle('Zoom out').first().click()
    await screenshot(page, '19-real-neighborhood')
    await page.getByTitle('Reset camera').click()
    await page.waitForTimeout(600)
    await button(page,'Fit plot').click()
    await page.waitForTimeout(600)
    await screenshot(page, '02-garden')
  })
  await run('concepts and envelope', async () => {
    await button(page,'Stepped').click()
    await screenshot(page, '03-stepped')
    await button(page,'Envelope').click()
    await screenshot(page, '04-envelope')
    await button(page,'Garden').click()
    await page.getByLabel('Envelope overlay').check()
    await screenshot(page, '05-envelope-with-concept')
    await page.getByLabel('Envelope overlay').uncheck()
    await page.getByLabel('Dimensions').check()
    await screenshot(page, '09-setback-dimensions')
    await page.getByLabel('Dimensions').uncheck()
    await page.getByTitle('Reset camera').click()
  })
  await run('rule highlights and verdict', async () => {
    await button(page,'Fit plot').click()
    await page.waitForTimeout(600)
    await page.getByRole('button',{name:'Highlight Road height plane'}).click()
    await screenshot(page, '10-road-height-plane')
    await page.getByRole('button',{name:'Highlight Residential open space'}).click()
    await screenshot(page, '11-open-space')
    await page.getByRole('button',{name:'Highlight Residential open space'}).click()
    await page.locator('.right-panel').evaluate(el=>{el.scrollTop=450})
    await screenshot(page, '13-compliance-checklist')
    await page.locator('.right-panel').evaluate(el=>{el.scrollTop=0})
    assert.ok(!(await page.locator('.review-foot').innerText()).includes('Passes all modeled checks'))
    await page.getByTitle('Reset camera').click()
  })
  await run('presets and inputs update', async () => {
    await button(page,'L-shaped').click()
    await screenshot(page, '06-l-shaped')
    assert.match(await page.locator('.review-foot').innerText(), /Feasible under modeled assumptions|Revision required|unavailable|cannot|Additional information required/i)
    await page.locator('#building-type').selectOption('house')
    await button(page,'Stepped').click()
    await page.locator('#frontage-edge').selectOption('1')
    await page.locator('#road-width').press('Home')
    await page.locator('#road-width').press('ArrowRight')
    await page.locator('#floor-height').press('Home')
    await button(page,'Trapezoid').click()
    await screenshot(page, '07-trapezoid')
    await button(page,'Reset').click()
  })
  await run('compare and sources keyboard navigation', async () => {
    await button(page,'Compare designs').click()
    const dialog=page.getByRole('dialog', { name: /Garden and Stepped concepts/ })
    await dialog.waitFor()
    await screenshot(page, '12-comparison')
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'detached'})
    await button(page,'Sources').click()
    await page.getByRole('dialog',{name:/Sources and status/}).waitFor()
    await screenshot(page, '20-regulatory-sources')
    await page.keyboard.press('Escape')
  })
  await run('draw invalid boundary and cancel', async () => {
    await button(page,'Draw plot').click()
    const box=await page.locator('.map-canvas').boundingBox()
    assert.ok(box)
    const x=box.x+box.width*.5, y=box.y+box.height*.45
    for(const [dx,dy] of [[-70,-50],[70,-50],[70,50],[-70,50],[100,-80]]) {
      await page.mouse.click(x+dx,y+dy)
    }
    await screenshot(page, '14-invalid-drawing')
    const finish=button(page,'Finish boundary')
    assert.ok(await finish.isDisabled(), 'Invalid draft must not be finishable')
    await button(page,'Undo').click()
    assert.ok(await finish.isEnabled(), 'Undo should restore valid draft')
    await button(page,'Clear').click()
    assert.ok(await finish.isDisabled())
    await button(page,'Cancel').click()
  })
  await run('custom concave boundary and valid finish', async () => {
    await button(page,'Draw plot').click()
    const box=await page.locator('.map-canvas').boundingBox()
    assert.ok(box)
    const x=box.x+box.width*.5, y=box.y+box.height*.45
    for(const [dx,dy] of [[-80,-60],[80,-60],[80,0],[0,0],[0,60],[-80,60]]) await page.mouse.click(x+dx,y+dy)
    const finish=button(page,'Finish boundary')
    assert.ok(await finish.isEnabled(), 'Concave draft should be valid')
    await finish.click()
    await screenshot(page, '08-custom-concave-plot')
    await button(page,'Reset').click()
  })
  await run('vertex drag and rollback', async () => {
    await button(page,'Reset').click()
    await button(page,'Reset camera').click()
    await page.waitForTimeout(700)
    const markers=page.locator('.vertex-handle')
    const a=await markers.nth(0).boundingBox(), b=await markers.nth(1).boundingBox()
    const c=await markers.nth(2).boundingBox(), d=await markers.nth(3).boundingBox()
    assert.ok(a && b && c && d)
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2)
    await page.mouse.down()
    const ax=a.x+a.width/2, ay=a.y+a.height/2
    const midX=(c.x+c.width/2+d.x+d.width/2)/2, midY=(c.y+c.height/2+d.y+d.height/2)/2
    await page.mouse.move(ax+1.6*(midX-ax),ay+1.6*(midY-ay),{steps:12})
    await page.mouse.up()
    await page.waitForTimeout(300)
    assert.ok(await page.locator('.toast').count(), 'Self-intersecting drag should show validation error')
    const restored=await markers.nth(1).boundingBox()
    assert.ok(restored && Math.abs(restored.x-b.x)<3 && Math.abs(restored.y-b.y)<3, 'Invalid vertex must return to its original position')
    await button(page,'Reset').click()
  })
  await run('small plot has honest unavailable concepts', async () => {
    await button(page,'Draw plot').click()
    const box=await page.locator('.map-canvas').boundingBox()
    assert.ok(box)
    const x=box.x+box.width*.5, y=box.y+box.height*.45
    for(const [dx,dy] of [[-13,-10],[13,-10],[13,10],[-13,10]]) await page.mouse.click(x+dx,y+dy)
    const finish=button(page,'Finish boundary')
    assert.ok(await finish.isEnabled(), 'Small parcel draft must be valid before testing infeasibility')
    await finish.click()
    await screenshot(page, '15-no-feasible-concept')
    assert.match(await page.locator('.design-summary').innerText(), /unavailable/i)
    await button(page,'Reset').click()
  })
  for(const [width,height] of sizes) {
    await run(`viewport ${width}x${height}`, async () => {
      await page.setViewportSize({width,height})
      await page.waitForTimeout(250)
      const dimensions=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}))
      assert.equal(dimensions.scroll, dimensions.width)
      if(width===390) await screenshot(page,'16-mobile')
      if(width===768) await screenshot(page,'17-tablet')
      if(width===1366) await screenshot(page,'18-laptop')
    })
  }
  await run('cached context failure fallback', async () => {
    const fallback=await browser.newPage({viewport:{width:1440,height:900}})
    await fallback.route('**/bangkok-context.geojson',route=>route.abort())
    await fallback.goto(baseURL,{waitUntil:'domcontentloaded'})
    await fallback.waitForFunction(()=>/Cached neighbourhood unavailable|Cached neighbourhood context could not load/.test(document.querySelector('.map-state')?.textContent ?? ''),null,{timeout:30000})
    assert.ok(await fallback.getByRole('heading',{name:'Development potential'}).isVisible())
    await fallback.close()
  })
  await run('optional street map failure fallback', async () => {
    const fallback=await browser.newPage({viewport:{width:1440,height:900}})
    await fallback.route('https://tile.openstreetmap.org/**',route=>route.abort())
    await fallback.goto(baseURL,{waitUntil:'domcontentloaded'})
    await fallback.waitForFunction(()=>document.querySelector('.map-state')?.textContent?.includes('Cached OSM'),null,{timeout:30000})
    await fallback.getByLabel('Street map').check()
    await fallback.waitForFunction(()=>document.querySelector('.map-state')?.textContent?.includes('Basemap tiles unavailable'),null,{timeout:30000})
    assert.ok(await fallback.getByRole('heading',{name:'Development potential'}).isVisible())
    await fallback.close()
  })
  await run('WebGL unavailable fallback', async () => {
    const fallback=await browser.newPage({viewport:{width:1440,height:900}})
    await fallback.addInitScript(()=>{
      const getContext=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(type,...args) {
        if(['webgl','webgl2','experimental-webgl'].includes(type)) return null
        return getContext.call(this,type,...args)
      }
    })
    await fallback.goto(baseURL,{waitUntil:'domcontentloaded'})
    await fallback.waitForFunction(()=>document.querySelector('.map-state')?.textContent?.includes('WebGL map unavailable'),null,{timeout:30000})
    assert.ok(await fallback.getByRole('heading',{name:'Development potential'}).isVisible())
    await fallback.setViewportSize({width:390,height:844})
    assert.ok(await fallback.locator('.map-state').isVisible(), 'Map failure must be visible on mobile')
    await fallback.close()
  })
  await run('no unexpected browser errors', async()=>assert.deepEqual(errors,[]))
} finally {
  await browser.close()
  await writeFile(`${evidence}/browser-results.json`,JSON.stringify({baseURL,engineName,results,errors,externalTileErrors},null,2))
}
console.log(JSON.stringify({results,errors,externalTileErrorCount:externalTileErrors.length},null,2))
if(results.some(result=>result.status==='FAIL')) process.exitCode=1
