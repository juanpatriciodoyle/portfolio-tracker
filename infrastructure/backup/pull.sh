#!/bin/sh
# Runs on ANOTHER computer (not the server): copies the encrypted backups down and complains when they stop arriving.
#   pull.sh <user@server:path/to/portfolio-tracker/backups> [destination-folder]
# Copies older than BACKUP_KEEP_DAYS (90) are deleted, so what a person erased does not live on here. Only while new
# backups keep arriving, and never the newest 14: if the server loses its files, or stops, these copies stay.
# The files stay encrypted; the private key is not needed to copy them.
set -eu

[ "$#" -ge 1 ] || { echo "usage: pull.sh <source-folder, such as me@server:portfolio-tracker/backups> [destination-folder]" >&2; exit 2; }
SOURCE="${1%/}/"
DEST="${2:-$HOME/portfolio-backups}"
MAX_AGE_HOURS="${BACKUP_MAX_AGE_HOURS:-48}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-90}"
KEEP_AT_LEAST=14

warn() {
  echo "portfolio backups: $1" >&2
  # A desktop notice on macOS, where this is meant to run unattended
  if command -v osascript >/dev/null 2>&1; then
    osascript -e "display notification \"$1\" with title \"Portfolio backups\"" >/dev/null 2>&1 || true
  fi
}

mkdir -p "$DEST"
chmod 700 "$DEST"

copied=0
rsync -a --ignore-existing --include='portfolio-*.dump.age' --exclude='*' "$SOURCE" "$DEST/" || copied=$?
[ "$copied" -eq 0 ] || warn "could not copy from the server (rsync exit $copied)"

recent="$(find "$DEST" -name 'portfolio-*.dump.age' -type f -mmin "-$((MAX_AGE_HOURS * 60))" | head -n 1)"
if [ -z "$recent" ]; then
  warn "no backup newer than $MAX_AGE_HOURS hours"
  exit 1
fi

# Reached only with a recent backup in hand.
ls -1t "$DEST"/portfolio-*.dump.age | tail -n +"$((KEEP_AT_LEAST + 1))" | while IFS= read -r old; do
  if [ -n "$(find "$old" -mtime "+$KEEP_DAYS")" ]; then rm -f "$old"; fi
done
exit "$copied"
