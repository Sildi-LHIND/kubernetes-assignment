#!/usr/bin/env bash
set -euo pipefail

KUBERNETES_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPOSITORY_DIR="$(cd -- "${KUBERNETES_DIR}/.." && pwd)"
NAMESPACES=("frontend" "backend" "mongodb" "rabbitmq")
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

/bin/sh "${KUBERNETES_DIR}/scripts/mongodb-backup.sh" --ensure-mount

cd "${REPOSITORY_DIR}"
kubectl apply -f kubernetes/namespace.yaml

SECRET_NAMES=("rabbitmq-credentials" "mongodb-credentials" "backend-credentials")
SECRET_NAMESPACES=("rabbitmq" "mongodb" "backend")
SECRET_FILES=(
  "${KUBERNETES_DIR}/secrets/rabbitmq-secret.yaml"
  "${KUBERNETES_DIR}/secrets/mongodb-secret.yaml"
  "${KUBERNETES_DIR}/secrets/backend-secret.yaml"
)
for index in "${!SECRET_NAMES[@]}"; do
  secret_file="${SECRET_FILES[$index]}"
  if [[ -f "${secret_file}" ]]; then
    if ! grep -Eq "^[[:space:]]+namespace:[[:space:]]+${SECRET_NAMESPACES[$index]}[[:space:]]*$" \
      "${secret_file}"; then
      printf 'Expected namespace "%s" in %s.\n' \
        "${SECRET_NAMESPACES[$index]}" "${secret_file}" >&2
      printf 'Update the ignored local Secret manifest before deploying.\n' >&2
      exit 1
    fi
    kubectl apply -f "${secret_file}"
  fi

  if ! kubectl get secret "${SECRET_NAMES[$index]}" \
    -n "${SECRET_NAMESPACES[$index]}" >/dev/null 2>&1; then
    printf 'Required Kubernetes Secret is missing: %s\n' "${SECRET_NAMES[$index]}" >&2
    printf 'Create it from %s or provision it in the cluster before deployment.\n' \
      "${secret_file}" >&2
    exit 1
  fi
done

for secret in "mongodb-server-tls:mongodb" "mongodb-client-tls:backend"; do
  secret_name="${secret%%:*}"
  secret_namespace="${secret##*:}"
  if ! kubectl get secret "${secret_name}" -n "${secret_namespace}" >/dev/null 2>&1; then
    printf 'Required TLS Secret is missing: %s/%s\n' "${secret_namespace}" "${secret_name}" >&2
    printf 'Create it with: bash kubernetes/scripts/prepare-mongodb-tls.sh\n' >&2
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

kubectl apply \
  -f kubernetes/configmaps/backend-configmap.yaml \
  -f kubernetes/configmaps/frontend-configmap.yaml \
  -f kubernetes/configmaps/mongodb-init-configmap.yaml
kubectl apply -f kubernetes/network-policies.yaml
kubectl apply -f kubernetes/services/
kubectl apply \
  -f kubernetes/workloads/rabbitmq.yaml \
  -f kubernetes/workloads/mongodb.yaml

kubectl rollout status "statefulset/rabbitmq" -n rabbitmq --timeout=5m
kubectl rollout status "statefulset/mongodb" -n mongodb --timeout=5m
kubectl create configmap mongodb-backup-script \
  --from-file=backup.sh=kubernetes/scripts/mongodb-backup.sh \
  --namespace=mongodb \
  --dry-run=client \
  -o yaml | kubectl apply -f -
kubectl apply -f kubernetes/workloads/mongodb-backup-cronjob.yaml

sed "s|kubernetes-assignment-backend:latest|kubernetes-assignment-backend:${IMAGE_TAG}|g" \
  kubernetes/workloads/backend.yaml | kubectl apply -f -
sed "s|kubernetes-assignment-frontend:latest|kubernetes-assignment-frontend:${IMAGE_TAG}|g" \
  kubernetes/workloads/frontend.yaml | kubectl apply -f -
kubectl rollout status "deployment/backend" -n backend --timeout=5m
kubectl rollout status "deployment/frontend" -n frontend --timeout=5m

for namespace in "${NAMESPACES[@]}"; do
  kubectl get pods,services,pvc -n "${namespace}"
done
kubectl get deployment backend -n backend \
  -o custom-columns=NAME:.metadata.name,IMAGE:.spec.template.spec.containers[0].image
kubectl get deployment frontend -n frontend \
  -o custom-columns=NAME:.metadata.name,IMAGE:.spec.template.spec.containers[0].image
printf '\nGet the frontend URL with: minikube service frontend --url -n frontend\n'
