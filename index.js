#!/usr/bin/env node
// Entry point. Starts the virtual ZPL printer and keeps it running until Ctrl-C.

import { startServer } from "./src/server.js";

const server = startServer();

function shutdown() {
  console.log("\n\n👋 Shutting down zplviewer.");
  server.close(() => process.exit(0));
  // Don't hang forever on lingering sockets.
  setTimeout(() => process.exit(0), 500).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
