#!/bin/zsh
# No participant requests or changes to the container service.
set -eu
set -o pipefail
umask 077
cd "${0:A:h}"
export PYTHONDONTWRITEBYTECODE=1
unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy
export NO_PROXY=127.0.0.1,localhost
if (( $# != 0 && $# != 2 )); then
  print -u2 'Usage: check.zsh [baseline-v1.json SHA256] (absolute path or path from checkout root)'
  exit 2
fi
cd ../..
if (( $# == 2 )); then
  python3 -B tools/routing-pilot/report.py "$1" --sha256 "$2"
fi
python3 -B tools/routing-pilot/test_delta.py
python3 -B tools/routing-pilot/pilot.py --check
python3 -B tools/routing-pilot/test_assignment_report.py
