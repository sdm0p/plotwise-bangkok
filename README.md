# PlotWise Bangkok

PlotWise is an interactive preliminary feasibility and massing tool for user-supplied Bangkok plots in the assumed Y.5 zone. Draw or edit a boundary, select a frontage and residential type, and compare measured 3D concepts with a rule checklist. The example boundary and zoning are illustrative.

Source repository: [sdm0p/plotwise-bangkok](https://github.com/sdm0p/plotwise-bangkok).

## Run locally

Install Node.js 20.19+ or 22.12+ and npm. From the project directory in PowerShell, run

~~~powershell
npm.cmd ci
npm.cmd run dev
~~~

Open the URL printed by Vite. For a production preview, run

~~~powershell
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1
~~~

Open the printed preview URL. The app requires WebGL for the 3D map. No API key is required. Cached OpenStreetMap features provide local context. The optional Street map uses network tiles.

## Verify

~~~powershell
npm.cmd test
npm.cmd run lint
npx.cmd tsc -b --pretty false
npm.cmd run build
npm.cmd test -- src/engine.extended.test.ts
~~~

With the preview running on port 4173, set BROWSER_EXECUTABLE to an installed Chromium executable if necessary and run `npm.cmd run test:browser`. See [testing](docs/TESTING.md) for details.

## Deployment

The output is the static `dist` directory. Configure a static host to run `npm ci` and `npm run build` and serve `dist` at the origin root. The cached GeoJSON is requested from the origin root. Review OSM attribution and tile usage before publishing. Release and deployment verification are recorded in [the release report](docs/RELEASE.md).

## Scope and sources

React, TypeScript and Vite provide the interface. MapLibre renders the same GeoJSON used by the metric geometry engine, which uses proj4, Turf and polygon-clipping. The tool models a straight frontage and schematic massing. It does not establish legal zoning, survey boundaries, permission, qualifying planting, access, parking, fire design or structural feasibility. Some sites support fewer than two concepts. Review is required for site-specific legal conditions.

See [requirements](docs/REQUIREMENTS_MATRIX.md), [regulations](docs/REGULATIONS.md), [assumptions](docs/ASSUMPTIONS.md), [data sources](docs/DATA_SOURCES.md), [architecture](docs/ARCHITECTURE.md), [final audit](docs/FINAL_AUDIT.md), and [submission checklist](docs/SUBMISSION_CHECKLIST.md). Map data © OpenStreetMap contributors, licensed under ODbL.

The deterministic feasibility replay explains the one- and zero-concept outcomes in [GEOMETRY_REPLAY.md](docs/GEOMETRY_REPLAY.md). The 30 m² minimum plate is an engineering heuristic.
