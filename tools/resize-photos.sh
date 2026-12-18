#!/bin/bash
# Resize photos for the web before committing. Uses only macOS built-in sips.
#
#   ./tools/resize-photos.sh            # resizes photos/ in place
#   ./tools/resize-photos.sh PATH --max 1600 --quality 80
#
# Images whose longest side already fits within --max are skipped.
set -euo pipefail

DIR="photos"; MAX=1600; QUALITY=80
if [[ "${1:-}" != "" && "${1:0:2}" != "--" ]]; then DIR="$1"; shift; fi
while [[ $# -gt 0 ]]; do
  case "$1" in
    --max) MAX="$2"; shift 2;;
    --quality) QUALITY="$2"; shift 2;;
    *) echo "unknown option: $1" >&2; exit 1;;
  esac
done

cd "$(dirname "$0")/.."   # run from repo root regardless of cwd
[[ -d "$DIR" ]] || { echo "no such directory: $DIR" >&2; exit 1; }

resized=0
before_total=0; after_total=0
for f in "$DIR"/*.jpg "$DIR"/*.jpeg "$DIR"/*.JPG; do
  [[ -e "$f" ]] || continue
  w=$(sips -g pixelWidth  "$f" | awk '/pixelWidth/{print $2}')
  h=$(sips -g pixelHeight "$f" | awk '/pixelHeight/{print $2}')
  size=$(stat -f%z "$f")
  before_total=$((before_total + size))
  longest=$(( w > h ? w : h ))
  if (( longest <= MAX )); then
    printf '  skip   %s (%sx%s, %d KB)\n' "$(basename "$f")" "$w" "$h" $((size/1024))
    after_total=$((after_total + size))
    continue
  fi
  sips --resampleHeightWidthMax "$MAX" \
       -s format jpeg -s formatOptions "$QUALITY" "$f" >/dev/null
  newsize=$(stat -f%z "$f")
  after_total=$((after_total + newsize))
  resized=$((resized + 1))
  printf '  resize %s: %sx%s -> longest side %s, %d KB -> %d KB\n' \
    "$(basename "$f")" "$w" "$h" "$MAX" $((size/1024)) $((newsize/1024))
done

echo
echo "$resized resized. total: $((before_total/1024/1024)) MB -> $((after_total/1024/1024)) MB"
