# Checkin

A lightweight amateur radio QSO log. Only a timestamp is required; callsigns,
operator details, location, radio data, and notes can be added as they are
known. Net mode locks a shared frequency, band, and mode so check-ins can be
logged in quick batches.

Canadian callsigns autocomplete through the
[Canada Callsigns API](https://callsigns.k8s.muskegg.com/api/), while local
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
`ghcr.io/muskeg/checkin`.

To build locally:

```bash
docker build -t ghcr.io/muskeg/checkin:local .
```

## Kubernetes

The Kustomize deployment creates a dedicated namespace, a single-replica
deployment, a persistent volume claim, a `ConfigMap`, and a `ClusterIP`
service. The JSON database requires a single writer, so the deployment uses a
`Recreate` rollout strategy and a `ReadWriteOnce` volume.

```bash
kubectl apply -k deploy/kubernetes
kubectl -n checkin rollout status deployment/checkin
kubectl -n checkin port-forward service/checkin 3000:80
```

Open <http://localhost:3000>. For production ingress, TLS, or gateway exposure,
route traffic to the `checkin` service on port `80`. To deploy an image other
than `latest`, set the image in the Kustomize overlay or run:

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

## Test

```bash
npm test
```

## Data shape

`POST /api/qsos` accepts a valid ISO `occurredAt` and optional QSO fields. When a
callsign is present, the server looks it up in ISED and upserts a local contact.
ISED values take precedence for operator details, while personal notes remain
local. QSOs without a callsign are supported.
