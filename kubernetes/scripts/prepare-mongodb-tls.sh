#!/usr/bin/env bash
set -euo pipefail

KUBERNETES_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
TLS_DIR="${HOME}/.kubernetes-assignment/mongodb-tls"

for command in kubectl openssl keytool; do
  if ! command -v "${command}" >/dev/null 2>&1; then
    printf 'Required command not found: %s\n' "${command}" >&2
    exit 1
  fi
done

if ! kubectl config current-context >/dev/null 2>&1; then
  printf 'No kubectl context is selected.\n' >&2
  exit 1
fi

umask 077
mkdir -p "${TLS_DIR}"
chmod 700 "${TLS_DIR}"

kubectl apply -f "${KUBERNETES_DIR}/namespace.yaml"

if [[ ! -f "${TLS_DIR}/ca.key" ]]; then
  for file in ca.crt server.key server.csr server.crt server.pem server.ext mongodb-truststore.p12; do
    if [[ -e "${TLS_DIR}/${file}" ]]; then
      printf 'Incomplete MongoDB TLS material found in %s; refusing to overwrite it.\n' \
        "${TLS_DIR}" >&2
      exit 1
    fi
  done

  openssl genrsa -out "${TLS_DIR}/ca.key" 3072
  openssl req -x509 -new -sha256 \
    -key "${TLS_DIR}/ca.key" \
    -days 3650 \
    -out "${TLS_DIR}/ca.crt" \
    -subj "/CN=kubernetes-assignment MongoDB CA" \
    -addext "basicConstraints=critical,CA:TRUE" \
    -addext "keyUsage=critical,keyCertSign,cRLSign"

  openssl genrsa -out "${TLS_DIR}/server.key" 2048
  openssl req -new \
    -key "${TLS_DIR}/server.key" \
    -out "${TLS_DIR}/server.csr" \
    -subj "/CN=mongodb.mongodb.svc.cluster.local"
  printf '%s\n' \
    '[server_ext]' \
    'basicConstraints=critical,CA:FALSE' \
    'keyUsage=critical,digitalSignature,keyEncipherment' \
    'extendedKeyUsage=serverAuth' \
    'subjectAltName=DNS:mongodb,DNS:mongodb.mongodb,DNS:mongodb.mongodb.svc,DNS:mongodb.mongodb.svc.cluster.local,DNS:localhost,IP:127.0.0.1' \
    > "${TLS_DIR}/server.ext"
  openssl x509 -req -sha256 \
    -in "${TLS_DIR}/server.csr" \
    -CA "${TLS_DIR}/ca.crt" \
    -CAkey "${TLS_DIR}/ca.key" \
    -CAcreateserial \
    -out "${TLS_DIR}/server.crt" \
    -days 825 \
    -extfile "${TLS_DIR}/server.ext" \
    -extensions server_ext
  cat "${TLS_DIR}/server.crt" "${TLS_DIR}/server.key" > "${TLS_DIR}/server.pem"

  keytool -importcert -noprompt -trustcacerts \
    -alias kubernetes-assignment-mongodb-ca \
    -file "${TLS_DIR}/ca.crt" \
    -keystore "${TLS_DIR}/mongodb-truststore.p12" \
    -storetype PKCS12 \
    -storepass changeit
elif [[ ! -f "${TLS_DIR}/mongodb-truststore.p12" || ! -f "${TLS_DIR}/server.pem" || ! -f "${TLS_DIR}/ca.crt" ]]; then
  printf 'Incomplete MongoDB TLS material found in %s; refusing to overwrite it.\n' \
    "${TLS_DIR}" >&2
  exit 1
fi

kubectl create secret generic mongodb-server-tls \
  --namespace=mongodb \
  --from-file=server.pem="${TLS_DIR}/server.pem" \
  --from-file=ca.crt="${TLS_DIR}/ca.crt" \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl create secret generic mongodb-client-tls \
  --namespace=backend \
  --from-file=truststore.p12="${TLS_DIR}/mongodb-truststore.p12" \
  --dry-run=client -o yaml | kubectl apply -f -

printf 'MongoDB TLS Secrets created. Private CA key remains at %s/ca.key\n' "${TLS_DIR}"
