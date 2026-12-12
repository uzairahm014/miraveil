#!/usr/bin/env bash
# Uploads every fit2 proof shot to catbox.moe and writes the link list.
set -u
cd "$(dirname "$0")/.." || exit 1
out=qa-companion/fit2/catbox-links.txt
: > "$out"
for file in qa-companion/fit2/*.png; do
  case "$file" in
    *-crop.png) continue ;;
  esac
  link=$(curl -s -F "reqtype=fileupload" -F "fileToUpload=@$file" https://catbox.moe/user/api.php)
  echo "$(basename "$file") $link" | tee -a "$out"
  sleep 1
done
