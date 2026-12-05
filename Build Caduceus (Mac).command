#!/bin/bash
cd "$(dirname "$0")" || exit 1
python3 port/scripts/caduceus_install.py "$@"
status=$?
if [ "$status" -ne 0 ]; then
  echo
  read -r -p "Press Enter to close..." _
fi
exit "$status"
