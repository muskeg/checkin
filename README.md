# Checkin

A lightweight amateur radio QSO log. Only a timestamp is required; callsigns,
operator details, location, radio data, and notes can be added as they are
known. Net mode starts a persisted session with a locked frequency, band, and
mode. The live banner tracks duration and check-ins, while ending a session
keeps its summary and station context without changing earlier entries.

Canadian callsigns autocomplete through the
[Canada Callsigns API](https://github.com/muskeg/canada-callsigns), while local
contacts and QSOs are persisted in `data/checkin.json`.

The `/map` page plots logged locations with Maidenhead locator coordinates
first, then an operator-entered city/province/country, and finally a disclosed
ISED street address. Address-based records without a city are omitted from the
map, even when a province is available. ISED records without a disclosed
address are also omitted.

The `/directory` page builds an operator card for every logged callsign.
Directory details are refreshed from ISED whenever the page is opened, and
official values take precedence over custom values. Personal notes remain
server-local and can be edited on each card without changing ISED data.
Deleting an operator from the directory also deletes all of that operator's
log entries after confirmation.

The `/lookup` page searches the ISED callsign service without creating a local
contact or QSO. It shows every returned operator card with personal address,
club details, and amateur radio qualifications. Partial callsigns are supported
and can return multiple cards. On Android Chrome, the page can be installed as
a standalone app with a home-screen shortcut when Checkin is served over
HTTPS. The lookup button becomes available after the browser confirms that the
app is installable.

Personal settings are stored in the browser and can customize the theme,
logging defaults, animation, activity statistics, and optional daily or weekly
goals. Milestone messages for new bands, regions, operators, major totals, and
busy Net sessions can be disabled independently. ADIF export remains available
from the logbook header and its settings panel.

The main Checkin log, map, and directory can also be installed separately on
Android as the `Checkin` app. Its `/` install identity is separate from the
`Callsign Lookup` app, so both shortcuts can coexist on the home screen.

The quick logger records an explicit local or UTC input time and always shows
the matching radio UTC and local wall clocks. Internally, QSOs use one ISO UTC
timestamp, which is also used by editing and ADIF export. Callsigns remain
optional; leaving one blank creates an explicitly labelled open timestamp
entry. `Enter` selects a callsign suggestion without saving, while
`Ctrl+Enter` logs the contact immediately.

Signal report defaults follow the radio mode (59 for voice, 599 for CW, and a
digital report such as -10/-10), unless custom reports are configured.
Directory/ISED matches identify their source and fill only missing values.
Fields changed by the operator, including deliberately cleared fields, are
preserved instead of being overwritten by the remote directory.

## Run

```bash
npm start
```

Open <http://localhost:3000>. Node.js 20 or newer is required. No install step
or third-party runtime packages are needed.

The app exposes `GET /healthz` and `GET /readyz` for container and Kubernetes
health checks.

## Docker Compose

```bash
docker compose up --build
```

Open <http://localhost:3000>. Compose stores the JSON database in the
`checkin-data` named volume, so stopping or recreating the container does not
remove saved records. Set `PORT` to change the host port and set
`CALLSIGNS_API_BASE` to override the callsign service.

Useful commands:

```bash
docker compose logs -f
docker compose down
```

`docker compose down -v` also deletes the saved records.

## Container image

The CI workflow runs tests, builds the Docker image, and smoke-tests its health
endpoint for every pull request and push to `main`. Pushes to `main` and `v*`
tags publish multi-architecture `linux/amd64` and `linux/arm64` images to
`ghcr.io/muskeg/checkin`. A successful push to `main` also commits the
deployment manifest pinned to that build's immutable `sha-<commit>` image tag.

To build locally:

```bash
docker build -t ghcr.io/muskeg/checkin:local .
```

## Kubernetes

The Kustomize deployment creates a dedicated namespace, a single-replica
deployment, a persistent volume claim, a `ConfigMap`, and a `ClusterIP`
service. The JSON database requires a single writer, so the deployment uses a
`Recreate` rollout strategy and a `ReadWriteOnce` volume. Callsign requests use
the cluster-local `canada-callsigns` service to avoid routing pod traffic
through the public ingress.

```bash
kubectl apply -k deploy/kubernetes
kubectl -n checkin rollout status deployment/checkin
kubectl -n checkin port-forward service/checkin 3000:80
```

Open <http://localhost:3000>. The CI workflow promotes successful `main` builds
by pinning the deployment manifest to their immutable image tag. For production
ingress, TLS, or gateway exposure, route traffic to the `checkin` service on
port `80`. To deploy a different image manually, set the image in the Kustomize
overlay or run:

```bash
cd deploy/kubernetes
kustomize edit set image ghcr.io/muskeg/checkin=ghcr.io/muskeg/checkin:<tag>
kubectl apply -k .
```

If the GitHub package is private, create an image pull secret in the `checkin`
namespace and add it to the deployment's `imagePullSecrets`.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `DATA_FILE` | `data/checkin.json` | Persistent local database file |
| `CALLSIGNS_API_BASE` | `https://callsigns.k8s.muskegg.com/api/` | Callsign API `/api/` base URL |

The server proxies callsign searches because the upstream JSON endpoints do not
enable browser cross-origin access. Failed directory lookups do not prevent a
QSO from being saved; the UI reports the degraded lookup explicitly.
ISED records are cached for five minutes, save-time enrichment is bounded so
secondary lookups cannot block the log, and `GET /api/performance` reports recent
server and ISED measurements. Client `map`, server and ISED timings are emitted
through the `checkin:performance` event and `Server-Timing` headers.

## Test

```bash
npm test
npx playwright install chromium
npm run test:e2e
npm run demo:data
```

The unit suite covers local domain logic. The Playwright suite starts an
isolated server on port `3115` and validates keyboard, mouse, touch, responsive
layout, accessible control semantics, light/dark contrast, slow network
behavior, and degraded ISED/map availability. The reproducible Phase 7 report
is in [docs/validation-terrain.md](docs/validation-terrain.md).
Phase I's design tokens and qualitative protocol are documented in
[docs/design-system.md](docs/design-system.md) and
[docs/qualitative-validation.md](docs/qualitative-validation.md). The demo
command creates a 500-contact backup in `demo/checkin-demo-backup.json`.

## Data shape

`POST /api/qsos` accepts a valid ISO `occurredAt` and optional QSO fields. When a
callsign is present, the server looks it up in ISED and fills missing operator
details without replacing submitted values. Personal notes remain local. QSOs
without a callsign are supported.
