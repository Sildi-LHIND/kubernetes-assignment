#!/usr/bin/env bash
set -euo pipefail

KUBERNETES_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPOSITORY_DIR="$(cd -- "${KUBERNETES_DIR}/.." && pwd)"
NAMESPACE="kubernetes-assignment"
BACKUP_MOUNT_PATH="/mnt/kubernetes-assignment-backups"
BACKUP_MOUNT_MARKER=".kubernetes-assignment-backup-mount"

for command in kubectl minikube; do
  if ! command -v "${command}" >/dev/null 2>&1; then
    printf 'Required command not found: %s\n' "${command}" >&2
    exit 1
  fi
done

CURRENT_CONTEXT="$(kubectl config current-context)"
if [[ "${CURRENT_CONTEXT}" != "minikube" ]]; then
  printf 'Expected kubectl context "minikube", got "%s". Switch contexts before deploying.\n' \
    "${CURRENT_CONTEXT}" >&2
  exit 1
fi

if ! minikube status >/dev/null; then
  printf 'Minikube is not running. Start it with "minikube start" before deploying.\n' >&2
  exit 1
fi

if ! minikube ssh -- test -f "${BACKUP_MOUNT_PATH}/${BACKUP_MOUNT_MARKER}"; then
  printf 'The local MongoDB backup folder is not mounted into Minikube.\n' >&2
  printf 'In another terminal, run:\n' >&2
  printf '  mkdir -p "$HOME/kubernetes-assignment-backups"\n' >&2
  printf '  chmod 700 "$HOME/kubernetes-assignment-backups"\n' >&2
  printf '  touch "$HOME/kubernetes-assignment-backups/%s"\n' "${BACKUP_MOUNT_MARKER}" >&2
  printf '  minikube mount "$HOME/kubernetes-assignment-backups:%s"\n' "${BACKUP_MOUNT_PATH}" >&2
  printf 'Keep the minikube mount command running, then rerun this script.\n' >&2
  exit 1
fi

for secret_file in \
  "${KUBERNETES_DIR}/secrets/rabbitmq-secret.yaml" \
  "${KUBERNETES_DIR}/secrets/mongodb-secret.yaml"; do
  if [[ ! -f "${secret_file}" ]]; then
    printf 'Required local Secret file is missing: %s\n' "${secret_file}" >&2
    printf 'Copy the corresponding template from kubernetes/secrets/examples/ and set real credentials.\n' >&2
    exit 1
  fi
done

MINIKUBE_IMAGES="$(minikube image ls)"
for image in \
  "docker.io/library/kubernetes-assignment-backend:latest" \
  "docker.io/library/kubernetes-assignment-frontend:latest"; do
  if ! grep -Fqx "${image}" <<< "${MINIKUBE_IMAGES}"; then
    printf 'Required image is not available in Minikube: %s\n' "${image}" >&2
    printf 'Build it using the commands in kubernetes/README.md before deploying.\n' >&2
    exit 1
  fi
done

cd "${REPOSITORY_DIR}"

kubectl apply -f kubernetes/namespace.yaml
kubectl apply \
  -f kubernetes/secrets/rabbitmq-secret.yaml \
  -f kubernetes/secrets/mongodb-secret.yaml
kubectl apply \
  -f kubernetes/configmaps/backend-configmap.yaml \
  -f kubernetes/configmaps/frontend-configmap.yaml \
  -f kubernetes/configmaps/mongodb-init-configmap.yaml
kubectl apply -f kubernetes/services/
kubectl apply \
  -f kubernetes/workloads/rabbitmq.yaml \
  -f kubernetes/workloads/mongodb.yaml

kubectl rollout status "statefulset/rabbitmq" -n "${NAMESPACE}" --timeout=5m
kubectl rollout status "statefulset/mongodb" -n "${NAMESPACE}" --timeout=5m
kubectl create configmap mongodb-backup-script \
  --from-file=backup.sh=kubernetes/scripts/mongodb-backup.sh \
  --namespace="${NAMESPACE}" \
  --dry-run=client \
  -o yaml | kubectl apply -f -
kubectl apply -f kubernetes/workloads/mongodb-backup-cronjob.yaml

kubectl apply \
  -f kubernetes/workloads/backend.yaml \
  -f kubernetes/workloads/frontend.yaml
kubectl rollout status "deployment/backend" -n "${NAMESPACE}" --timeout=5m
kubectl rollout status "deployment/frontend" -n "${NAMESPACE}" --timeout=5m

kubectl get pods,services,pvc -n "${NAMESPACE}"
printf '\nGet the frontend URL with: minikube service frontend --url -n %s\n' "${NAMESPACE}"
