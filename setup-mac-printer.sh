#!/usr/bin/env bash
#
# setup-mac-printer.sh — install (or remove) a macOS print queue that forwards
# raw ZPL to a running zplviewer instance.
#
# This makes zplviewer show up in the OS printer list, so QZ Tray's
# qz.printers.find() lists it and you can print to it BY NAME — not just by
# host:port. The queue is created RAW (no driver/filter) so ZPL passes through
# untouched instead of being rasterized.
#
# Usage:
#   ./setup-mac-printer.sh            # install the queue
#   ./setup-mac-printer.sh --remove   # delete the queue
#   ./setup-mac-printer.sh --status   # show the queue's state
#
# Override defaults with env vars:
#   NAME=My_Zebra HOST=127.0.0.1 PORT=9100 ./setup-mac-printer.sh
#
set -euo pipefail

NAME="${NAME:-ZPL_Preview}"   # CUPS queue names can't contain spaces, / or #
HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-9100}"
DEVICE_URI="socket://${HOST}:${PORT}"

# CUPS queue names must avoid spaces / slashes / '#'. Normalize, just in case.
NAME="${NAME//[ \/#]/_}"

red()   { printf '\033[31m%s\033[0m\n' "$*"; }
green() { printf '\033[32m%s\033[0m\n' "$*"; }
dim()   { printf '\033[2m%s\033[0m\n' "$*"; }

require_macos() {
  if [[ "$(uname)" != "Darwin" ]]; then
    red "✗ This script is for macOS (uses lpadmin/CUPS). Detected: $(uname)."
    dim "  On Linux, the equivalent is the same lpadmin command if CUPS is installed."
    exit 1
  fi
}

remove_queue() {
  if lpstat -p "$NAME" >/dev/null 2>&1; then
    lpadmin -x "$NAME"
    green "✓ Removed printer queue '$NAME'."
  else
    dim "  No queue named '$NAME' to remove."
  fi
}

status_queue() {
  if lpstat -p "$NAME" >/dev/null 2>&1; then
    lpstat -p "$NAME" -l 2>/dev/null || lpstat -p "$NAME"
    echo
    dim "  Device URI:"
    lpstat -v "$NAME" 2>/dev/null || true
  else
    dim "  No queue named '$NAME' is installed."
  fi
}

install_queue() {
  if lpstat -p "$NAME" >/dev/null 2>&1; then
    dim "  Queue '$NAME' already exists — recreating it."
    lpadmin -x "$NAME" || true
  fi

  # Prefer the explicit 'raw' model. Some newer macOS releases drop the raw
  # model file; in that case, creating a queue with NO driver is also raw
  # (CUPS passes data through when a queue has no PPD/filter).
  if lpadmin -p "$NAME" -E -v "$DEVICE_URI" -m raw -o printer-is-shared=false 2>/dev/null; then
    dim "  Created RAW queue using the 'raw' model."
  else
    dim "  'raw' model unavailable — creating a driverless (raw) queue."
    lpadmin -p "$NAME" -E -v "$DEVICE_URI" -o printer-is-shared=false
  fi

  # Make sure it's enabled and accepting jobs.
  cupsenable "$NAME" 2>/dev/null || true
  cupsaccept "$NAME" 2>/dev/null || true

  green "✓ Installed printer '$NAME' → ${DEVICE_URI}"
  echo
  dim   "  In QZ Tray you can now do:"
  cat <<EOF
    const printer = await qz.printers.find("${NAME}");
    const config  = qz.configs.create(printer);
    await qz.print(config, [{ type: "raw", format: "command", data: zpl }]);
EOF
  echo
  red   "  Heads up:"
  dim   "  • Start zplviewer first (npm start) so ${HOST}:${PORT} is listening."
  dim   "  • Print via QZ Tray's RAW mode (above), or any tool that sends raw bytes."
  dim   "    A normal ⌘P from a Mac app would still send junk unless the source is ZPL."
}

main() {
  require_macos
  case "${1:-}" in
    --remove|-r) remove_queue ;;
    --status|-s) status_queue ;;
    ""|--install|-i) install_queue ;;
    -h|--help)
      grep '^#' "$0" | sed 's/^# \{0,1\}//'
      ;;
    *)
      red "Unknown option: $1"
      dim "Try: --install (default) | --remove | --status | --help"
      exit 1
      ;;
  esac
}

main "$@"
