// Central configuration. Everything is overridable via environment variables so
// the tool can be tuned without touching code (e.g. `PORT=9101 npm start`).

import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function int(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isNaN(n) ? fallback : n;
}

function num(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number.parseFloat(raw);
  return Number.isNaN(n) ? fallback : n;
}

function bool(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  return /^(1|true|yes|on)$/i.test(raw.trim());
}

export const config = {
  // The address/port the fake Zebra listens on. 9100 is the standard raw
  // JetDirect port every real network Zebra uses, so QZ Tray treats us as one.
  host: process.env.HOST ?? "0.0.0.0",
  port: int("PORT", 9100),

  // Labelary rendering settings. dpmm 8 == 203dpi (the most common Zebra res).
  // Valid dpmm values: 6 (152dpi), 8 (203dpi), 12 (300dpi), 24 (609dpi).
  labelary: {
    baseUrl: process.env.LABELARY_URL ?? "https://api.labelary.com/v1/printers",
    dpmm: int("DPMM", 8),
    // Default label size in inches, used when auto-detection can't find one.
    width: num("LABEL_WIDTH", 4),
    height: num("LABEL_HEIGHT", 6),
    // Output format Labelary should return.
    format: (process.env.FORMAT ?? "png").toLowerCase(), // png | pdf
  },

  // When true, try to read the label's real size from ^PW / ^LL in the ZPL so
  // the preview isn't clipped or letterboxed. Falls back to the defaults above.
  autoSize: bool("AUTO_SIZE", true),

  // Where rendered images and captured raw ZPL are written.
  outputDir: process.env.OUTPUT_DIR ?? path.join(root, "captures"),

  // Pop each rendered label open in the OS default viewer/browser.
  autoOpen: bool("AUTO_OPEN", true),

  // Also keep the raw .zpl alongside each render (handy for debugging).
  saveZpl: bool("SAVE_ZPL", true),

  // If a client holds the socket open instead of closing it, flush the buffered
  // job after this many ms of silence so the preview still appears.
  idleFlushMs: int("IDLE_FLUSH_MS", 400),
};
