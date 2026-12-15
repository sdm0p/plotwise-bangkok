# Testing

## Local checks

~~~powershell
npm.cmd ci
npm.cmd test
npm.cmd run lint
npx.cmd tsc -b --pretty false
npm.cmd run build
npm.cmd test -- src/engine.extended.test.ts
npm.cmd run preview -- --host 127.0.0.1
~~~

In a second PowerShell window, with a Chromium installation available

~~~powershell
$env:BROWSER_EXECUTABLE = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm.cmd run test:browser
~~~

Set BASE_URL to override the default http://127.0.0.1:4173. The script uses playwright-core and an installed browser. BROWSER_ENGINE can select chromium, firefox or webkit when compatible binaries are installed. Browser runs overwrite the final evidence files. Chromium was verified in this environment. Firefox and WebKit were installed with Playwright Core and verified separately.

## Coverage

The full suite includes geometry, adversarial, scenario, validation and demonstration checks. The extended suite generates 500 deterministic inputs. It evaluates 400 valid plots and rejects 100 intentionally invalid plots. The observed candidate counts were 54 zero, 6 one and 340 two, with zero invalid candidates and zero exceptions in the final run. The suite asserts non-vacuous candidate availability and tests hand-calculated rectangle areas.

Production Chromium checks cover eight sizes from 1920 × 1080 through 360 × 800. They exercise concepts, envelopes, highlights, inputs, drawing, invalid drafts, vertex rollback, comparison, keyboard navigation and unavailable concepts. Simulated context, tile and WebGL failures exercise fallback behavior. Results and screenshots are in `qa/evidence/final/`.

The scenario test writes actual measurements and per-edge checks to `qa/evidence/final/scenarios.json`. Browser results are in `qa/evidence/final/browser-results.json`. The full test suite also runs the extended tests. Tests use bounded samples and do not prove correctness for every possible polygon.

## Performance

Geometry timings in scenarios.json are local elapsed measurements for generation and evaluation. They vary by machine and run. The production build reports a large-chunk warning for the lazy MapView and worker. Browser interaction checks establish functional behavior on the test machine. Representative laptop frame-rate and slow-network profiling remain open.

Final full suite: 48 tests passed across seven files. The production Chromium run passed 21/21 checks with zero unexpected errors. An independent Edge review verified pointer hit testing at five viewport sizes. Extended counts are saved in [extended-counts.json](../qa/evidence/final/extended-counts.json).

## Additional browser engines

~~~powershell
npx.cmd playwright-core install firefox webkit
$env:BROWSER_EXECUTABLE = ''
$env:BROWSER_ENGINE = 'firefox'
$env:EVIDENCE_DIR = 'qa/evidence/firefox'
npm.cmd run test:browser
$env:BROWSER_ENGINE = 'webkit'
$env:EVIDENCE_DIR = 'qa/evidence/webkit'
npm.cmd run test:browser
~~~

Both engines passed 21/21 checks with zero unexpected errors in the observed runs. Their results are in [Firefox](../qa/evidence/firefox/browser-results.json) and [WebKit](../qa/evidence/webkit/browser-results.json). Clear BROWSER_ENGINE and EVIDENCE_DIR before running the default Chromium command again.

## Local interaction profiling

With the preview running and BROWSER_EXECUTABLE set to Chromium, run `node qa/performance.mjs`. It measures time to cached context and 12 type changes through two animation frames. Results are saved in [performance.json](../qa/evidence/final/performance.json). These timings include browser automation overhead and do not establish laptop frame-rate guarantees.

