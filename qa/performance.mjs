import { chromium } from 'playwright-core'
import { writeFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'

const browser = await chromium.launch({
  headless: true,
  ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}),
  args: ['--no-sandbox'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const start = performance.now()
  await page.goto(process.env.BASE_URL || 'http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.querySelector('.map-state')?.textContent?.includes('Cached OSM'))
  const cachedContextMs = performance.now() - start
  const interactions = []
  for (let i = 0; i < 12; i++) {
    const before = performance.now()
    await page.locator('#building-type').selectOption(i % 2 ? 'collective' : 'house')
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    interactions.push(performance.now() - before)
  }
  const sorted = [...interactions].sort((a, b) => a - b)
  const result = {
    viewport: '1440x900',
    browser: browser.version(),
    cachedContextMs,
    interactionMs: interactions,
    interactionMedianMs: (sorted[5] + sorted[6]) / 2,
    interactionP95Ms: sorted[11],
    method: 'Headless local preview. Interaction time includes Playwright selection and two animation frames. Hardware and concurrent load affect results.',
  }
  await writeFile('qa/evidence/final/performance.json', JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result, null, 2))
} finally {
  await browser.close()
}
