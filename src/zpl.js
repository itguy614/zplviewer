// Lightweight ZPL parsing helpers. We don't interpret ZPL ourselves (Labelary
// does the real rendering) — we just need to split a job into individual labels
// and make a best-effort guess at each label's physical size.

/**
 * Split a raw print job into individual label payloads.
 * A ZPL label is delimited by ^XA (start) ... ^XZ (end). Some control commands
 * (e.g. ~HS, ^XA...) can appear outside label bodies; we keep each ^XA..^XZ
 * block as one label and ignore stray bytes between them.
 *
 * @param {string} raw
 * @returns {string[]} one entry per label, in order
 */
export function splitLabels(raw) {
  const labels = [];
  const re = /\^XA[\s\S]*?\^XZ/gi;
  let match;
  while ((match = re.exec(raw)) !== null) {
    labels.push(match[0]);
  }
  // If nothing matched the ^XA..^XZ shape, treat the whole payload as one label
  // so Labelary can still try (and give us a useful error if it's malformed).
  if (labels.length === 0 && raw.trim().length > 0) {
    labels.push(raw);
  }
  return labels;
}

/**
 * Best-effort detection of a label's size in inches from its ZPL.
 *   ^PW<dots>  -> print width in dots
 *   ^LL<dots>  -> label length (height) in dots
 * dots / dpmm / 25.4 = inches.
 *
 * @param {string} label single label's ZPL
 * @param {number} dpmm dots per mm (8 == 203dpi)
 * @returns {{width:number|null, height:number|null}}
 */
export function detectSize(label, dpmm) {
  const dotsToInches = (dots) => dots / dpmm / 25.4;

  const pw = /\^PW(\d+)/i.exec(label);
  const ll = /\^LL(\d+)/i.exec(label);

  const width = pw ? round2(dotsToInches(Number(pw[1]))) : null;
  const height = ll ? round2(dotsToInches(Number(ll[1]))) : null;

  return { width, height };
}

/** Is this payload just a status/query command rather than a printable label? */
export function isStatusQuery(raw) {
  const t = raw.trim().toUpperCase();
  if (t.length === 0) return false;
  // No actual label body, and it looks like a host status/query control command.
  if (/\^XA/.test(t)) return false;
  return /^(~HS|~HQ|~HI|~HM|~HD)/.test(t);
}

function round2(n) {
  return Math.round(n * 100) / 100;
}
