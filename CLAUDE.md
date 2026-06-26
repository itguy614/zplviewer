# CLAUDE.md

Guidance for working in this repo.

## What this is

`zplviewer` is a **virtual ZPL printer** for developing label apps without real
Zebra hardware. It runs a TCP server on the standard Zebra raw/JetDirect port
(**9100**). QZ Tray connects and streams ZPL exactly as it would to a real
networked Zebra — QZ cannot tell the difference. Each label is rendered to a
pixel-accurate image via the **Labelary** web service and popped open in the
OS default viewer; copies are saved to `captures/`.

```
QZ Tray ──raw ZPL over tcp:9100──▶ zplviewer ──ZPL──▶ Labelary ──PNG──▶ opens in viewer
```

## Why it's built this way

- **Raw TCP socket, not an OS printer driver.** Real network Zebras listen on
  port 9100 (JetDirect). QZ Tray can print straight to `host:port`, so the mock
  needs no drivers, no CUPS, no admin install, and works cross-platform. This is
  the most faithful simulation: QZ uses its normal network-printer code path.
- **Zero npm dependencies.** Node 18+ has `net`, `fetch`, and `child_process`
  built in. Keep it that way unless there's a strong reason — `npm start` with no
  install is part of the value.
- **Labelary does the rendering**, not us. We never interpret ZPL semantics; we
  only split jobs into labels and read page size. Don't reimplement a ZPL
  renderer here.

## Layout

| Path                   | Role                                                                 |
|------------------------|----------------------------------------------------------------------|
| `index.js`             | Entry point; starts the server, handles SIGINT/SIGTERM shutdown.     |
| `src/server.js`        | TCP server on 9100; job buffering, `~HS` status replies, orchestration. |
| `src/zpl.js`           | Split a job into `^XA…^XZ` labels; detect size from `^PW`/`^LL`; spot status queries. |
| `src/labelary.js`      | POST one label to Labelary, get back PNG/PDF bytes.                  |
| `src/preview.js`       | Save to `captures/`, open in viewer (`xdg-open`/`open`/`start`).     |
| `src/config.js`        | All settings, env-var driven. Single source of config truth.        |
| `send.js`              | Dev helper: stream a `.zpl` file to the server like QZ would.        |
| `setup-mac-printer.sh` | Optional: install/remove a raw macOS CUPS queue → the server.        |
| `samples/`             | Example ZPL.                                                          |
| `captures/`            | Render + raw-ZPL output (gitignored except `.gitkeep`).             |

## Key behaviors to preserve

- **Job boundary = socket close.** QZ writes the job then closes; `server.js`
  flushes on `end`/`close`. An idle-timer (`IDLE_FLUSH_MS`, default 400ms) is a
  safety net for clients that hold the socket open. Don't break either path.
- **Multi-label jobs** (`^XA…^XZ` repeated) render to separate images.
- **`~HS` status probes** get a canned Zebra-style reply instead of a render, so
  apps that check printer status before printing don't hang. See `HOST_STATUS`
  in `src/server.js` and `isStatusQuery` in `src/zpl.js`.
- **Auto-size** reads `^PW`/`^LL` to avoid clipped/letterboxed previews; falls
  back to `LABEL_WIDTH`/`LABEL_HEIGHT`. Clamped to Labelary's 15"×15" max.

## Config (env vars)

All defaults live in `src/config.js`. Common ones: `PORT` (9100), `DPMM` (8 =
203dpi; also 6/12/24), `LABEL_WIDTH`/`LABEL_HEIGHT` (inches), `AUTO_SIZE`,
`FORMAT` (png|pdf), `AUTO_OPEN`, `OUTPUT_DIR`, `LABELARY_URL`.

## Testing changes

No formal test suite. Smoke-test the pipeline manually:

```bash
AUTO_OPEN=false npm start            # terminal 1
node send.js samples/shipping-4x6.zpl   # terminal 2
ls captures/                          # expect a fresh .png + .zpl
```

Inspect the PNG to confirm it's a real render, not a Labelary error image.

## Privacy

Labels are POSTed to **labelary.com**. Fine for test data; for real data, run
Labelary locally (`docker run -p 8080:8080 labelary/server`) and set
`LABELARY_URL=http://localhost:8080/v1/printers`. Keep this caveat visible in
docs when touching the rendering path.

## Gotchas

- A macOS CUPS queue must be **raw** or it will rasterize ZPL into junk. The
  setup script handles this (`-m raw`, with a driverless fallback). Normal `⌘P`
  from a Mac app to a ZPL device sends garbage — print via QZ's raw mode.
- `captures/*` is gitignored (only `.gitkeep` is tracked) — don't commit renders.
