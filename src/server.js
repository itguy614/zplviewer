// The fake Zebra. A plain TCP server on the raw/JetDirect port (9100) that
// behaves like a real network Zebra printer from QZ Tray's point of view:
// accept a connection, swallow the ZPL stream, and (for us) render a preview.

import net from "node:net";
import { config } from "./config.js";
import { renderLabel } from "./labelary.js";
import { openInViewer, saveFile, timestamp } from "./preview.js";
import { isStatusQuery, splitLabels } from "./zpl.js";

// Canned ~HS host-status reply (3 STX/ETX-framed strings) so that apps which
// probe the printer before printing get a "printer is online and happy" answer.
const HOST_STATUS =
  "\x02030,0,0,0815,000,0,0,0,000,0,0,0\x03\r\n" +
  "\x02000,0,0,0,0,2,6,0,00000000,1,000\x03\r\n" +
  "\x021234,0\x03\r\n";

let jobCounter = 0;

export function startServer() {
  const server = net.createServer((socket) => {
    const peer = `${socket.remoteAddress}:${socket.remotePort}`;
    const chunks = [];
    let idleTimer = null;
    let handled = false;

    const flush = async () => {
      if (handled) return;
      handled = true;
      clearTimeout(idleTimer);
      const raw = Buffer.concat(chunks).toString("utf8");
      if (raw.trim().length === 0) return;

      // Respond to a status probe instead of treating it as a label.
      if (isStatusQuery(raw)) {
        socket.write(HOST_STATUS);
        console.log(`\n[status] ${peer} queried printer status — replied OK`);
        return;
      }

      await processJob(raw, peer);
    };

    const armIdleFlush = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(flush, config.idleFlushMs);
    };

    socket.on("data", (chunk) => {
      chunks.push(chunk);
      armIdleFlush(); // safety net if the client never closes the socket
    });
    socket.on("end", flush); // normal QZ behaviour: write then close
    socket.on("close", flush);
    socket.on("error", (err) => {
      console.warn(`  ! socket error from ${peer}: ${err.message}`);
    });
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `\n✗ Port ${config.port} is already in use.\n` +
          `  Another process (a real printer driver, or a previous run) holds it.\n` +
          `  Free it, or start with a different port:  PORT=9101 npm start\n`
      );
    } else {
      console.error(`\n✗ Server error: ${err.message}`);
    }
    process.exit(1);
  });

  server.listen(config.port, config.host, () => {
    banner();
  });

  return server;
}

async function processJob(raw, peer) {
  const id = ++jobCounter;
  const stamp = timestamp();
  const labels = splitLabels(raw);
  console.log(
    `\n📥 Job #${id} from ${peer} — ${labels.length} label(s), ${raw.length} bytes`
  );

  for (let i = 0; i < labels.length; i++) {
    const labelZpl = labels[i];
    const n = i + 1;

    // Keep the raw ZPL next to the render for debugging.
    if (config.saveZpl) {
      await saveFile(stamp, n, "zpl", Buffer.from(labelZpl, "utf8")).catch(() => {});
    }

    const result = await renderLabel(labelZpl);
    if (!result.ok) {
      console.error(`  ✗ label ${n}: ${result.error}`);
      continue;
    }

    const file = await saveFile(stamp, n, result.ext, result.buffer);
    console.log(
      `  ✓ label ${n}: ${result.width}"×${result.height}" → ${file}`
    );
    openInViewer(file);
  }
}

function banner() {
  const { port, labelary, outputDir } = config;
  console.log(
    [
      "",
      "  ┌───────────────────────────────────────────────┐",
      "  │   🖨   zplviewer — virtual ZPL printer          │",
      "  └───────────────────────────────────────────────┘",
      "",
      `  Listening on   tcp://${config.host}:${port}   (raw / JetDirect)`,
      `  Renderer       Labelary @ ${labelary.dpmm}dpmm  (${labelary.dpmm * 25.4 | 0}dpi)`,
      `  Default size   ${labelary.width}" × ${labelary.height}"  (auto-size: ${config.autoSize ? "on" : "off"})`,
      `  Output         ${outputDir}`,
      `  Auto-open      ${config.autoOpen ? "on" : "off"}`,
      "",
      "  Point QZ Tray at this host:port and print. Waiting for jobs…",
      "",
    ].join("\n")
  );
}
