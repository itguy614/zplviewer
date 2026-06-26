# zplviewer 🖨

A **virtual ZPL printer** for developing label apps without real hardware.

It runs a tiny TCP server on the standard Zebra raw/JetDirect port (**9100**).
QZ Tray connects to it and streams ZPL exactly as it would to a real networked
Zebra printer — **QZ can't tell the difference.** Each label is rendered to a
pixel-accurate image (via [Labelary](https://labelary.com)) and popped open in
your default viewer.

No printer drivers, no CUPS, no admin install, **zero npm dependencies** — just
Node 18+.

```
QZ Tray  ──raw ZPL over tcp:9100──▶  zplviewer  ──ZPL──▶  Labelary  ──PNG──▶  opens in viewer
```

---

## Quick start

```bash
npm start            # starts the virtual printer on 0.0.0.0:9100
```

In another terminal, fire a test label at it (no QZ needed):

```bash
node send.js samples/shipping-4x6.zpl
```

A rendered PNG opens, and copies land in `captures/`.

---

## Wiring up QZ Tray

The whole point: your app talks to a **network printer at `host:port`**, which
is normal QZ usage. Nothing in your app knows it's a mock.

```js
// Connect to QZ Tray as usual…
await qz.websocket.connect();

// …then print to the virtual printer by host + port instead of by name.
const config = qz.configs.create({ host: "127.0.0.1", port: 9100 });

const zpl =
  "^XA^FO50,50^A0N,50,50^FDHello from my app^FS" +
  "^FO50,120^BCN,100,Y,N,N^FD12345678^FS^XZ";

await qz.print(config, [{ type: "raw", format: "command", data: zpl }]);
```

> If QZ Tray runs on a **different machine** than zplviewer, use that machine's
> LAN IP instead of `127.0.0.1` (zplviewer listens on `0.0.0.0` by default), and
> make sure port 9100 is reachable through the firewall.

When you're ready for real hardware, swap the `host`/`port` config back to your
Zebra's address (or to a named printer) — your ZPL and print call stay identical.

### Optional: make it a named printer (macOS)

QZ Tray has no printer list of its own — it shows whatever the OS has installed.
If you want zplviewer to appear in `qz.printers.find()` and print to it **by
name**, install it as a raw macOS print queue that forwards to the running
server:

```bash
./setup-mac-printer.sh            # installs a raw queue "ZPL_Preview" → 127.0.0.1:9100
./setup-mac-printer.sh --status   # check it
./setup-mac-printer.sh --remove   # tear it down
```

Then:

```js
const printer = await qz.printers.find("ZPL_Preview");
const config  = qz.configs.create(printer);
await qz.print(config, [{ type: "raw", format: "command", data: zpl }]);
```

The queue is created **raw** (no driver) so ZPL passes through untouched. Start
`npm start` before printing, and print via QZ's raw mode (a normal `⌘P` from a
Mac app would send junk to a ZPL device).

---

## Configuration

Everything is environment-variable driven; defaults shown:

| Variable      | Default     | What it does                                                        |
|---------------|-------------|---------------------------------------------------------------------|
| `PORT`        | `9100`      | TCP port to listen on (the Zebra raw port).                         |
| `HOST`        | `0.0.0.0`   | Interface to bind. `0.0.0.0` accepts LAN connections.               |
| `DPMM`        | `8`         | Print density: `6`=152dpi, `8`=203dpi, `12`=300dpi, `24`=609dpi.    |
| `LABEL_WIDTH` | `4`         | Default label width in inches (used when auto-size can't detect).   |
| `LABEL_HEIGHT`| `6`         | Default label height in inches.                                     |
| `AUTO_SIZE`   | `true`      | Read real size from `^PW`/`^LL` in the ZPL.                         |
| `FORMAT`      | `png`       | Render output: `png` or `pdf`.                                      |
| `AUTO_OPEN`   | `true`      | Pop each render open in the OS default app.                         |
| `SAVE_ZPL`    | `true`      | Save the raw `.zpl` next to each render (handy for debugging).      |
| `OUTPUT_DIR`  | `./captures`| Where renders and raw ZPL are written.                              |
| `IDLE_FLUSH_MS`| `400`      | Flush a job after this much socket silence if the client never closes. |

Examples:

```bash
PORT=9101 npm start                       # avoid a port clash
DPMM=12 LABEL_WIDTH=4 LABEL_HEIGHT=6 npm start   # 300dpi printer
FORMAT=pdf npm start                      # render PDFs instead of PNGs
AUTO_OPEN=false npm start                 # headless: just write to captures/
```

---

## How it works

- **`src/server.js`** — TCP server on port 9100. Buffers each connection's bytes
  until the socket closes (how QZ ends a job) or goes idle, then processes the
  job. Replies to `~HS` status probes with a canned "printer online" response so
  apps that check status before printing stay happy.
- **`src/zpl.js`** — splits a job into individual `^XA…^XZ` labels and reads the
  label size from `^PW`/`^LL`.
- **`src/labelary.js`** — POSTs each label to the Labelary API and gets back a
  PNG/PDF.
- **`src/preview.js`** — saves the result to `captures/` and opens it
  (`xdg-open` / `open` / `start`).

## Privacy note

Labels are sent to **labelary.com** for rendering. That's fine for test data,
but if your labels contain real customer data, run Labelary locally instead
(it ships as a Docker image) and point `LABELARY_URL` at it:

```bash
docker run -d -p 8080:8080 labelary/server
LABELARY_URL=http://localhost:8080/v1/printers npm start
```
