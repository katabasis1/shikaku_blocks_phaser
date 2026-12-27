#!/bin/bash
# sync /tmp/work/phaser_port -> /files/pod/phaser_port (cat > keeps objectId)
cd /tmp/work/phaser_port
n=0
for f in $(find HANDOFF.txt PORT_PLAN.txt RUNTIME.txt src tests tools public promo -type f -not -path "*/__pycache__/*" 2>/dev/null); do
  d=/files/pod/phaser_port/$f
  cmp -s "$f" "$d" || { mkdir -p "$(dirname "$d")"; cat "$f" > "$d"; n=$((n+1)); echo "saved $f"; }
done
echo "saved files: $n"
