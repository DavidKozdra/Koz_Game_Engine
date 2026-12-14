#!/usr/bin/env bash
# Run the latest editor build, or a game AppImage passed as the first argument.
# Extract privately so FUSE isn't required and a previous build can't be reused.
set -euo pipefail

# A leading option belongs to the newest editor build, e.g. --user-data-dir.
if [[ $# -gt 0 && $1 != -* ]]; then
  image=$1
  shift
else
  editor_dir=$(cd -- "$(dirname -- "$0")" && pwd)
  image=''
  for candidate in "$editor_dir"/dist/*.AppImage; do
    if [[ -f "$candidate" && ( -z "$image" || "$candidate" -nt "$image" ) ]]; then
      image=$candidate
    fi
  done
  if [[ -z "$image" ]]; then
    echo 'Build the editor with npm run build:electron in editor/ or pass a game .AppImage path.' >&2
    exit 1
  fi
fi

if [[ ! -f "$image" || "$image" != *.AppImage ]]; then
  printf 'Expected an AppImage file, got %s\n' "$image" >&2
  exit 1
fi
image=$(realpath -- "$image")
[[ -x "$image" ]] || chmod u+x -- "$image"
work=$(mktemp -d -t koz-appimage-XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
printf 'Opening %s…\n' "$image"
(cd "$work" && "$image" --appimage-extract >/dev/null)
export APPIMAGE="$image" APPDIR="$work/squashfs-root"
"$APPDIR/AppRun" "$@"
