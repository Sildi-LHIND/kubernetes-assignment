#!/bin/sh
set -eu

ensure_backup_mount() {
  backup_host_dir="${HOME}/kubernetes-assignment-backups"
  mount_path="/mnt/kubernetes-assignment-backups"
  mount_marker=".kubernetes-assignment-backup-mount"
  pid_file="${HOME}/.minikube/kubernetes-assignment-backup-mount.pid"
  log_file="${HOME}/.minikube/kubernetes-assignment-backup-mount.log"

  if ! command -v minikube >/dev/null 2>&1; then
    echo "minikube is required to prepare the local backup mount." >&2
    return 1
  fi
  if ! minikube status -p minikube >/dev/null; then
    echo 'Minikube is not running; start it before preparing the backup mount.' >&2
    return 1
  fi
  if ! mkdir -p "${backup_host_dir}" "${HOME}/.minikube"; then
    echo "Could not create the local MongoDB backup directory." >&2
    return 1
  fi
  if ! chmod 700 "${backup_host_dir}" ||
    ! touch "${backup_host_dir}/${mount_marker}"; then
    echo "Could not prepare the local MongoDB backup directory." >&2
    return 1
  fi

  if minikube ssh -p minikube -- test -f "${mount_path}/${mount_marker}" 2>/dev/null; then
    return 0
  fi

  mount_pid=""
  if [ -f "${pid_file}" ]; then
    recorded_pid=""
    IFS= read -r recorded_pid < "${pid_file}" || true
    case "${recorded_pid}" in
      ''|*[!0-9]*) ;;
      *)
        if kill -0 "${recorded_pid}" 2>/dev/null; then
          mount_command="$(ps -p "${recorded_pid}" -o command= 2>/dev/null || true)"
          case "${mount_command}" in
            *"minikube mount ${backup_host_dir}:${mount_path}"*)
              mount_pid="${recorded_pid}"
              ;;
          esac
        fi
        ;;
    esac
    if [ -z "${mount_pid}" ]; then
      rm -f "${pid_file}"
    fi
  fi

  if [ -z "${mount_pid}" ]; then
    echo "Backup folder is not mounted; starting Minikube mount..."
    nohup minikube mount "${backup_host_dir}:${mount_path}" -p minikube \
      >"${log_file}" 2>&1 </dev/null &
    mount_pid="$!"
    if ! printf '%s\n' "${mount_pid}" > "${pid_file}"; then
      echo "Could not save the Minikube backup mount PID." >&2
      kill "${mount_pid}" 2>/dev/null || true
      return 1
    fi
  fi

  attempt=1
  while [ "${attempt}" -le 60 ]; do
    if minikube ssh -p minikube -- test -f "${mount_path}/${mount_marker}" 2>/dev/null; then
      echo "MongoDB backup folder is mounted in Minikube."
      return 0
    fi
    if ! kill -0 "${mount_pid}" 2>/dev/null; then
      echo "The Minikube backup mount process exited. Check ${log_file} for details." >&2
      if [ -f "${log_file}" ]; then
        cat "${log_file}" >&2
      fi
      rm -f "${pid_file}"
      return 1
    fi
    sleep 1
    attempt=$((attempt + 1))
  done

  echo "Timed out waiting for the MongoDB backup mount. Check ${log_file} for details." >&2
  kill "${mount_pid}" 2>/dev/null || true
  rm -f "${pid_file}"
  return 1
}

if [ "${1:-}" = "--ensure-mount" ]; then
  if [ "$#" -ne 1 ]; then
    echo "Usage: $0 --ensure-mount" >&2
    exit 2
  fi
  ensure_backup_mount
  exit $?
fi

if [ "$#" -ne 0 ]; then
  echo "Usage: $0 [--ensure-mount]" >&2
  exit 2
fi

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
  --tlsCAFile=/etc/mongodb-tls/ca.crt \
  --db=order_processing \
  --archive="${partial}" \
  --gzip
test -s "${partial}"
chmod 600 "${partial}"
mv "${partial}" "${archive}"
trap - EXIT
printf 'MongoDB backup created: %s\n' "${archive}"
