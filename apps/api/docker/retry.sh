#!/bin/sh
# Runs a command that downloads something, and tries again when it fails: retry <command> [args...]
# RETRY_DELAY is the pause after the first failure, in seconds; each later pause is twice the one before.
delay="${RETRY_DELAY:-5}"
for attempt in 1 2 3 4; do
  "$@" && exit 0
  echo "retry: attempt $attempt failed, waiting ${delay}s: $*" >&2
  sleep "$delay"
  delay=$((delay * 2))
done
# Last try: its exit code is the one reported.
exec "$@"
