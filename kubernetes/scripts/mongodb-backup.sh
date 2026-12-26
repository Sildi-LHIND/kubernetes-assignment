#!/bin/sh
set -eu

: "${MONGODB_URI:?MONGODB_URI must be configured}"

backup_directory=/backups
mount_marker="${backup_directory}/.kubernetes-assignment-backup-mount"
if [ ! -f "${mount_marker}" ]; then
  echo "Local backup mount marker is missing; refusing to write into Minikube storage." >&2
  exit 1
fi

umask 077
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
archive="${backup_directory}/order_processing-${timestamp}.archive.gz"
partial="${archive}.partial"
trap 'rm -f "$partial"' EXIT

mongodump \
  --uri="${MONGODB_URI}" \
  --db=order_processing \
  --archive="${partial}" \
  --gzip
test -s "${partial}"
chmod 600 "${partial}"
mv "${partial}" "${archive}"
trap - EXIT
printf 'MongoDB backup created: %s\n' "${archive}"
