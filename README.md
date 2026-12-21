# Checkin

A lightweight amateur radio QSO log. Only a timestamp is required; callsigns,
operator details, location, radio data, and notes can be added as they are
known. Net mode locks a shared frequency, band, and mode so check-ins can be
logged in quick batches.

Canadian callsigns autocomplete through the
[Canada Callsigns API](https://callsigns.k8s.muskegg.com/api/), while local
contacts and QSOs are persisted in `data/checkin.json`.

## Run

```bash
npm start
```

Open <http://localhost:3000>. Node.js 20 or newer is required. No install step
or third-party runtime packages are needed.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `DATA_FILE` | `data/checkin.json` | Persistent local database file |
| `CALLSIGNS_API_BASE` | `https://callsigns.k8s.muskegg.com/api/` | Callsign API `/api/` base URL |

The server proxies callsign searches because the upstream JSON endpoints do not
enable browser cross-origin access. Failed directory lookups do not prevent a
QSO from being saved; the UI reports the degraded lookup explicitly.

## Test

```bash
npm test
```

## Data shape

`POST /api/qsos` accepts a valid ISO `occurredAt` and optional QSO fields. When a
callsign is present, the server looks it up in ISED and upserts a local contact,
preserving values entered by the operator. QSOs without a callsign are supported.
