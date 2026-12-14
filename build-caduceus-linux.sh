#!/usr/bin/env bash
# Builds the Caduceus SD card files. It does not flash the camera.
cd "$(dirname "$0")" || exit 1
if ! .venv/bin/python -c "import numpy" 2>/dev/null; then
  echo "First run: setting up Python (.venv) and numpy..."
  if ! { [ -x .venv/bin/python ] || python3 -m venv .venv; } || ! .venv/bin/python -m pip install -q numpy; then
    echo "Could not set up Python. Install Python 3.9 or newer (and python3-venv) and try again." >&2
    exit 1
  fi
fi
exec .venv/bin/python port/scripts/caduceus_install.py "$@"
