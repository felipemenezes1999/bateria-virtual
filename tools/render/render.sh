#!/usr/bin/env bash
# Renderiza todos os kits e atualiza img/ e js/scenes.js. Uso: bash tools/render/render.sh [pasta_temporaria]
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); root=$here/../..; tmp=${1:-$(mktemp -d)}
g++ -O3 -march=native -ffast-math -pthread "$here/kit.cpp" -o "$tmp/kit"; node "$here/logos.js" "$tmp"
for k in classico rock jazz eletronico metal; do
  "$tmp/kit" $k land "$tmp" 36 1.3; python3 "$here/pack.py" "$tmp" $k land --atlas "$root/img"
  "$tmp/kit" $k port "$tmp" 30 1.2; python3 "$here/pack.py" "$tmp" $k port --atlas "$root/img"
done
"$tmp/kit" extras land "$tmp" 40 1.2; python3 "$here/pack.py" "$tmp" extras land --atlas "$root/img"
python3 "$here/pack.py" --scenes "$tmp" "$root/js/scenes.js"
