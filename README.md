# Storage Directory

[![CI](https://github.com/ChikoHeartCN/storage-directory-oss/actions/workflows/ci.yml/badge.svg)](https://github.com/ChikoHeartCN/storage-directory-oss/actions/workflows/ci.yml)

A small self-hosted tool for remembering where things are kept — which cabinet, which shelf, which drawer. Open it in a mobile browser, build the directory level by level, and search by name or pinyin when you need to find something.

The frontend is plain HTML/CSS/JS with no build step and no frontend dependencies. The backend is a single-file Python service built on the standard library; it serves the pages, a state sync endpoint, and an optional photo recognition endpoint. Everything works without a vision model — you just don't get photo recognition.

## Status

Maintained by [@ChikoHeartCN](https://github.com/ChikoHeartCN).

- Releases are tagged and documented in [CHANGELOG.md](CHANGELOG.md)
- Issues are triaged within 7 days; reproducible reports get a label and, if accepted, a milestone
- Pull requests get a review before merge, including small ones — see [CONTRIBUTING.md](CONTRIBUTING.md)
- Security reports go through the private advisory form described in [SECURITY.md](SECURITY.md)

Scope is deliberately narrow: one user or one household, self-hosted. There is no hosted
version and no multi-tenant mode.

## Requirements

- Python 3.8 or newer (standard library only, nothing to `pip install`)
- A recent version of Chrome, Safari, or Edge
- On mobile, "Add to Home Screen" from Safari or Chrome gives you a full-screen app

## Quick start

```bash
git clone https://github.com/ChikoHeartCN/storage-directory-oss.git
cd storage-directory-oss
./serve.sh
```

Then open `http://localhost:8899/`. To use the camera, put your phone on the same Wi-Fi and open the LAN address printed at startup.

The directory starts empty — create a space and start adding things.

> Do not serve this with `python3 -m http.server`. That disables every `/api/*` endpoint, so sync and recognition stop working.

## Configuration

Everything is an environment variable, all with defaults:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `8899` | Listen port |
| `BIND` | `0.0.0.0` | Listen address; use `127.0.0.1` for local-only |
| `DATA_DIR` | `./.local-data` | Data directory; JSON files are stored here |
| `SD_DEV_AUTH` | empty | Set to `1` to skip login; identity is fixed to `dev@example.com` |
| `AUTH_HEADER` | `X-Forwarded-User` | Request header the reverse proxy uses to pass the user identity |

### Photo recognition (optional)

Providers are tried in order; the first success wins. With none configured, the entry point is hidden:

```bash
# SenseNova
SENSENOVA_KEY=...
SENSENOVA_BASE=https://token.sensenova.cn/v1
SENSENOVA_MODELS=sensenova-6.8-flash-lite,sensenova-6.8-flash

# Zhipu BigModel
ZHIPU_KEY=...
ZHIPU_BASE=https://open.bigmodel.cn/api/paas/v4
ZHIPU_MODELS=glm-4.6v

# Cloudflare Workers AI
CF_AI_TOKEN=...
CF_ACCOUNT_ID=...
CF_AI_MODEL=@cf/mistralai/mistral-small-3.1-24b-instruct
```

Any OpenAI-compatible endpoint also works: `AI_URL` / `AI_KEY` / `AI_MODEL`.

## Features

- Spaces can be split into nested levels: space, layer, drawer, box, grid, bag, with no depth limit
- Every level can hold photos and notes, and can contain items directly (name, quantity, note, photos)
- Photo recognition splits what it sees in a picture into separate item records with coordinates, so an item can be highlighted on the photo
- Search matches item names, notes, and space names, including pinyin and initials; results can be grouped by location or merged by item
- Items can carry an expiry date, and the home page surfaces expiring and expired ones
- Export a JSON backup, export a CSV list, restore from a backup
- Installed as a PWA, the static shell is cached so the directory opens offline; changes sync when back online
- Single-device use needs no login; for multi-device sync, the backend separates users by an identity header injected by your reverse proxy

## API

The backend exposes a handful of endpoints, all in `server/app.py`:

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Health check, reports whether recognition is enabled |
| `GET` | `/api/version` | Version number and build fingerprint |
| `GET` | `/api/state` | Read the current user's data |
| `PUT` | `/api/state` | Write data with a `baseVersion`; a mismatch returns 409 |
| `POST` | `/api/recognize` | Recognize a photo, returns item names and boxes |

## Project layout

```
storage-directory-oss/
├── .github/                CI workflow, issue and PR templates
├── CONTRIBUTING.md         How to send a change
├── SECURITY.md             How to report a vulnerability
├── CHANGELOG.md            Release notes
├── index.html              Entry page
├── app.js                  Rendering and routing
├── style.css               Styles
├── sw.js                   Offline cache
├── manifest.webmanifest    PWA manifest
├── VERSION                 Version number
├── icons/                  Icons
├── shared/
│   ├── core.js             Data layer and shared components
│   ├── base.css            Base styles
│   └── pinyin-data.js      Pinyin table
└── server/
    ├── app.py              HTTP service
    └── batch_recognize.py  Batch recognition script (optional, run on a timer)
```

## Data storage

On the server, each user gets one JSON file under `DATA_DIR/users/`. Writes go to a temporary file and are then moved into place, leaving a `.json.bak` copy of the previous version.

In the browser, data is cached in IndexedDB, falling back to localStorage. When the network or backend is unavailable the app runs purely locally and merges with the server once it reconnects.

## License

MIT
