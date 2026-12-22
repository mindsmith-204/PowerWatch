# PowerWatch 1.0

PowerWatch is a web-based electricity reliability monitoring platform prototype for Ghana. It helps communities, planners, and operators make outages and power-quality problems visible by combining **community reports**, **manual/simulated voltage readings**, a **live reliability map**, an **incident tracker**, and an **analytics dashboard**.

> **Pilot area (V1):** Kumasi Metropolitan, Ashanti Region (10 communities: Adum, Ahodwo, Asokwa, Atonsu, Ayeduase, Bantama, Kotei, Nhyiaeso, Suame, Tafo).

![PowerWatch dashboard](docs/screenshots/01-dashboard.png)

## What the prototype delivers

The build covers the five core PowerWatch 1.0 features requested in the project brief:

1. **Outage reporting**
   - Community members can report an outage with community/location, start time, description, optional reporter name, and restoration status.
   - Submissions are validated and stored as incidents.

2. **Voltage reporting (manual / simulated)**
   - Manual voltage readings can be submitted by community/location, voltage (V), measurement time, and notes.
   - Readings outside the configured safe band are automatically flagged (low / high / normal).
   - A **“Simulate sensor reading”** action generates a realistic reading from a configured pilot sensor station.
   - The UI includes a safety note: *no electrical wiring or unsafe meter connection is required*.

3. **Interactive community reliability map**
   - Leaflet + OpenStreetMap map of the pilot area.
   - Outage hotspots, abnormal community voltage reports, and verified sensor stations are shown as separate layers.
   - Community pulse list summarizes reliability score, outages, open incidents, and voltage status.
   - **Data-source labels are explicit:** community reports are shown as *unverified*, while sensor readings are shown as *verified sensor measurement (simulated)*.

4. **Incident tracking**
   - Every outage report becomes a trackable incident.
   - Status workflow: **Reported → Under investigation → Resolved** (with reopen support).
   - Investigation/resolution notes, report timestamp, resolution timestamp, and computed duration are recorded and shown in a timeline.

5. **Analytics dashboard**
   - KPI summary: total outages, affected communities, average outage duration, and voltage abnormalities.
   - Charts: outage trend, incident status mix, outages by community.
   - Recurring-problem communities, recent incidents, and a voltage watch panel.
   - Period filters (7 / 30 / 90 days) recalculate the view.

## Screenshots

| Reliability map | Incident tracker |
|---|---|
| ![Map](docs/screenshots/08-map-popup.png) | ![Incident resolved](docs/screenshots/04-incident-resolved.png) |

| Voltage monitor | Mobile view |
|---|---|
| ![Voltage monitor](docs/screenshots/06-voltage-manual.png) | ![Mobile dashboard](docs/screenshots/mobile-dashboard.png) |

More screenshots: [`docs/screenshots/`](docs/screenshots/) (desktop + mobile).

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, React Router, Chart.js (`react-chartjs-2`), Leaflet / react-leaflet-free Leaflet integration, Lucide icons.
- **Backend:** Node.js, Express 5.
- **Database:** SQLite via Node's built-in `node:sqlite` (`DatabaseSync`) — zero external DB service required for the prototype. The database is created and seeded automatically on first run.
- **Map tiles:** OpenStreetMap.
- **Fonts:** Plus Jakarta Sans (headings) + Inter (UI), bundled locally via `@fontsource-variable`.

## Project structure

```text
powerwatch/
├── server/                 # Express API + SQLite data layer
│   ├── index.js            # API routes, validation, static serving
│   ├── db.js               # DB connection/bootstrap
│   ├── schema.js           # SQLite schema
│   ├── analytics.js        # Metrics, classification, map/dashboard rollups
│   └── seed.js             # Deterministic Kumasi pilot demo data
├── src/                    # React frontend
│   ├── components/         # Layout, map, drawer, UI primitives, toasts
│   ├── pages/              # Dashboard, Map, Report, Voltage, Incidents, Settings
│   ├── lib/                # API client, formatting, chart setup
│   └── styles/             # Modular CSS design system
├── public/                 # Favicon/static assets
├── docs/
│   ├── screenshots/        # Demo screenshots (desktop + mobile)
│   └── powerwatch-demo.mp4 # Short demo video
├── data/                   # Local SQLite DB (generated, gitignored)
├── index.html
├── vite.config.ts
└── package.json
```

## Getting started

### Prerequisites

- **Node.js 22+** (tested with Node 24; uses built-in `node:sqlite`).
- npm.

### Install

```bash
npm install
```

### Run in development (recommended)

Starts the API (with watch) and the Vite frontend together:

```bash
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:3001 (Vite proxies `/api` to the API)

> **Windows PowerShell note:** if script execution blocks `npm`, use `npm.cmd` (e.g. `npm.cmd run dev`).

### Run production build

```bash
npm run build
npm start
```

Then open http://localhost:3001 (Express serves the built frontend and the API).

### Reset demo data

```bash
npm run seed
```

This recreates the SQLite database with the deterministic Kumasi pilot dataset. You can also reset from **Settings → Reset demo data** in the app.

## Available scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Run API + Vite dev server together |
| `npm run dev:server` | Run API only (`node --watch server/index.js`) |
| `npm run dev:web` | Run Vite only |
| `npm run build` | Type-check and build the frontend |
| `npm start` | Run the production server (serves `dist/` + API) |
| `npm run seed` | Reset and reseed demo data |
| `npm run preview` | Preview the Vite production build |

## API overview

Base URL: `/api`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Health check |
| GET | `/api/communities` | Pilot communities |
| GET | `/api/dashboard?days=30` | Dashboard summary, trends, rankings, recent incidents |
| GET | `/api/map?days=30` | Map hotspots, sensor markers, manual abnormal reports |
| GET | `/api/outages` | List outage incidents (filters: `status`, `communityId`, `q`, `days`, `limit`) |
| GET | `/api/outages/:id` | Incident detail |
| POST | `/api/outages` | Create outage report |
| PATCH | `/api/outages/:id/status` | Update incident status (`Reported` / `Under investigation` / `Resolved`) + note |
| GET | `/api/voltage` | Voltage readings (filters: `communityId`, `source`, `flagged`, `days`, `limit`) |
| POST | `/api/voltage` | Submit a manual voltage reading |
| POST | `/api/voltage/simulate` | Generate a simulated sensor reading |
| GET | `/api/settings` | Current thresholds/settings |
| PUT | `/api/settings` | Update thresholds/settings |
| GET | `/api/export` | JSON export of settings, communities, outages, readings |
| POST | `/api/demo/reset` | Reset demo dataset |

## Data model (SQLite)

- **communities** — pilot communities (name, district, coordinates, population, optional sensor device id).
- **outage_reports** — outage incidents (community, started/reported/resolved timestamps, status, description, reporter, notes).
- **voltage_readings** — voltage measurements (community, voltage, measured time, source `manual|sensor`, device id, notes).
- **settings** — configurable thresholds (nominal/low/high voltage, recurring threshold/window).

## Methodology and data-source labels

PowerWatch is designed to be transparent about evidence quality:

- **Community-reported data (unverified):** outage reports and manual voltage entries are citizen-submitted. They are valuable signals but are not treated as instrument-verified measurements.
- **Verified sensor measurements (simulated):** sensor readings are generated for the prototype to demonstrate the future IoT integration path. They are clearly labeled as *verified sensor measurement (simulated)* in the UI and API.
- **Voltage classification:** readings are flagged as `low`, `normal`, or `high` using configurable limits (defaults: nominal 230 V, acceptable band 207–253 V).
- **Recurring problem detection:** a community is flagged as recurring when it reaches the configured report threshold within the configured window (defaults: 3 reports in 30 days).
- **Reliability score:** a 0–100 score per community combines outage frequency, average outage duration, abnormal-voltage rate, and open incidents (higher is better). It is a decision-support indicator, not a regulatory metric.

## Demo data

The seeded dataset represents realistic pilot activity for Kumasi Metropolitan:

- 10 communities, 7 simulated sensor stations (`PW-KUM-01` … `PW-KUM-07`).
- 50 outage reports across the pilot area (39 within the last 30 days; mix of Reported / Under investigation / Resolved).
- 809 voltage readings (sensor time-series + manual community reports), including normal, low, and high examples.
- Recurring/outage hotspots (e.g., Suame, Bantama, Ayeduase, Tafo, Asokwa) to make dashboard and map insights meaningful.

## Verification

An automated end-to-end smoke test (headless Edge via CDP) was run against the running app on 2026-12-22. It covered:

- seeded baseline counts and dashboard/chart rendering,
- outage report submission and deep-link into tracker,
- incident lifecycle (`Reported → Under investigation → Resolved → Reopened`) with timestamps/duration/notes,
- manual voltage validation/flagging, simulated sensor reading, and log filtering/pagination,
- map layers/popups (hotspots, recurring pulse, unverified reports, verified sensors),
- settings validation/save/recompute and demo reset,
- 404 route, JSON export, 360–1440px responsive overflow audit, and mobile screenshots.

Result: **38/38 checks passed** (see `docs/e2e-results.json`).

## Limitations / next steps

- **Prototype scope:** single pilot area, no authentication/roles, no real utility SCADA/MDMS integration.
- **Simulated sensors:** sensor readings are simulated for V1; production would ingest real IoT meter/transformer telemetry.
- **SQLite:** appropriate for a local pilot/demo; production should move to PostgreSQL/Supabase with migrations and auth.
- **No background jobs/notifications:** status updates are manual; future versions can add alerts, SMS/WhatsApp intake, and assignment workflows.
- **Map tiles require internet access** (OpenStreetMap tile servers).

## Deliverables checklist

- [x] Working PowerWatch web application
- [x] Outage reporting interface
- [x] Voltage reporting interface
- [x] Interactive community reliability map
- [x] Incident tracking system
- [x] Analytics dashboard
- [x] Sample data demonstrating the system
- [x] Short demo video (`docs/powerwatch-demo.mp4`)
- [ ] GitHub repository published under your account (source is ready; push commands below)

## Publish to GitHub (manual)

This environment does not have GitHub CLI authentication. After creating an empty repo on GitHub, run:

```bash
git init
git add .
git commit -m "feat: build PowerWatch 1.0 pilot prototype"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

If you want me to use a specific repo name/owner, share it and I can prepare the exact commands.

## Demo video

A short demo video is included at [`docs/powerwatch-demo.mp4`](docs/powerwatch-demo.mp4), assembled from real prototype screenshots (dashboard, outage reporting, incident lifecycle, voltage monitoring, map, mobile view).

For a live narrated walkthrough, run `npm run dev` and record the flow: Dashboard → Report outage → Track incident → Voltage reading/simulation → Map layers → Settings.

---

Built for the PowerWatch Ghana electricity reliability pilot (V1 prototype).
