// Persists rendered labels to disk and pops them open in the OS default viewer.

import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "./config.js";

/** Open a file with the platform's default application, fire-and-forget. */
export function openInViewer(filePath) {
  if (!config.autoOpen) return;

  let cmd;
  let args;
  switch (process.platform) {
    case "darwin":
      cmd = "open";
      args = [filePath];
      break;
    case "win32":
      cmd = "cmd";
      args = ["/c", "start", "", filePath];
      break;
    default: // linux & friends
      cmd = "xdg-open";
      args = [filePath];
  }

  try {
    const child = spawn(cmd, args, { detached: true, stdio: "ignore" });
    child.on("error", (err) => {
      console.warn(`  ! Couldn't auto-open (${cmd}): ${err.message}`);
    });
    child.unref();
  } catch (err) {
    console.warn(`  ! Couldn't auto-open: ${err.message}`);
  }
}

/**
 * Write a buffer to the output dir with a sortable, unique-ish name.
 * @returns {Promise<string>} the absolute path written
 */
export async function saveFile(stamp, label, ext, buffer) {
  await fs.mkdir(config.outputDir, { recursive: true });
  const name = `${stamp}_label-${String(label).padStart(2, "0")}.${ext}`;
  const filePath = path.join(config.outputDir, name);
  await fs.writeFile(filePath, buffer);
  return filePath;
}

/** A filesystem-safe timestamp like 2026-06-26_14-05-09-123. */
export function timestamp() {
  const d = new Date();
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return (
    `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_` +
    `${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}`
  );
}
