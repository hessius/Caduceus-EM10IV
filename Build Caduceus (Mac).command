#!/bin/bash
# Double-click launcher: builds the Caduceus SD card files. It does not flash the camera.
# Needs only Python 3.9+ (no venv, pip, numpy or internet). An existing .venv is used if present.
cd "$(dirname "$0")" || exit 1
PY=python3
[ -x .venv/bin/python ] && PY=.venv/bin/python
if ! "$PY" -c 'import sys; sys.exit(sys.version_info < (3, 9))' 2>/dev/null; then
  echo "Python 3.9 or newer is needed. Install it from python.org and try again."
  [ -n "$CADUCEUS_NONINTERACTIVE" ] || read -r -p "Press Enter to close..." _
  exit 1
fi
"$PY" port/scripts/caduceus_install.py "$@"
status=$?
if [ "$status" -ne 0 ]; then
  echo
  [ -n "$CADUCEUS_NONINTERACTIVE" ] || read -r -p "Press Enter to close..." _
fi
exit "$status"
