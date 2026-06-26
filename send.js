#!/usr/bin/env node
// Dev helper: stream a .zpl file to the virtual printer over the raw socket,
// exactly the way QZ Tray would. Lets you test the preview loop without a
// browser or QZ in the mix.
//
//   node send.js samples/shipping-4x6.zpl
//   node send.js samples/shipping-4x6.zpl 9101 192.168.1.50

import net from "node:net";
import fs from "node:fs";

const [, , file, portArg, hostArg] = process.argv;
if (!file) {
  console.error("usage: node send.js <file.zpl> [port=9100] [host=127.0.0.1]");
  process.exit(1);
}

const port = Number(portArg) || 9100;
const host = hostArg || "127.0.0.1";
const data = fs.readFileSync(file);

const socket = net.connect(port, host, () => {
  socket.write(data);
  socket.end();
});
socket.on("close", () => {
  console.log(`sent ${data.length} bytes from ${file} → ${host}:${port}`);
  process.exit(0);
});
socket.on("error", (err) => {
  console.error(`✗ ${err.message} — is zplviewer running on ${host}:${port}?`);
  process.exit(1);
});
