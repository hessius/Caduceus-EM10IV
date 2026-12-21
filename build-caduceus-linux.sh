#!/usr/bin/env bash
# Builds the Caduceus SD card files. It does not flash the camera.
# Needs only Python 3.9+ (no venv, pip, numpy or internet). An existing .venv is used if present.
cd "$(dirname "$0")" || exit 1
PY=python3
[ -x .venv/bin/python ] && PY=.venv/bin/python
if ! "$PY" -c 'import sys; sys.exit(sys.version_info < (3, 9))' 2>/dev/null; then
  echo "Python 3.9 or newer is needed. Install it with your package manager and try again." >&2
  exit 1
fi
exec "$PY" port/scripts/caduceus_install.py "$@"
