#!/usr/bin/env bash
# Publiceer de huidige bannercheckout samen met de CTAI-stations.
set -euo pipefail
repo=$(cd "$(dirname "$0")/.." && pwd)
runtime=${CTRL_ALT_FIND_RUNTIME:-$HOME/Dev/ctrl-alt-find-rancher}
test -x "$runtime/deploy/publish.sh"
npm ci --prefix "$runtime/web" --ignore-scripts
python3 "$runtime/web/assemble.py" --banners "$repo/general/banner" --ctai "$runtime/source/ctai"
"$runtime/deploy/publish.sh"
