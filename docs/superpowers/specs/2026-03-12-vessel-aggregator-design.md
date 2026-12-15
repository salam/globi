# Vessel Aggregator Design

## Goal

A two-part system that collects international vessel positions from multiple sources (curated OSINT, AISHub, VesselFinder) and produces a unified JSON file for display on the globi 3D globe.

## Architecture

```
┌──────────────────────────────────────────────────┐
│  Node.js Aggregator  (tools/vessel-aggregator.js)│
│                                                  │
│  ┌─────────────┐  ┌──────────┐  ┌────────────┐  │
│  │ OSINT JSON   │  │ AISHub   │  │VesselFinder│  │
│  │ (always)     │  │ (opt key)│  │ (opt key)  │  │
│  └──────┬───────┘  └────┬─────┘  └─────┬──────┘  │
│         └───────────┬────┘──────────────┘         │
│                     ▼                             │
│              merge + dedupe                       │
│                     │                             │
│                     ▼                             │
│           data/vessels.json                       │
└──────────────────────────────────────────────────┘
         │
         ▼  (fetched at runtime)
┌──────────────────────────────────────┐
│  Globi Example Loader (browser)      │
│  fetch('data/vessels.json')          │
│  → markers + trail paths on globe    │
└──────────────────────────────────────┘
```

## Unified Vessel Schema

```js
{
  id: "cvn-78",                              // unique identifier
  name: "USS Gerald R. Ford",                // display name
  nation: "US",                              // ISO 3166-1 alpha-2
  type: "carrier",                           // carrier | lhd | destroyer | submarine | frigate
  lat: 20.5,                                 // current latitude
  lon: 38.2,                                 // current longitude
  timestamp: "2026-03-09T00:00:00Z",         // ISO 8601, last known position
  status: "deployed",                        // deployed | port | maintenance | decommissioned
  source: "osint",                           // osint | aishub | vesselfinder
  confidence: "approximate",                 // exact | approximate | region
  mmsi: "303981000",                         // Maritime Mobile Service Identity (optional)
  trail: [                                   // previous positions, newest first
    { lat: 36.8, lon: -6.0, timestamp: "2026-03-06T00:00:00Z", source: "osint" },
    { lat: 37.9, lon: 23.7, timestamp: "2026-03-05T00:00:00Z", source: "osint" }
  ]
}
```

## Source Adapters

### 1. OSINT Curated (`data/vessels-osint.json`)

Hand-maintained JSON file with positions extracted from intelligence reports (USNI Fleet Tracker, Naval News, etc.). Always loaded, no API key required.

Structure mirrors the unified schema directly — the aggregator reads it as-is.

### 2. AISHub Adapter

- Endpoint: `http://data.aishub.net/ws.php?username=KEY&format=1&output=json&compress=0&mmsi=...`
- Auth: API key (free with AIS data sharing agreement)
- Returns: MMSI, name, lat, lon, speed, course, heading, timestamp
- Normalization: map AIS fields to unified schema, set `source: "aishub"`, `confidence: "exact"`

### 3. VesselFinder Adapter

- Endpoint: `https://api.vesselfinder.com/vessels?userkey=KEY&mmsi=...`
- Auth: API key (paid tiers)
- Returns: AIS position, course, speed, destination, ETA
- Normalization: map to unified schema, set `source: "vesselfinder"`, `confidence: "exact"`

## Merge Strategy

1. Load OSINT data as baseline (always present).
2. Fetch AIS sources in parallel if keys configured.
3. Match vessels by MMSI (primary) or name (fallback fuzzy match).
4. When a vessel appears in multiple sources:
   - Use the freshest timestamp as the current position.
   - Push older positions into `trail[]`.
   - Prefer `exact` confidence over `approximate`.
5. Sort `trail[]` by timestamp descending (newest first).
6. Deduplicate trail entries within 0.1 degree and 1 hour of each other.

## Configuration

File: `data/vessel-sources.config.json` (optional, git-ignored)

```json
{
  "aishub": { "enabled": true, "apiKey": "YOUR_KEY" },
  "vesselfinder": { "enabled": false, "apiKey": "" },
  "osint": { "enabled": true, "path": "data/vessels-osint.json" }
}
```

If config file is absent, only OSINT source is used.

## Node.js Aggregator

`tools/vessel-aggregator.js` — zero npm dependencies, uses native `fetch` (Node 18+) and `fs/promises`.

```
Usage: node tools/vessel-aggregator.js [--config path] [--output path]
  --config   Path to config JSON (default: data/vessel-sources.config.json)
  --output   Output JSON path (default: data/vessels.json)
```

## Globi Integration

New example loader in `src/examples/loaders.js`:
- `loadVesselTrackingExample()` — fetches `data/vessels.json`, creates markers per vessel with trail paths
- Each vessel gets a dot marker colored by nation
- Trail positions rendered as a dashed path (reuses existing path infrastructure)
- Callout shows: name, nation, type, status, last seen timestamp, source

## Files Created/Modified

| File | Action |
|------|--------|
| `data/vessels-osint.json` | Create — curated OSINT vessel data |
| `data/vessel-sources.config.json` | Create — example config (git-ignored) |
| `tools/vessel-aggregator.js` | Create — Node.js aggregator script |
| `src/examples/loaders.js` | Modify — add vessel tracking example |
| `test/vessel-aggregator.test.js` | Create — unit tests |

## Out of Scope

- Real-time polling / WebSocket feeds (future enhancement)
- Scraping HTML pages from USNI/Naval News (fragile, CORS issues)
- Authentication flow UI for API keys
