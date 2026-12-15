import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const url = process.env.BASE_URL || 'http://127.0.0.1:4187'
const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}), args: ['--no-sandbox'] })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await context.newPage()
const errors = [], checks = []
page.on('pageerror', e => errors.push(String(e)))
page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
const button = name => page.getByRole('button', { name, exact: true })
const cached = () => page.waitForFunction(() => document.querySelector('.map-state')?.textContent?.includes('Cached OSM'))
const check = async (name, fn) => { await fn(); checks.push(name) }
try {
  await check('first load and cached context', async () => { await page.goto(url); await cached() })
  await check('hard refresh with cache disabled', async () => {
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await page.reload({ waitUntil: 'domcontentloaded' }); await cached(); await cdp.detach()
  })
  await check('first and second draft points visible, crossing blocked, undo and cancel', async () => {
    await button('Draw plot').click()
    const box = await page.locator('.map-canvas').boundingBox(); assert.ok(box)
    const x = box.x + box.width * .5, y = box.y + box.height * .45
    await page.mouse.click(x-70,y-50)
    await page.waitForFunction(() => !!document.querySelector('.draft-point'))
    await page.mouse.click(x+70,y-50)
    await page.waitForFunction(() => document.querySelectorAll('.draft-point').length === 2)
    for (const [dx,dy] of [[70,50],[-70,50],[100,-80]]) await page.mouse.click(x+dx,y+dy)
    assert.ok(await button('Finish boundary').isDisabled())
    await button('Undo').click(); assert.ok(await button('Finish boundary').isEnabled())
    await button('Cancel').click()
  })
  await check('detached garden and envelope, L-shaped both types', async () => {
    await page.locator('#building-type').selectOption('house'); await button('Garden').click()
    const garden = await page.locator('.design-summary').innerText()
    await button('Envelope').click(); await page.getByLabel('Envelope overlay').check()
    await button('Garden').click(); assert.equal(await page.locator('.design-summary').innerText(), garden)
    await page.getByLabel('Envelope overlay').uncheck()
    await button('L-shaped').click(); await page.locator('#building-type').selectOption('collective')
    const collective = await page.locator('.metric-grid').innerText()
    await page.locator('#building-type').selectOption('house')
    assert.notEqual(await page.locator('.metric-grid').innerText(), collective)
    await page.locator('#frontage-edge').selectOption('1')
    await page.locator('#road-width').press('ArrowRight')
  })
  await check('distinct concepts and individual checks', async () => {
    await button('Reset').click(); await button('Garden').click()
    const garden = await page.locator('.design-summary').innerText()
    await button('Stepped').click(); assert.notEqual(await page.locator('.design-summary').innerText(), garden)
    await button('Compare designs').click()
    const dialog = page.getByRole('dialog'); await dialog.waitFor()
    assert.match(await dialog.innerText(), /Garden checks/); assert.match(await dialog.innerText(), /Stepped checks/)
    await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' })
  })
  await check('mobile layout and attribution', async () => {
    await page.setViewportSize({width:390,height:844})
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
    assert.match(await page.locator('.map-attribution').innerText(), /OpenStreetMap/)
  })
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ url, checks, errors }, null, 2))
  if (process.env.SMOKE_OUTPUT) {
    await mkdir(process.env.SMOKE_OUTPUT, {recursive:true})
    await writeFile(`${process.env.SMOKE_OUTPUT}/smoke.json`, JSON.stringify({ url, checks, errors }, null, 2))
  }
} finally { await browser.close() }
