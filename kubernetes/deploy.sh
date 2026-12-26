#!/usr/bin/env bash
set -euo pipefail

KUBERNETES_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPOSITORY_DIR="$(cd -- "${KUBERNETES_DIR}/.." && pwd)"
NAMESPACE="kubernetes-assignment"
BACKUP_MOUNT_PATH="/mnt/kubernetes-assignment-backups"
BACKUP_MOUNT_MARKER=".kubernetes-assignment-backup-mount"
IMAGE_TAG="${IMAGE_TAG:-latest}"

if [[ ! "${IMAGE_TAG}" =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]]; then
  printf 'Invalid image tag: %s\n' "${IMAGE_TAG}" >&2
  exit 1
fi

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

SECRET_NAMES=("rabbitmq-credentials" "mongodb-credentials")
SECRET_FILES=(
  "${KUBERNETES_DIR}/secrets/rabbitmq-secret.yaml"
  "${KUBERNETES_DIR}/secrets/mongodb-secret.yaml"
)
for index in "${!SECRET_NAMES[@]}"; do
  if [[ ! -f "${SECRET_FILES[$index]}" ]] &&
    ! kubectl get secret "${SECRET_NAMES[$index]}" -n "${NAMESPACE}" >/dev/null 2>&1; then
    printf 'Required Kubernetes Secret is missing: %s\n' "${SECRET_NAMES[$index]}" >&2
    printf 'Create it from %s or provision it in the cluster before deployment.\n' \
      "${SECRET_FILES[$index]}" >&2
    exit 1
  fi
done

MINIKUBE_IMAGES="$(minikube image ls)"
for image in \
  "docker.io/library/kubernetes-assignment-backend:${IMAGE_TAG}" \
  "docker.io/library/kubernetes-assignment-frontend:${IMAGE_TAG}"; do
  if ! grep -Fqx "${image}" <<< "${MINIKUBE_IMAGES}"; then
    printf 'Required image is not available in Minikube: %s\n' "${image}" >&2
    printf 'Build it using the commands in kubernetes/README.md before deploying.\n' >&2
    exit 1
  fi
done

cd "${REPOSITORY_DIR}"

kubectl apply -f kubernetes/namespace.yaml
for secret_file in "${SECRET_FILES[@]}"; do
  if [[ -f "${secret_file}" ]]; then
    kubectl apply -f "${secret_file}"
  fi
done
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

sed "s|kubernetes-assignment-backend:latest|kubernetes-assignment-backend:${IMAGE_TAG}|g" \
  kubernetes/workloads/backend.yaml | kubectl apply -f -
sed "s|kubernetes-assignment-frontend:latest|kubernetes-assignment-frontend:${IMAGE_TAG}|g" \
  kubernetes/workloads/frontend.yaml | kubectl apply -f -
kubectl rollout status "deployment/backend" -n "${NAMESPACE}" --timeout=5m
kubectl rollout status "deployment/frontend" -n "${NAMESPACE}" --timeout=5m

kubectl get pods,services,pvc -n "${NAMESPACE}"
kubectl get deployments backend frontend -n "${NAMESPACE}" \
  -o custom-columns=NAME:.metadata.name,IMAGE:.spec.template.spec.containers[0].image
printf '\nGet the frontend URL with: minikube service frontend --url -n %s\n' "${NAMESPACE}"
