// Renders a single ZPL label to an image via the Labelary web service.
// https://labelary.com/service.html
//
// Endpoint shape:
//   POST {base}/{dpmm}dpmm/labels/{width}x{height}/{index}/
//   body: the ZPL for ONE label
//   -> image/png (or application/pdf) bytes on success
//   -> text/plain error on failure (e.g. label larger than the requested size)

import { config } from "./config.js";
import { detectSize } from "./zpl.js";

/**
 * @param {string} labelZpl ZPL for a single label
 * @returns {Promise<{ok:boolean, buffer?:Buffer, contentType?:string, ext?:string, width:number, height:number, error?:string}>}
 */
export async function renderLabel(labelZpl) {
  const { baseUrl, dpmm, format } = config.labelary;

  // Decide the page size: detected from the ZPL when possible, else defaults.
  let width = config.labelary.width;
  let height = config.labelary.height;
  if (config.autoSize) {
    const detected = detectSize(labelZpl, dpmm);
    if (detected.width) width = clamp(detected.width, 0.1, 15);
    if (detected.height) height = clamp(detected.height, 0.1, 15);
  }

  const accept = format === "pdf" ? "application/pdf" : "image/png";
  const ext = format === "pdf" ? "pdf" : "png";
  const url = `${baseUrl}/${dpmm}dpmm/labels/${width}x${height}/0/`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Accept: accept, "Content-Type": "application/x-www-form-urlencoded" },
      body: labelZpl,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return {
        ok: false,
        width,
        height,
        error: `Labelary ${res.status} ${res.statusText}: ${text.trim() || "(no detail)"}`,
      };
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    return { ok: true, buffer, contentType: accept, ext, width, height };
  } catch (err) {
    return { ok: false, width, height, error: `Could not reach Labelary: ${err.message}` };
  }
}

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}
